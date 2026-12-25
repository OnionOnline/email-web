type VerificationEnv = {
	DB: D1Database;
	EMAIL_ROUTING_ACCOUNT_ID?: string;
	EMAIL_ROUTING_API_TOKEN?: string;
};

type DestinationAddress = {email: string; verified?: string | null};
type AddressList = {
	success: boolean;
	result?: DestinationAddress[];
	result_info?: {total_pages?: number};
};
type AddressCreated = {success: boolean; result?: DestinationAddress};
type ApiFailure = {success?: boolean; errors?: {code?: number; message?: string}[]};

export type DestinationStatus = 'disabled' | 'missing' | 'pending' | 'verified';
export type VerificationRequestStatus = DestinationStatus | 'sent';

const MAX_PAGES = 10;
const PAGE_SIZE = 50;
const DAY_SECONDS = 86_400;
const RESEND_COOLDOWN_SECONDS = 600;

export class DestinationVerificationError extends Error {
	readonly status: number;
	constructor(message: string, status = 503) {super(message); this.status = status;}
}

export function verificationEnabled(env: VerificationEnv): boolean {
	return Boolean(env.EMAIL_ROUTING_ACCOUNT_ID);
}

function apiBase(env: VerificationEnv): string {
	if (!env.EMAIL_ROUTING_ACCOUNT_ID || !/^[a-f0-9]{32}$/i.test(env.EMAIL_ROUTING_ACCOUNT_ID) || !env.EMAIL_ROUTING_API_TOKEN) {
		throw new DestinationVerificationError('Destination verification is temporarily unavailable. Please try again later.');
	}
	return `https://api.cloudflare.com/client/v4/accounts/${env.EMAIL_ROUTING_ACCOUNT_ID}/email/routing/addresses`;
}

async function apiRequest<T extends {success: boolean}>(env: VerificationEnv, url: string, init?: RequestInit): Promise<T> {
	let response: Response;
	try {
		response = await fetch(url, {
			...init,
			headers: {'Authorization': `Bearer ${env.EMAIL_ROUTING_API_TOKEN}`, 'Content-Type': 'application/json'},
			signal: AbortSignal.timeout(8_000),
		});
	} catch {
		throw new DestinationVerificationError('Destination verification could not be checked. Please try again.');
	}
	let body: T & ApiFailure;
	try {body = await response.json() as T & ApiFailure;}
	catch {throw new DestinationVerificationError('Destination verification returned an invalid response.');}
	if (body?.errors?.some(error => error.code === 2025)) throw new DestinationVerificationError('A verification email was sent recently. Please wait before requesting another.', 429);
	if (!response.ok || !body?.success) throw new DestinationVerificationError('Destination verification could not be checked. Please try again.');
	return body;
}

async function findAddress(env: VerificationEnv, email: string, verified: boolean): Promise<DestinationStatus | null> {
	const base = apiBase(env);
	for (let page = 1; page <= MAX_PAGES; page++) {
		const url = `${base}?verified=${verified}&per_page=${PAGE_SIZE}&page=${page}`;
		const result = await apiRequest<AddressList>(env, url);
		if (!Array.isArray(result.result)) throw new DestinationVerificationError('Destination verification returned an invalid response.');
		const match = result.result.find(address => address.email.toLowerCase() === email);
		if (match) return match.verified ? 'verified' : 'pending';
		if (page >= (result.result_info?.total_pages ?? (result.result.length === PAGE_SIZE ? MAX_PAGES : page))) return null;
	}
	throw new DestinationVerificationError('Destination verification has too many results to check safely.');
}

export async function destinationStatuses(env: VerificationEnv, emails: string[]): Promise<Record<string, DestinationStatus>> {
	const unique = [...new Set(emails.map(email => email.toLowerCase()))];
	const statuses = Object.fromEntries(unique.map(email => [email, verificationEnabled(env) ? 'missing' : 'disabled'])) as Record<string, DestinationStatus>;
	if (!unique.length || !verificationEnabled(env)) return statuses;
	const wanted = new Set(unique);
	for (const verified of [true, false]) {
		const base = apiBase(env);
		for (let page = 1; page <= MAX_PAGES; page++) {
			const result = await apiRequest<AddressList>(env, `${base}?verified=${verified}&per_page=${PAGE_SIZE}&page=${page}`);
			if (!Array.isArray(result.result)) throw new DestinationVerificationError('Destination verification returned an invalid response.');
			for (const address of result.result) {
				const email = address.email.toLowerCase();
				if (wanted.has(email)) statuses[email] = address.verified ? 'verified' : 'pending';
			}
			if (page >= (result.result_info?.total_pages ?? (result.result.length === PAGE_SIZE ? MAX_PAGES : page))) break;
			if (page === MAX_PAGES) throw new DestinationVerificationError('Destination verification has too many results to check safely.');
		}
	}
	return statuses;
}

export async function destinationStatus(env: VerificationEnv, email: string): Promise<DestinationStatus> {
	if (!verificationEnabled(env)) return 'disabled';
	const verified = await findAddress(env, email, true);
	if (verified) return verified;
	return await findAddress(env, email, false) ?? 'missing';
}

async function reserveVerificationRequest(env: VerificationEnv, userId: string, email: string): Promise<void> {
	const now = Math.floor(Date.now() / 1000);
	const result = await env.DB.prepare(`INSERT INTO destination_verification_request (id, userId, email, requestedAt)
		SELECT ?, ?, ?, ? WHERE
		(SELECT COUNT(*) FROM destination_verification_request WHERE userId = ? AND requestedAt > ?) < 5
		AND (SELECT COUNT(*) FROM destination_verification_request WHERE requestedAt > ?) < 50
		AND NOT EXISTS (SELECT 1 FROM destination_verification_request WHERE email = ? AND requestedAt > ?)`)
		.bind(crypto.randomUUID(), userId, email, now, userId, now - DAY_SECONDS, now - DAY_SECONDS, email, now - RESEND_COOLDOWN_SECONDS).run();
	if (result.meta.changes !== 1) throw new DestinationVerificationError('Verification requests are limited. Please wait before trying again.', 429);
}

export async function requestDestinationVerification(env: VerificationEnv, userId: string, email: string, resend = false): Promise<VerificationRequestStatus> {
	const status = await destinationStatus(env, email);
	if (status === 'verified' || status === 'disabled') return status;
	if (status === 'pending' && !resend) return status;
	if (status === 'missing' && resend) return 'missing';
	await reserveVerificationRequest(env, userId, email);
	try {
		const result = await apiRequest<AddressCreated>(env, apiBase(env), {method: 'POST', body: JSON.stringify({email})});
		if (!result.result || result.result.email.toLowerCase() !== email) throw new DestinationVerificationError('Destination verification returned an invalid response.');
		return result.result.verified ? 'verified' : 'sent';
	} catch (error) {
		// A second request may have created the same address concurrently.
		if (!resend && !(error instanceof DestinationVerificationError && error.status === 429)) {
			const current = await destinationStatus(env, email).catch(() => 'missing' as const);
			if (current === 'verified' || current === 'pending') return current;
		}
		throw error;
	}
}
