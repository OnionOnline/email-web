import {validateWhitelistRegex} from '../src/lib/whitelist-regex';
import {mergeReferrals, normalizeReferrals} from '../src/lib/referrals';
import {betterAuth} from 'better-auth';
import {anonymous} from 'better-auth/plugins';
import {passkey} from '@better-auth/passkey';
import {corepassPasskey, handlePasskeyDataRoute, type EnrichmentBody} from 'better-auth-corepass-passkey';
import {retainCoreIdOnly} from './corepass';
import {betterConnect, allChains} from 'better-connect';
import Stripe from 'stripe';
import {GRACE_SECONDS, RETENTION_SECONDS, expectedPrice, invoiceSubscriptionId, paidInvoicePeriodEnd, stripeClient, subscriptionPeriodEnd, verifiedStripeEvent} from './billing';
import {addPaidPeriods, COREPAY_BASE_URL, COREPORT_BASE_URL, corepayCheckoutUrl, coreportCheckoutUrl, coreportSettlementMatches, oneTimePriceCents, paidAmountMatches, paymentSettings, PRICE_PER_PERIOD_CENTS, verifyCorepaySignature, verifyCoreportSignature} from './payment-methods';
import {gatePayAmountMatches, gatePayCashierUrl, gatePayCheckoutBody, gatePayPaidOrderMatches, gatePayRequest, verifyGatePayCallback, type GatePayConfig} from './gatepay';
import {DestinationVerificationError, destinationStatus, destinationStatuses, requestDestinationVerification} from './destination-verification';

type AuthEnv = Env & {
	BETTER_AUTH_URL?: string;
	BETTER_AUTH_SECRET: string;
	STRIPE_SECRET_KEY: string;
	STRIPE_WEBHOOK_SECRET: string;
	STRIPE_PRICE_ID: string;
	STRIPE_ENABLED?: string;
	COREPAY_ENABLED?: string;
	COREPORT_ENABLED?: string;
	COREPAY_BASE_URL?: string;
	COREPAY_MERCHANT_CORE_ID?: string;
	COREPORT_BASE_URL?: string;
	COREPORT_MERCHANT_CORE_ID?: string;
	GATEPAY_ENABLED?: string;
	GATEPAY_CLIENT_ID?: string;
	GATEPAY_API_SECRET?: string;
	GATEPAY_CHAIN?: string;
	GATEPAY_FULL_CURR_TYPE?: string;
	GATEPAY_API_BASE_URL?: string;
	EMAIL_ROUTING_ACCOUNT_ID?: string;
	EMAIL_ROUTING_API_TOKEN?: string;
};

type RedirectionRow = {
	id: string;
	sourceAddress: string;
	destinationAddress: string;
	preservePlus: number;
	allowWhitelist: number | null;
	whitelistMode: 'default' | 'off' | 'custom';
	whitelistId: string | null;
	requireSignature: number;
	sponsored: number;
	sponsored_level: number | null;
	expiresAt: number;
	createdAt: number;
	updatedAt: number;
	subscriptionStatus?: string | null;
	graceUntil?: number | null;
	currentPeriodEnd?: number | null;
	cancelAtPeriodEnd?: number | null;
	subscriptionPeriodDays?: number | null;
	provider?: string | null;
};

type AliasSubscriptionRow = {
	redirectionId: string;
	userId: string;
	stripeSubscriptionId: string | null;
	stripeCustomerId: string | null;
	checkoutSessionId: string | null;
	provider: string;
	corepayIntentId: string | null;
	corepayPaymentId: string | null;
	corepayCheckoutUrl: string | null;
	status: string;
	currentPeriodEnd: number;
	graceUntil: number;
	cancelAtPeriodEnd: number;
	periodDays: number | null;
};

type AliasPurchaseRow = {
	id: string;
	userId: string;
	sourceAddress: string;
	destinationAddress: string;
	preservePlus: number;
	whitelistMode: 'default' | 'off' | 'custom';
	whitelistId: string | null;
	requireSignature: number;
	provider: 'coreport' | 'corepay_once' | 'corepay_recurring';
	periods: number;
	amountCents: number;
	paymentId: string | null;
	checkoutUrl: string;
	transactionId: string | null;
	status: 'pending' | 'fulfilled' | 'address_taken';
	redirectionId: string | null;
	paidAt: number | null;
};

const EMAIL_PATTERN = /^[a-z0-9.!#$%&'+*\/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const DAY_SECONDS = 86_400;
const WHITELIST_NAME_PATTERN = /^[a-z_-]{1,16}$/;
const HOUR_SECONDS = 3_600;
const NOTIFICATION_DRAFT_SECONDS = 10 * 60;
const RESERVED_LOCAL_PARTS = new Set([
	'abuse',
	'admin',
	'administrator',
	'alice',
	'anyone',
	'billing',
	'bob',
	'dev',
	'everyone',
	'example',
	'extension',
	'he',
	'her',
	'hers',
	'him',
	'his',
	'hostmaster',
	'i',
	'info',
	'it',
	'its',
	'mailer-daemon',
	'me',
	'mine',
	'my',
	'name',
	'no-reply',
	'nobody',
	'noreply',
	'notifications',
	'null',
	'onion',
	'our',
	'ours',
	'postmaster',
	'privacy',
	'root',
	'security',
	'she',
	'someone',
	'support',
	'system',
	'their',
	'theirs',
	'them',
	'they',
	'us',
	'user',
	'username',
	'users',
	'we',
	'webmaster',
	'you',
	'your',
	'yours',
]);
const RESERVED_ADDRESS_WHITELIST = new Set(['info@onion.email']);

function authOrigin(request: Request, configuredUrl?: string): string {
	const requestUrl = new URL(request.url);
	if (!configuredUrl) return requestUrl.origin;
	const configuredOrigin = new URL(configuredUrl).origin;
	const localDevelopment = requestUrl.hostname === 'localhost' || requestUrl.hostname === '127.0.0.1';
	return configuredOrigin === requestUrl.origin || localDevelopment ? configuredOrigin : requestUrl.origin;
}

function createAuth(request: Request, env: AuthEnv) {
	const origin = authOrigin(request, env.BETTER_AUTH_URL);
	// Connect requires a public HTTPS DNS origin without a port.
	const connectEnabled = /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/.test(origin);
	return betterAuth({
		appName: 'Onion Email',
		baseURL: origin,
		// Monero's Node-only WASM loader cannot run in the Workers runtime.
		plugins: [
			anonymous(),
			passkey({rpID: new URL(origin).hostname, rpName: 'Onion Email', origin, authenticatorSelection: {residentKey: 'required'}}),
			corepassPasskey({
				supportedAlgorithmIDs: [-7, -257],
				finalize: 'after',
				publicKeyMismatch: 'reject',
				deleteAccountWithoutPasskeyAfterMs: 0,
				async onEnriched({userId, ctx}) {
					// Only use the signed email. The account itself may have a generated login address.
					const email = (ctx as {body?: EnrichmentBody})?.body?.userData?.email?.trim() ?? '';
					const prefill = validEmail(email) && !/(@corepass\.onion\.email|\.invalid)$/i.test(email) ? email : undefined;
					await retainCoreIdOnly(env.DB, userId, prefill);
				},
			}),
			...(connectEnabled ? [betterConnect({origin, chains: allChains.filter((chain) => chain.namespace !== 'monero')})] : []),
		],
		basePath: '/api/auth',
		secret: env.BETTER_AUTH_SECRET,
		database: env.DB,
		emailAndPassword: {enabled: false},
		trustedOrigins: [new URL(request.url).origin],
	});
}

function json(data: unknown, status = 200): Response {
	return Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});
}

function normalizeAddress(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const address = value.trim().toLowerCase();
	if (!EMAIL_PATTERN.test(address) || address.includes('+') || address.length > 254) return null;
	return address;
}

function normalizeDestinationAddress(value: unknown): string | null {
	const address = normalizeAddress(value);
	return address && address.length <= 90 ? address : null;
}

async function requireVerifiedDestination(env: AuthEnv, email: string): Promise<Response | null> {
	try {
		const status = await destinationStatus(env, email);
		if (status === 'verified' || status === 'disabled') return null;
		return json({code: 'DESTINATION_VERIFICATION_REQUIRED', email, status, error: 'Verify this forwarding destination before continuing.'}, 409);
	} catch (error) {
		if (error instanceof DestinationVerificationError) return json({error: error.message}, error.status);
		throw error;
	}
}

async function checkOrRequestDestination(request: Request, userId: string, env: AuthEnv): Promise<Response> {
	if (request.headers.get('Origin') && request.headers.get('Origin') !== new URL(request.url).origin) return json({error: 'Invalid request origin.'}, 403);
	let body: {email?: unknown; action?: unknown};
	try {body = await request.json();} catch {return json({error: 'Enter a destination email address.'}, 400);}
	const email = normalizeDestinationAddress(body?.email);
	if (!email) return json({error: 'Use a plain destination email address of at most 90 characters.'}, 400);
	if (body.action !== 'check' && body.action !== 'request' && body.action !== 'resend') return json({error: 'Choose a verification action.'}, 400);
	try {
		const status = body.action === 'check' ? await destinationStatus(env, email) : await requestDestinationVerification(env, userId, email, body.action === 'resend');
		return json({email, status});
	} catch (error) {
		if (error instanceof DestinationVerificationError) return json({error: error.message}, error.status);
		throw error;
	}
}

function isReservedSourceAddress(address: string): boolean {
	if (RESERVED_ADDRESS_WHITELIST.has(address)) return false;
	return RESERVED_LOCAL_PARTS.has(address.slice(0, address.indexOf('@')));
}

function validateSourceAddress(address: string | null): Response | null {
	if (!address || !address.endsWith('@onion.email')) return json({error: 'Use a plain @onion.email source address without + addressing.'}, 400);
	if (isReservedSourceAddress(address)) return json({error: 'That Onion Email address is reserved and cannot be created.'}, 400);
	return null;
}

function validateOrderableAddress(address: string): Response | null {
	return isReservedSourceAddress(address) ? json({error: 'That Onion Email address is reserved and cannot be ordered.'}, 400) : null;
}

async function getUser(request: Request, env: AuthEnv): Promise<{id: string; email: string} | null> {
	const session = await createAuth(request, env).api.getSession({headers: request.headers});
	if (!session) return null;
	const user = await env.DB.prepare(`SELECT email, isAnonymous FROM user WHERE id = ?`).bind(session.user.id).first<{email: string; isAnonymous: number}>();
	return user?.isAnonymous === 0 ? {id: session.user.id, email: user.email.toLowerCase()} : null;
}

function serializeRedirection(row: RedirectionRow) {
	const now = Math.floor(Date.now() / 1000);
	const graceUntil = row.graceUntil ?? 0;
	const accessUntil = row.expiresAt;
	return {
		id: row.id,
		sourceAddress: row.sourceAddress,
		orderable: !isReservedSourceAddress(row.sourceAddress),
		destinationAddress: row.destinationAddress,
		preservePlus: row.preservePlus === 1,
		allowWhitelist: row.whitelistMode !== 'off',
		whitelistMode: row.whitelistMode ?? (row.allowWhitelist === 0 ? 'off' : 'default'),
		whitelistId: row.whitelistId ?? null,
		requireSignature: row.requireSignature === 1,
		sponsored: row.sponsored === 1,
		sponsoredLevel: row.sponsored_level,
		expiresAt: row.expiresAt > 0 ? new Date(row.expiresAt * 1000).toISOString() : null,
		graceUntil: null,
		subscriptionStatus: row.subscriptionStatus ?? null,
		cancelAtPeriodEnd: row.cancelAtPeriodEnd === 1,
		subscriptionPeriodDays: row.subscriptionPeriodDays ?? null,
		paymentProvider: row.provider ?? null,
		renewsAt: row.currentPeriodEnd && row.subscriptionStatus && ['active', 'trialing'].includes(row.subscriptionStatus) && row.cancelAtPeriodEnd !== 1
			? new Date(row.currentPeriodEnd * 1000).toISOString() : null,
		remainingDays: row.sponsored === 1 ? null : accessUntil > now ? Math.ceil((accessUntil - now) / DAY_SECONDS) : 0,
		active: row.sponsored === 1 || accessUntil > now,
		createdAt: new Date(row.createdAt * 1000).toISOString(),
		updatedAt: new Date(row.updatedAt * 1000).toISOString(),
	};
}

async function listRedirections(userId: string, env: AuthEnv): Promise<Response> {
	const result = await env.DB.prepare(`SELECT r.id, r.sourceAddress, r.destinationAddress, r.preservePlus, r.allowWhitelist, r.whitelistMode, r.whitelistId, r.requireSignature, r.sponsored, r.sponsored_level, r.expiresAt, r.createdAt, r.updatedAt, s.status AS subscriptionStatus, s.graceUntil, s.currentPeriodEnd, s.cancelAtPeriodEnd, s.periodDays AS subscriptionPeriodDays, s.provider FROM email_redirection r LEFT JOIN alias_subscription s ON s.redirectionId = r.id WHERE r.userId = ? AND r.pendingPayment = 0 ORDER BY r.createdAt DESC`).bind(userId).all<RedirectionRow>();
	const subaddresses = await env.DB.prepare('SELECT s.redirectionId, s.destinationAddress FROM email_subaddress s JOIN email_redirection r ON r.id = s.redirectionId WHERE r.userId = ? AND r.pendingPayment = 0').bind(userId).all<{redirectionId: string; destinationAddress: string}>();
	const addresses = [...result.results.map(row => row.destinationAddress), ...subaddresses.results.map(row => row.destinationAddress)];
	const statuses = await destinationStatuses(env, addresses).catch(() => Object.fromEntries(addresses.map(address => [address.toLowerCase(), 'unknown' as const])));
	const counts = new Map<string, {total: number; unverified: number}>();
	for (const item of subaddresses.results) {
		const count = counts.get(item.redirectionId) ?? {total: 0, unverified: 0};
		count.total++;
		if (statuses[item.destinationAddress.toLowerCase()] === 'missing' || statuses[item.destinationAddress.toLowerCase()] === 'pending') count.unverified++;
		counts.set(item.redirectionId, count);
	}
	return json({redirections: result.results.map(row => ({...serializeRedirection(row), destinationVerification: statuses[row.destinationAddress.toLowerCase()] ?? 'unknown', subaddressCount: counts.get(row.id)?.total ?? 0, unverifiedSubaddressCount: counts.get(row.id)?.unverified ?? 0}))});
}

type SubaddressRow = {id: string; tag: string; destinationAddress: string; createdAt: number; updatedAt: number};

async function ownedRedirection(userId: string, id: string, env: AuthEnv): Promise<{id: string; sourceAddress: string; destinationAddress: string} | null> {
	return env.DB.prepare('SELECT id, sourceAddress, destinationAddress FROM email_redirection WHERE id = ? AND userId = ? AND pendingPayment = 0').bind(id, userId).first();
}

function normalizeSubaddressTag(value: unknown, sourceAddress: string): string | null {
	if (typeof value !== 'string') return null;
	const tag = value.trim().toLowerCase();
	const localLength = sourceAddress.indexOf('@');
	return /^[a-z0-9][a-z0-9._-]{0,62}$/.test(tag) && localLength + 1 + tag.length <= 64 ? tag : null;
}

async function listSubaddresses(userId: string, redirectionId: string, env: AuthEnv): Promise<Response> {
	const base = await ownedRedirection(userId, redirectionId, env);
	if (!base) return json({error: 'Alias not found.'}, 404);
	const result = await env.DB.prepare('SELECT id, tag, destinationAddress, createdAt, updatedAt FROM email_subaddress WHERE redirectionId = ? ORDER BY tag').bind(redirectionId).all<SubaddressRow>();
	const addresses = result.results.map(row => row.destinationAddress);
	const statuses = await destinationStatuses(env, addresses).catch(() => Object.fromEntries(addresses.map(address => [address.toLowerCase(), 'unknown' as const])));
	return json({subaddresses: result.results.map(row => ({...row, sourceAddress: `${base.sourceAddress.slice(0, -'@onion.email'.length)}+${row.tag}@onion.email`, destinationVerification: statuses[row.destinationAddress.toLowerCase()] ?? 'unknown'}))});
}

async function saveSubaddress(request: Request, userId: string, redirectionId: string, subaddressId: string | null, env: AuthEnv): Promise<Response> {
	if (request.headers.get('Origin') && request.headers.get('Origin') !== new URL(request.url).origin) return json({error: 'Invalid request origin.'}, 403);
	const base = await ownedRedirection(userId, redirectionId, env);
	if (!base) return json({error: 'Alias not found.'}, 404);
	let body: {tag?: unknown; destinationAddress?: unknown};
	try {body = await request.json();} catch {return json({error: 'Enter a tag and destination address.'}, 400);}
	const tag = normalizeSubaddressTag(body?.tag, base.sourceAddress);
	const destinationAddress = normalizeDestinationAddress(body?.destinationAddress);
	if (!tag) return json({error: 'Use a tag of letters, numbers, dots, underscores or hyphens; the whole address must fit within 64 characters.'}, 400);
	if (!destinationAddress) return json({error: 'Use a plain destination email address of at most 90 characters.'}, 400);
	if (destinationAddress === base.sourceAddress) return json({error: 'Choose a destination different from the base alias to avoid a forwarding loop.'}, 400);
	const verificationError = await requireVerifiedDestination(env, destinationAddress);
	if (verificationError) return verificationError;
	const now = Math.floor(Date.now() / 1000);
	try {
		if (subaddressId) {
			const result = await env.DB.prepare('UPDATE email_subaddress SET tag = ?, destinationAddress = ?, updatedAt = ? WHERE id = ? AND redirectionId = ?').bind(tag, destinationAddress, now, subaddressId, redirectionId).run();
			if (result.meta.changes !== 1) return json({error: 'Subaddress not found.'}, 404);
		} else {
			await env.DB.prepare('INSERT INTO email_subaddress (id, redirectionId, tag, destinationAddress, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), redirectionId, tag, destinationAddress, now, now).run();
		}
		return listSubaddresses(userId, redirectionId, env);
	} catch (error) {
		if (error instanceof Error && error.message.includes('UNIQUE')) return json({error: 'That tag is already configured for this alias.'}, 409);
		throw error;
	}
}

async function deleteSubaddress(userId: string, redirectionId: string, subaddressId: string, env: AuthEnv): Promise<Response> {
	const result = await env.DB.prepare('DELETE FROM email_subaddress WHERE id = ? AND redirectionId = ? AND redirectionId IN (SELECT id FROM email_redirection WHERE userId = ? AND pendingPayment = 0)').bind(subaddressId, redirectionId, userId).run();
	return result.meta.changes === 1 ? new Response(null, {status: 204}) : json({error: 'Subaddress not found.'}, 404);
}

async function listAliasPurchases(userId: string, env: AuthEnv): Promise<Response> {
	const result = await env.DB.prepare(`SELECT id, sourceAddress, destinationAddress, provider, periods, status, checkoutUrl, createdAt, paidAt
		FROM alias_purchase WHERE userId = ? AND status IN ('pending', 'address_taken') ORDER BY createdAt DESC LIMIT 20`).bind(userId).all();
	return json({purchases: result.results});
}

async function createAliasPurchase(request: Request, userId: string, env: AuthEnv): Promise<Response> {
	if (request.headers.get('Origin') && request.headers.get('Origin') !== new URL(request.url).origin) return json({error: 'Invalid request origin.'}, 403);
	let body: {form?: Record<string, unknown>; provider?: unknown; periods?: unknown; referrals?: unknown};
	try {body = await request.json();} catch {return json({error: 'Invalid order.'}, 400);}
	if (!body || typeof body !== 'object' || !body.form || typeof body.form !== 'object') return json({error: 'Invalid order.'}, 400);
	const methods = paymentSettings(env);
	const provider = body.provider;
	if (provider !== 'coreport' && provider !== 'corepay_once' && provider !== 'corepay_recurring') return json({error: 'Choose a payment method.'}, 400);
	if (provider === 'coreport' ? !methods.coreport : !methods.corepay) return json({error: 'This payment method is unavailable.'}, 503);
	const periods = provider === 'corepay_recurring' ? 1 : Number(body.periods);
	if (!Number.isInteger(periods) || periods < 1 || periods > 24) return json({error: 'Choose between 1 and 24 periods of 30 days.'}, 400);
	const form = body.form;
	if (form.preservePlus !== undefined && typeof form.preservePlus !== 'boolean') return json({error: 'Invalid + addressing preference.'}, 400);
	if (form.requireSignature !== undefined && typeof form.requireSignature !== 'boolean') return json({error: 'Invalid signature preference.'}, 400);
	if (form.whitelistMode !== 'default' && form.whitelistMode !== 'off' && form.whitelistMode !== 'custom') return json({error: 'Choose a sender whitelist.'}, 400);
	const whitelistMode = form.whitelistMode;
	const whitelistId = whitelistMode === 'custom' ? form.whitelistId : null;
	if (whitelistMode === 'custom' && (typeof whitelistId !== 'string' || !await env.DB.prepare('SELECT 1 FROM sender_whitelist WHERE id = ? AND userId = ?').bind(whitelistId, userId).first())) return json({error: 'Select one of your sender whitelists.'}, 400);
	const sourceAddress = normalizeAddress(form.sourceAddress);
	const destinationAddress = normalizeDestinationAddress(form.destinationAddress);
	const sourceError = validateSourceAddress(sourceAddress);
	if (sourceError) return sourceError;
	if (!sourceAddress) return json({error: 'Enter a valid Onion Email address.'}, 400);
	if (!destinationAddress || sourceAddress === destinationAddress) return json({error: 'Choose a different plain destination email address.'}, 400);
	if (await env.DB.prepare('SELECT 1 FROM email_redirection WHERE sourceAddress = ?').bind(sourceAddress).first()) return json({error: 'That Onion Email address is already in use.'}, 409);
	const verificationError = await requireVerifiedDestination(env, destinationAddress);
	if (verificationError) return verificationError;
	const id = crypto.randomUUID();
	const now = Math.floor(Date.now() / 1000);
	const amountCents = provider === 'corepay_recurring' ? PRICE_PER_PERIOD_CENTS : oneTimePriceCents(periods);
	const origin = new URL(request.url).origin;
	let checkoutUrl: string;
	let paymentId: string | null = null;
	if (provider === 'coreport') {
		if (body.referrals !== undefined) await insertAccountReferral(userId, body.referrals, env);
		const referralRow = await env.DB.prepare('SELECT referrals FROM account_referral WHERE userId = ?').bind(userId).first<{referrals:string}>();
		let referrals: string[] = [];
		if (referralRow) {try {referrals = normalizeReferrals(JSON.parse(referralRow.referrals)) ?? [];} catch {/* Ignore invalid historical data. */}}
		checkoutUrl = coreportCheckoutUrl(env.COREPORT_BASE_URL || COREPORT_BASE_URL, env.COREPORT_MERCHANT_CORE_ID!, id, periods, `${origin}/api/payments/coreport/webhook`, `${origin}/account/order?billing=success`, referrals);
	} else {
		const recurring = provider === 'corepay_recurring';
		const link = corepayCheckoutUrl(env.COREPAY_BASE_URL || COREPAY_BASE_URL, env.COREPAY_MERCHANT_CORE_ID!, id, sourceAddress, `${origin}/api/payments/corepay/webhook`, periods, recurring);
		try {
			const response = await fetch(link, {redirect: 'manual'});
			if (response.status !== 302) return json({error: 'CorePay could not prepare a payment link.'}, 502);
			const target = new URL(response.headers.get('Location') || '');
			if (target.protocol !== 'https:' || target.hostname !== 'app.ping.exchange' || target.searchParams.get('address') !== env.COREPAY_MERCHANT_CORE_ID || target.searchParams.get('currency')?.toUpperCase() !== 'USD' || target.searchParams.get('amount') !== String(amountCents / 100) || target.searchParams.get('digitize') !== '1' || (recurring ? target.searchParams.get('rc') !== '30d' : target.searchParams.has('rc'))) return json({error: 'CorePay returned an unexpected payment link.'}, 502);
			paymentId = target.searchParams.get('payment-id');
			if (!paymentId || !/^[a-f0-9]{32}$/.test(paymentId)) return json({error: 'CorePay did not return a valid payment reference.'}, 502);
			checkoutUrl = target.href;
		} catch {return json({error: 'CorePay is temporarily unavailable.'}, 502);}
	}
	await env.DB.prepare(`INSERT INTO alias_purchase (id, userId, sourceAddress, destinationAddress, preservePlus, whitelistMode, whitelistId, requireSignature, provider, periods, amountCents, paymentId, checkoutUrl, createdAt)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, userId, sourceAddress, destinationAddress, form.preservePlus !== false ? 1 : 0, whitelistMode, whitelistId, form.requireSignature === true ? 1 : 0, provider, periods, amountCents, paymentId, checkoutUrl, now).run();
	return json({checkoutUrl, purchaseId: id}, 201);
}

async function activateAliasPurchase(purchase: AliasPurchaseRow, sourceAddress: string, transactionId: string, env: AuthEnv): Promise<'fulfilled' | 'address_taken' | 'address_taken_new' | 'retry'> {
	const now = Math.floor(Date.now() / 1000);
	const redirectionId = crypto.randomUUID();
	const extra = purchase.status === 'address_taken' && purchase.provider === 'corepay_recurring'
		? (await env.DB.prepare('SELECT COUNT(*) AS count FROM alias_purchase_receipt WHERE purchaseId = ?').bind(purchase.id).first<{count:number}>())?.count ?? 0 : 0;
	const expiry = addPaidPeriods(now, purchase.periods + extra, 30);
	const result = await env.DB.batch([
		env.DB.prepare(`INSERT OR IGNORE INTO email_redirection (id, userId, sourceAddress, destinationAddress, preservePlus, allowWhitelist, whitelistMode, whitelistId, requireSignature, expiresAt, pendingPayment, createdAt, updatedAt)
			SELECT ?, p.userId, ?, p.destinationAddress, p.preservePlus,
			CASE WHEN p.whitelistMode = 'off' OR (p.whitelistMode = 'custom' AND w.id IS NULL) THEN 0 ELSE 1 END,
			CASE WHEN p.whitelistMode = 'custom' AND w.id IS NULL THEN 'off' ELSE p.whitelistMode END,
			CASE WHEN p.whitelistMode = 'custom' THEN w.id ELSE NULL END,
			p.requireSignature, ?, 0, ?, ? FROM alias_purchase p LEFT JOIN sender_whitelist w ON w.id = p.whitelistId AND w.userId = p.userId
			WHERE p.id = ? AND p.status = ? AND (SELECT COUNT(*) FROM alias_purchase_receipt WHERE purchaseId = p.id) = ?`).bind(redirectionId, sourceAddress, expiry, now, now, purchase.id, purchase.status, extra),
		env.DB.prepare(`UPDATE alias_purchase SET sourceAddress = ?, status = 'fulfilled', redirectionId = ?, transactionId = COALESCE(transactionId, ?), paidAt = COALESCE(paidAt, ?), fulfilledAt = ?
			WHERE id = ? AND status = ? AND changes() = 1`).bind(sourceAddress, redirectionId, transactionId, now, now, purchase.id, purchase.status),
		env.DB.prepare(`UPDATE alias_purchase SET status = 'address_taken', transactionId = ?, paidAt = ?
			WHERE id = ? AND status = 'pending' AND EXISTS (SELECT 1 FROM email_redirection WHERE sourceAddress = ?)`).bind(transactionId, now, purchase.id, sourceAddress),
		env.DB.prepare(`INSERT INTO alias_subscription (redirectionId, userId, provider, status, currentPeriodEnd, corepayIntentId, corepayPaymentId, corepayCheckoutUrl, periodDays, createdAt, updatedAt)
			SELECT redirectionId, userId, 'corepay', 'active', ?, id, paymentId, checkoutUrl, 30, ?, ? FROM alias_purchase
			WHERE id = ? AND status = 'fulfilled' AND redirectionId = ? AND provider = 'corepay_recurring'`).bind(expiry, now, now, purchase.id, redirectionId),
		env.DB.prepare(`INSERT INTO corepay_receipt (transactionId, redirectionId, paymentId, receivedAt, appliedAt)
			SELECT ?, redirectionId, paymentId, ?, ? FROM alias_purchase WHERE id = ? AND status = 'fulfilled' AND redirectionId = ? AND provider = 'corepay_recurring'`).bind(transactionId, now, now, purchase.id, redirectionId),
		env.DB.prepare(`INSERT INTO corepay_receipt (transactionId, redirectionId, paymentId, receivedAt, appliedAt)
			SELECT r.transactionId, p.redirectionId, p.paymentId, r.receivedAt, ? FROM alias_purchase_receipt r JOIN alias_purchase p ON p.id = r.purchaseId
			WHERE p.id = ? AND p.status = 'fulfilled' AND p.redirectionId = ? AND p.provider = 'corepay_recurring'`).bind(now, purchase.id, redirectionId),
	]);
	const current = await env.DB.prepare('SELECT status, redirectionId FROM alias_purchase WHERE id = ?').bind(purchase.id).first<{status:string;redirectionId:string|null}>();
	if (current?.status === 'fulfilled') return 'fulfilled';
	if (current?.status === 'address_taken') return result[2].meta.changes === 1 ? 'address_taken_new' : 'address_taken';
	return 'retry';
}

async function notifyAliasPurchaseConflict(purchase: AliasPurchaseRow, env: AuthEnv): Promise<void> {
	if (!env.EMAIL) return;
	const accountUrl = `${env.BETTER_AUTH_URL || 'https://onion.email'}/account/order`;
	try {
		const notification = await env.DB.prepare('SELECT email FROM account_notification WHERE userId = ? AND dismissed = 1').bind(purchase.userId).first<{email:string|null}>();
		const recipient = notification?.email || purchase.destinationAddress;
		const message = `Another verified payment claimed ${purchase.sourceAddress} first. Your payment is recorded. Choose a different available Onion Email address for this paid order without paying again: ${accountUrl}`;
		await env.EMAIL.send({to: recipient, from: {email: 'notifications@onion.email', name: 'Onion Email'}, replyTo: 'info@onion.email', subject: 'Choose another address for your paid Onion Email order', text: message, html: `<p>Another verified payment claimed ${escapeHtml(purchase.sourceAddress)} first. Your payment is recorded.</p><p><a href="${escapeHtml(accountUrl)}">Choose a different address without paying again</a></p>`});
	} catch (error) {
		console.error(JSON.stringify({event: 'alias_purchase_conflict_notice_failed', purchaseId: purchase.id, error: error instanceof Error ? error.message : String(error)}));
	}
}

async function claimAliasPurchase(request: Request, userId: string, id: string, env: AuthEnv): Promise<Response> {
	if (request.headers.get('Origin') && request.headers.get('Origin') !== new URL(request.url).origin) return json({error: 'Invalid request origin.'}, 403);
	let body: {sourceAddress?: unknown};
	try {body = await request.json();} catch {return json({error: 'Choose an address.'}, 400);}
	const sourceAddress = normalizeAddress(body.sourceAddress);
	const sourceError = validateSourceAddress(sourceAddress);
	if (sourceError) return sourceError;
	if (!sourceAddress) return json({error: 'Enter a valid Onion Email address.'}, 400);
	const purchase = await env.DB.prepare('SELECT * FROM alias_purchase WHERE id = ? AND userId = ? AND status = ?').bind(id, userId, 'address_taken').first<AliasPurchaseRow>();
	if (!purchase || !purchase.transactionId) return json({error: 'No paid order needs a replacement address.'}, 404);
	const status = await activateAliasPurchase(purchase, sourceAddress, purchase.transactionId, env);
	if (status === 'fulfilled') return json({redirectionId: (await env.DB.prepare('SELECT redirectionId FROM alias_purchase WHERE id = ?').bind(id).first<{redirectionId:string}>())?.redirectionId});
	return json({error: status.startsWith('address_taken') ? 'That Onion Email address is already in use. Choose another.' : 'Could not activate this address. Please try again.'}, status.startsWith('address_taken') ? 409 : 503);
}

async function updateRedirection(request: Request, userId: string, id: string, env: AuthEnv): Promise<Response> {
	const body = await request.json<{sourceAddress?: unknown; destinationAddress?: unknown; preservePlus?: unknown; allowWhitelist?: unknown; whitelistMode?: unknown; whitelistId?: unknown; requireSignature?: unknown}>();
	if (body.allowWhitelist !== undefined && typeof body.allowWhitelist !== 'boolean') return json({error: 'Whitelist preference must be a boolean.'}, 400);
	if (body.requireSignature !== undefined && typeof body.requireSignature !== 'boolean') return json({error: 'Signature preference must be a boolean.'}, 400);
	if (body.whitelistMode !== undefined && (typeof body.whitelistMode !== 'string' || !['default', 'off', 'custom'].includes(body.whitelistMode))) return json({error: 'Choose default, off, or custom whitelist.'}, 400);
	const whitelistMode = body.whitelistMode as string | undefined ?? (body.allowWhitelist === undefined ? undefined : body.allowWhitelist ? 'default' : 'off');
	const current = await env.DB.prepare('SELECT sourceAddress, whitelistMode, whitelistId, destinationAddress FROM email_redirection WHERE id = ? AND userId = ? AND pendingPayment = 0').bind(id, userId).first<{sourceAddress:string;whitelistMode:string;whitelistId:string|null;destinationAddress:string}>();
	if (!current) return json({error: 'Redirection not found.'}, 404);
	const nextMode = whitelistMode ?? current.whitelistMode;
	const whitelistId = nextMode === 'custom' ? body.whitelistId ?? current.whitelistId : null;
	if (nextMode === 'custom' && (typeof whitelistId !== 'string' || !(await env.DB.prepare('SELECT id FROM sender_whitelist WHERE id = ? AND userId = ?').bind(whitelistId, userId).first()))) return json({error: 'Select one of your sender whitelists.'}, 400);
	const sourceAddress = normalizeAddress(body.sourceAddress);
	const destinationAddress = normalizeDestinationAddress(body.destinationAddress);
	const sourceError = sourceAddress === current.sourceAddress ? null : validateSourceAddress(sourceAddress);
	if (sourceError) return sourceError;
	if (!destinationAddress) return json({error: 'Use a plain destination email address without + addressing.'}, 400);
	if (sourceAddress === destinationAddress) return json({error: 'Source and destination addresses must be different.'}, 400);
	if (destinationAddress !== current.destinationAddress) {
		const verificationError = await requireVerifiedDestination(env, destinationAddress);
		if (verificationError) return verificationError;
	}
	try {
		const result = await env.DB.prepare(`UPDATE email_redirection SET sourceAddress = ?, destinationAddress = ?, preservePlus = ?, allowWhitelist = COALESCE(?, allowWhitelist, 1), whitelistMode = COALESCE(?, whitelistMode), whitelistId = ?, requireSignature = COALESCE(?, requireSignature), updatedAt = ? WHERE id = ? AND userId = ? AND pendingPayment = 0`).bind(sourceAddress, destinationAddress, body.preservePlus === true ? 1 : 0, whitelistMode === undefined ? null : whitelistMode === 'off' ? 0 : 1, whitelistMode ?? null, whitelistId, body.requireSignature === undefined ? null : body.requireSignature ? 1 : 0, Math.floor(Date.now() / 1000), id, userId).run();
		if (result.meta.changes !== 1) return json({error: 'Redirection not found.'}, 404);
		const row = await env.DB.prepare(`SELECT id, sourceAddress, destinationAddress, preservePlus, allowWhitelist, whitelistMode, whitelistId, requireSignature, sponsored, sponsored_level, expiresAt, createdAt, updatedAt FROM email_redirection WHERE id = ?`).bind(id).first<RedirectionRow>();
		return json({redirection: row && serializeRedirection(row)});
	} catch (error) {
		if (error instanceof Error && error.message.includes('UNIQUE')) return json({error: 'That Onion Email address is already in use.'}, 409);
		throw error;
	}
}

async function deleteRedirection(userId: string, id: string, env: AuthEnv): Promise<Response> {
	const pending = await env.DB.prepare('SELECT pendingPayment FROM email_redirection WHERE id = ? AND userId = ?').bind(id, userId).first<{pendingPayment:number}>();
	if (pending?.pendingPayment === 1) return json({error: 'Use the pending-order cancellation action before checkout starts.'}, 409);
	const subscription = await env.DB.prepare(`SELECT * FROM alias_subscription WHERE redirectionId = ? AND userId = ?`).bind(id, userId).first<AliasSubscriptionRow>();
	if (subscription?.provider === 'stripe') {
		const stripe = stripeClient(env.STRIPE_SECRET_KEY);
		if (subscription.stripeSubscriptionId) {
			const current = await stripe.subscriptions.retrieve(subscription.stripeSubscriptionId);
			if (current.status !== 'canceled' && current.status !== 'incomplete_expired') await stripe.subscriptions.cancel(current.id);
		} else if (subscription.checkoutSessionId) {
			const session = await stripe.checkout.sessions.retrieve(subscription.checkoutSessionId);
			if (session.status === 'open') await stripe.checkout.sessions.expire(session.id);
			else if (session.subscription) {
				const currentId = typeof session.subscription === 'string' ? session.subscription : session.subscription.id;
				const current = await stripe.subscriptions.retrieve(currentId);
				if (current.status !== 'canceled' && current.status !== 'incomplete_expired') await stripe.subscriptions.cancel(current.id);
			}
		}
	}
	const result = await env.DB.prepare(`DELETE FROM email_redirection WHERE id = ? AND userId = ?`).bind(id, userId).run();
	return result.meta.changes === 1 ? new Response(null, {status: 204}) : json({error: 'Redirection not found.'}, 404);
}

async function createSubscriptionCheckout(request: Request, user: {id: string; email: string}, id: string, env: AuthEnv): Promise<Response> {
	if (request.headers.get('Origin') && request.headers.get('Origin') !== new URL(request.url).origin) return json({error: 'Invalid request origin.'}, 403);
	if (!paymentSettings(env).stripe) return json({error: 'Stripe subscriptions are unavailable.'}, 503);
	const alias = await env.DB.prepare(`SELECT id, sourceAddress, sponsored, expiresAt FROM email_redirection WHERE id = ? AND userId = ?`).bind(id, user.id).first<{id: string; sourceAddress: string; sponsored: number; expiresAt: number}>();
	if (!alias) return json({error: 'Alias not found.'}, 404);
	const orderError = validateOrderableAddress(alias.sourceAddress);
	if (orderError) return orderError;
	if (alias.sponsored === 1) return json({error: 'Sponsored aliases do not need a subscription.'}, 400);
	const stripe = stripeClient(env.STRIPE_SECRET_KEY);
	const price = await stripe.prices.retrieve(env.STRIPE_PRICE_ID);
	if (!expectedPrice(price)) return json({error: 'The Stripe price must be active, USD $10 per month.'}, 503);
	const existing = await env.DB.prepare(`SELECT * FROM alias_subscription WHERE redirectionId = ? AND userId = ?`).bind(id, user.id).first<AliasSubscriptionRow>();
	if (existing?.provider === 'corepay') return json({error: 'This alias already has a CorePay payment link. Manage it with the payment provider.'}, 409);
	if (existing && !['checkout_pending', 'canceled', 'incomplete_expired'].includes(existing.status)) return json({error: 'This alias already has a subscription. Manage it in Stripe billing.'}, 409);
	if (existing?.status === 'checkout_pending' && existing.checkoutSessionId) {
		const pending = await stripe.checkout.sessions.retrieve(existing.checkoutSessionId);
		if (pending.status === 'open' && pending.url) return json({checkoutUrl: pending.url});
		if (pending.status === 'complete') return json({error: 'Checkout is complete. Refresh your aliases in a moment.'}, 409);
	}
	const customer = await env.DB.prepare(`SELECT stripeCustomerId FROM alias_subscription WHERE userId = ? AND stripeCustomerId IS NOT NULL LIMIT 1`).bind(user.id).first<{stripeCustomerId: string}>();
	const now = Math.floor(Date.now() / 1000);
	const origin = new URL(request.url).origin;
	const session = await stripe.checkout.sessions.create({
		mode: 'subscription',
		payment_method_collection: 'always',
		line_items: [{price: price.id, quantity: 1}],
		client_reference_id: user.id,
		customer: customer?.stripeCustomerId || undefined,
		customer_email: customer ? undefined : user.email.endsWith('@connect.invalid') || user.email.endsWith('@corepass.onion.email') ? undefined : user.email,
		metadata: {redirectionId: id, userId: user.id},
		subscription_data: {
			metadata: {redirectionId: id, userId: user.id},
			...(alias.expiresAt > now ? {trial_end: Math.max(alias.expiresAt, now + 2 * DAY_SECONDS + 300)} : {}),
		},
		success_url: `${origin}/account?billing=success`,
		cancel_url: `${origin}/account?billing=cancelled`,
	});
	if (!session.url) throw new Error('Stripe did not return a checkout URL.');
	try {
		const saved = await env.DB.prepare(`INSERT INTO alias_subscription (redirectionId, userId, checkoutSessionId, provider, status, createdAt, updatedAt) VALUES (?, ?, ?, 'stripe', 'checkout_pending', ?, ?) ON CONFLICT(redirectionId) DO UPDATE SET checkoutSessionId = excluded.checkoutSessionId, stripeSubscriptionId = NULL, corepayIntentId = NULL, corepayPaymentId = NULL, corepayCheckoutUrl = NULL, provider = 'stripe', status = 'checkout_pending', graceUntil = 0, cancelAtPeriodEnd = 0, updatedAt = excluded.updatedAt WHERE alias_subscription.userId = excluded.userId AND alias_subscription.status IN ('checkout_pending', 'canceled', 'incomplete_expired')`).bind(id, user.id, session.id, now, now).run();
		if (saved.meta.changes !== 1) {
			await stripe.checkout.sessions.expire(session.id);
			return json({error: 'This alias already has a subscription. Refresh and try again.'}, 409);
		}
	} catch (error) {
		await stripe.checkout.sessions.expire(session.id).catch(() => undefined);
		throw error;
	}
	return json({checkoutUrl: session.url}, 201);
}

async function openBillingPortal(request: Request, userId: string, id: string, env: AuthEnv): Promise<Response> {
	if (request.headers.get('Origin') && request.headers.get('Origin') !== new URL(request.url).origin) return json({error: 'Invalid request origin.'}, 403);
	const subscription = await env.DB.prepare(`SELECT s.stripeCustomerId FROM alias_subscription s JOIN email_redirection r ON r.id = s.redirectionId WHERE s.redirectionId = ? AND r.userId = ?`).bind(id, userId).first<{stripeCustomerId: string | null}>();
	if (!subscription?.stripeCustomerId) return json({error: 'No Stripe billing account is connected to this alias.'}, 404);
	const session = await stripeClient(env.STRIPE_SECRET_KEY).billingPortal.sessions.create({customer: subscription.stripeCustomerId, return_url: `${new URL(request.url).origin}/account`});
	return json({portalUrl: session.url});
}

async function createCorepaySubscription(request: Request, userId: string, id: string, env: AuthEnv): Promise<Response> {
	if (request.headers.get('Origin') && request.headers.get('Origin') !== new URL(request.url).origin) return json({error: 'Invalid request origin.'}, 403);
	if (!paymentSettings(env).corepay) return json({error: 'CorePay subscriptions are unavailable.'}, 503);
	const alias = await env.DB.prepare(`SELECT id, sourceAddress, sponsored FROM email_redirection WHERE id = ? AND userId = ?`).bind(id, userId).first<{id: string; sourceAddress: string; sponsored: number}>();
	if (!alias) return json({error: 'Alias not found.'}, 404);
	const orderError = validateOrderableAddress(alias.sourceAddress);
	if (orderError) return orderError;
	if (alias.sponsored === 1) return json({error: 'Sponsored aliases do not need payment.'}, 400);
	const existing = await env.DB.prepare(`SELECT * FROM alias_subscription WHERE redirectionId = ? AND userId = ?`).bind(id, userId).first<AliasSubscriptionRow>();
	if (existing?.provider === 'corepay') {
		if (existing.status === 'checkout_pending' && existing.corepayCheckoutUrl) return json({checkoutUrl: existing.corepayCheckoutUrl});
		return json({error: 'This alias already has a CorePay subscription.'}, 409);
	}
	if (existing && !['canceled', 'incomplete_expired'].includes(existing.status)) return json({error: 'This alias already has a Stripe subscription. Manage or cancel it before switching.'}, 409);
	const intentId = crypto.randomUUID();
	const origin = new URL(request.url).origin;
	const link = corepayCheckoutUrl(env.COREPAY_BASE_URL || COREPAY_BASE_URL, env.COREPAY_MERCHANT_CORE_ID!, intentId, alias.sourceAddress, `${origin}/api/payments/corepay/webhook`);
	let checkoutUrl: URL;
	try {
		const response = await fetch(link, {redirect: 'manual'});
		if (response.status !== 302) return json({error: 'CorePay could not prepare a payment link.'}, 502);
		checkoutUrl = new URL(response.headers.get('Location') || '');
		if (checkoutUrl.protocol !== 'https:' || checkoutUrl.hostname !== 'app.ping.exchange' || checkoutUrl.searchParams.get('address') !== env.COREPAY_MERCHANT_CORE_ID || checkoutUrl.searchParams.get('currency')?.toUpperCase() !== 'USD' || checkoutUrl.searchParams.get('amount') !== String(PRICE_PER_PERIOD_CENTS / 100) || checkoutUrl.searchParams.get('digitize') !== '1' || checkoutUrl.searchParams.get('rc') !== '30d') return json({error: 'CorePay returned an unexpected payment link.'}, 502);
	} catch {
		return json({error: 'CorePay is temporarily unavailable. Please try again.'}, 502);
	}
	const paymentId = checkoutUrl.searchParams.get('payment-id');
	if (!paymentId || !/^[a-f0-9]{32}$/.test(paymentId)) return json({error: 'CorePay did not return a valid payment reference.'}, 502);
	const now = Math.floor(Date.now() / 1000);
	const saved = await env.DB.prepare(`INSERT INTO alias_subscription (redirectionId, userId, provider, status, corepayIntentId, corepayPaymentId, corepayCheckoutUrl, periodDays, createdAt, updatedAt) VALUES (?, ?, 'corepay', 'checkout_pending', ?, ?, ?, 30, ?, ?) ON CONFLICT(redirectionId) DO UPDATE SET provider = 'corepay', status = 'checkout_pending', stripeSubscriptionId = NULL, stripeCustomerId = NULL, checkoutSessionId = NULL, corepayIntentId = excluded.corepayIntentId, corepayPaymentId = excluded.corepayPaymentId, corepayCheckoutUrl = excluded.corepayCheckoutUrl, periodDays = 30, graceUntil = 0, cancelAtPeriodEnd = 0, updatedAt = excluded.updatedAt WHERE alias_subscription.userId = excluded.userId AND alias_subscription.provider = 'stripe' AND alias_subscription.status IN ('canceled', 'incomplete_expired')`).bind(id, userId, intentId, paymentId, checkoutUrl.href, now, now).run();
	if (saved.meta.changes !== 1) return json({error: 'Payment selection changed. Refresh and try again.'}, 409);
	return json({checkoutUrl: checkoutUrl.href}, 201);
}

async function createOneTimePayment(request: Request, userId: string, id: string, env: AuthEnv): Promise<Response> {
	if (request.headers.get('Origin') && request.headers.get('Origin') !== new URL(request.url).origin) return json({error: 'Invalid request origin.'}, 403);
	if (!paymentSettings(env).coreport) return json({error: 'CorePort one-time payments are unavailable.'}, 503);
	let body: {months?: unknown; referrals?: unknown};
	try { body = await request.json<{months?: unknown; referrals?: unknown}>(); } catch { return json({error: 'Choose how many 30-day periods to add.'}, 400); }
	if (!Number.isInteger(body.months) || Number(body.months) < 1 || Number(body.months) > 24) return json({error: 'Choose between 1 and 24 periods of 30 days.'}, 400);
	const months = Number(body.months);
	const alias = await env.DB.prepare(`SELECT id, sourceAddress, sponsored FROM email_redirection WHERE id = ? AND userId = ?`).bind(id, userId).first<{id: string; sourceAddress: string; sponsored: number}>();
	if (!alias) return json({error: 'Alias not found.'}, 404);
	const orderError = validateOrderableAddress(alias.sourceAddress);
	if (orderError) return orderError;
	if (alias.sponsored === 1) return json({error: 'Sponsored aliases do not need payment.'}, 400);
	const recurring = await env.DB.prepare(`SELECT provider, status, cancelAtPeriodEnd FROM alias_subscription WHERE redirectionId = ?`).bind(id).first<{provider: string; status: string; cancelAtPeriodEnd: number}>();
	if (recurring && recurring.cancelAtPeriodEnd !== 1 && !['canceled', 'incomplete_expired'].includes(recurring.status)) return json({error: 'Cancel the recurring subscription before buying one-time periods.'}, 409);
	if (body.referrals !== undefined) await insertAccountReferral(userId, body.referrals, env);
	const now = Math.floor(Date.now() / 1000);
	const orderId = crypto.randomUUID();
	await env.DB.batch([
		env.DB.prepare(`INSERT INTO redirection_payment (id, userId, days, months, periodDays, amountCents, provider, status, createdAt) VALUES (?, ?, 0, ?, 30, ?, 'coreport', 'pending', ?)`).bind(orderId, userId, months, oneTimePriceCents(months), now),
		env.DB.prepare(`INSERT INTO redirection_payment_item (paymentId, redirectionId) VALUES (?, ?)`).bind(orderId, id),
	]);
	const referralRow = await env.DB.prepare('SELECT referrals FROM account_referral WHERE userId = ?').bind(userId).first<{referrals:string}>();
	let referrals: string[] = [];
	if (referralRow) {
		try { referrals = normalizeReferrals(JSON.parse(referralRow.referrals)) ?? []; } catch { referrals = []; }
	}
	const origin = new URL(request.url).origin;
	return json({checkoutUrl: coreportCheckoutUrl(env.COREPORT_BASE_URL || COREPORT_BASE_URL, env.COREPORT_MERCHANT_CORE_ID!, orderId, months, `${origin}/api/payments/coreport/webhook`, `${origin}/account?billing=success`, referrals), orderId}, 201);
}

async function insertAccountReferral(userId: string, values: unknown, env: AuthEnv): Promise<boolean> {
	const incoming = normalizeReferrals(values);
	if (!incoming) return false;
	for (let attempt = 0; attempt < 3; attempt++) {
		const row = await env.DB.prepare('SELECT referrals FROM account_referral WHERE userId = ?').bind(userId).first<{referrals:string}>();
		if (!row) {
			const inserted = await env.DB.prepare('INSERT OR IGNORE INTO account_referral (userId, referrals, createdAt) VALUES (?, ?, ?)').bind(userId, JSON.stringify(incoming), Math.floor(Date.now() / 1000)).run();
			if (inserted.meta.changes === 1) return true;
			continue;
		}
		let existing: string[] | null = null;
		try {existing = normalizeReferrals(JSON.parse(row.referrals));} catch {return false;}
		if (!existing) return false;
		const merged = mergeReferrals(existing, incoming);
		if (!merged) return false;
		const canonical = JSON.stringify(merged);
		if (canonical === row.referrals) return true;
		const updated = await env.DB.prepare('UPDATE account_referral SET referrals = ? WHERE userId = ? AND referrals = ?').bind(canonical, userId, row.referrals).run();
		if (updated.meta.changes === 1) return true;
	}
	return false;
}

async function saveAccountReferral(request: Request, userId: string, env: AuthEnv): Promise<Response> {
	let body: {referrals?: unknown};
	try {body = await request.json<{referrals?: unknown}>();} catch {return json({error: 'Invalid referral.'}, 400);}
	if (!body || typeof body !== 'object') return json({error: 'Invalid referral.'}, 400);
	if (!await insertAccountReferral(userId, body.referrals, env)) return json({error: 'Invalid referral.'}, 400);
	return new Response(null, {status: 204});
}

function gatePayConfig(env: AuthEnv): GatePayConfig {
	return {
		clientId: env.GATEPAY_CLIENT_ID!,
		apiSecret: env.GATEPAY_API_SECRET!,
		chain: env.GATEPAY_CHAIN!,
		fullCurrType: env.GATEPAY_FULL_CURR_TYPE!,
		apiBaseUrl: env.GATEPAY_API_BASE_URL,
	};
}

async function createGatePayPayment(request: Request, userId: string, id: string, env: AuthEnv): Promise<Response> {
	if (request.headers.get('Origin') && request.headers.get('Origin') !== new URL(request.url).origin) return json({error: 'Invalid request origin.'}, 403);
	if (!paymentSettings(env).gatepay) return json({error: 'Crypto Payment is unavailable.'}, 503);
	let body: {months?: unknown};
	try { body = await request.json<{months?: unknown}>(); } catch { return json({error: 'Choose how many 30-day periods to add.'}, 400); }
	if (!Number.isInteger(body.months) || Number(body.months) < 1 || Number(body.months) > 24) return json({error: 'Choose between 1 and 24 periods of 30 days.'}, 400);
	const months = Number(body.months);
	const alias = await env.DB.prepare(`SELECT id, sourceAddress, sponsored FROM email_redirection WHERE id = ? AND userId = ?`).bind(id, userId).first<{id: string; sourceAddress: string; sponsored: number}>();
	if (!alias) return json({error: 'Alias not found.'}, 404);
	const orderError = validateOrderableAddress(alias.sourceAddress);
	if (orderError) return orderError;
	if (alias.sponsored === 1) return json({error: 'Sponsored aliases do not need payment.'}, 400);
	const recurring = await env.DB.prepare(`SELECT provider, status, cancelAtPeriodEnd FROM alias_subscription WHERE redirectionId = ?`).bind(id).first<{provider: string; status: string; cancelAtPeriodEnd: number}>();
	if (recurring && recurring.cancelAtPeriodEnd !== 1 && !['canceled', 'incomplete_expired'].includes(recurring.status)) return json({error: 'Cancel the recurring subscription before buying one-time periods.'}, 409);
	await env.DB.prepare(`INSERT OR IGNORE INTO gatepay_customer (userId) VALUES (?)`).bind(userId).run();
	const customer = await env.DB.prepare(`SELECT id FROM gatepay_customer WHERE userId = ?`).bind(userId).first<{id: number}>();
	if (!customer) return json({error: 'Could not create a Gate Pay customer reference.'}, 503);
	const now = Math.floor(Date.now() / 1000);
	const orderId = crypto.randomUUID().replaceAll('-', '');
	await env.DB.batch([
		env.DB.prepare(`INSERT INTO redirection_payment (id, userId, days, months, periodDays, amountCents, provider, status, createdAt) VALUES (?, ?, 0, ?, 30, ?, 'gatepay', 'pending', ?)`).bind(orderId, userId, months, oneTimePriceCents(months), now),
		env.DB.prepare(`INSERT INTO redirection_payment_item (paymentId, redirectionId) VALUES (?, ?)`).bind(orderId, id),
	]);
	const origin = new URL(request.url).origin;
	const config = gatePayConfig(env);
	let checkout: {prepayId?: unknown; location?: unknown; currency?: unknown; payCurrency?: unknown; orderAmount?: unknown};
	try {
		checkout = await gatePayRequest('/v1/pay/checkout/order', 'POST', config, gatePayCheckoutBody(orderId, months, customer.id, alias.sourceAddress, config.chain, config.fullCurrType, `${origin}/account?billing=success`));
	} catch {
		return json({error: 'Gate Pay could not prepare a checkout. Check the merchant configuration and try again.'}, 502);
	}
	if (typeof checkout.prepayId !== 'string' || checkout.currency !== 'USDT' || checkout.payCurrency !== 'USDT' || !gatePayAmountMatches(checkout.orderAmount, oneTimePriceCents(months))) return json({error: 'Gate Pay returned an unexpected order.'}, 502);
	let checkoutUrl: string;
	try { checkoutUrl = gatePayCashierUrl(checkout.location, checkout.prepayId); }
	catch { return json({error: 'Gate Pay returned an unexpected checkout URL.'}, 502); }
	const saved = await env.DB.prepare(`UPDATE redirection_payment SET gatepayPrepayId = ? WHERE id = ? AND userId = ? AND provider = 'gatepay' AND status = 'pending' AND gatepayPrepayId IS NULL`).bind(checkout.prepayId, orderId, userId).run();
	if (saved.meta.changes !== 1) return json({error: 'Could not save the Gate Pay order. Try again.'}, 503);
	return json({checkoutUrl, orderId}, 201);
}

async function createCorepayOneTime(request: Request, userId: string, id: string, env: AuthEnv): Promise<Response> {
	if (!paymentSettings(env).corepay) return json({error:'CorePay payments are unavailable.'},503);
	let body:{months?:unknown};
	try {body=await request.json();} catch {return json({error:'Choose a duration.'},400);}
	if (!Number.isInteger(body.months) || Number(body.months)<1 || Number(body.months)>24) return json({error:'Choose between 1 and 24 periods of 30 days.'},400);
	const alias=await env.DB.prepare('SELECT sourceAddress,sponsored FROM email_redirection WHERE id=? AND userId=?').bind(id,userId).first<{sourceAddress:string;sponsored:number}>();
	if (!alias || alias.sponsored===1 || isReservedSourceAddress(alias.sourceAddress)) return json({error:'Alias cannot be purchased.'},400);
	const recurring=await env.DB.prepare('SELECT status,cancelAtPeriodEnd FROM alias_subscription WHERE redirectionId=?').bind(id).first<{status:string;cancelAtPeriodEnd:number}>();
	if (recurring && recurring.cancelAtPeriodEnd!==1 && !['canceled','incomplete_expired'].includes(recurring.status)) return json({error:'Cancel recurring payment before buying one-time periods.'},409);
	const orderId=crypto.randomUUID();
	const months=Number(body.months);
	const origin=new URL(request.url).origin;
	const link=corepayCheckoutUrl(env.COREPAY_BASE_URL||COREPAY_BASE_URL,env.COREPAY_MERCHANT_CORE_ID!,orderId,alias.sourceAddress,`${origin}/api/payments/corepay/webhook`,months,false);
	let checkoutUrl:URL;
	try {
		const response=await fetch(link,{redirect:'manual'});
		if(response.status!==302) return json({error:'CorePay could not prepare a payment link.'},502);
		checkoutUrl=new URL(response.headers.get('Location')||'');
		if(checkoutUrl.protocol!=='https:'||checkoutUrl.hostname!=='app.ping.exchange'||checkoutUrl.searchParams.get('address')!==env.COREPAY_MERCHANT_CORE_ID||checkoutUrl.searchParams.get('currency')?.toUpperCase()!=='USD'||checkoutUrl.searchParams.get('amount')!==String(oneTimePriceCents(Number(body.months))/100)||checkoutUrl.searchParams.get('digitize')!=='1'||checkoutUrl.searchParams.has('rc')) return json({error:'CorePay returned an unexpected payment link.'},502);
	} catch {return json({error:'CorePay is temporarily unavailable.'},502);}
	const paymentId=checkoutUrl.searchParams.get('payment-id');
	if(!paymentId||!/^[a-f0-9]{32}$/.test(paymentId)) return json({error:'CorePay did not return a valid payment reference.'},502);
	await env.DB.prepare('INSERT INTO corepay_one_time_order (id,userId,redirectionId,months,periodDays,amountCents,paymentId,createdAt) VALUES (?,?,?,?,30,?,?,?)').bind(orderId,userId,id,months,oneTimePriceCents(months),paymentId,Math.floor(Date.now()/1000)).run();
	return json({checkoutUrl:checkoutUrl.href},201);
}

async function applyCorepayOneTime(payload:{paymentId?:unknown;transactionId?:unknown;amount?:unknown;currency?:unknown},data:Record<string,unknown>|null,env:AuthEnv):Promise<Response> {
	if(typeof data?.intentId!=='string') return json({received:false,error:'Missing order reference.'},400);
	const order=await env.DB.prepare('SELECT id,userId,redirectionId,months,periodDays,amountCents,status FROM corepay_one_time_order WHERE id=? AND paymentId=?').bind(data.intentId,payload.paymentId).first<{id:string;userId:string;redirectionId:string;months:number;periodDays:number|null;amountCents:number|null;status:string}>();
	if(!order) return json({received:false,error:'Order not found.'},404);
	if(order.status==='completed') return json({received:true,duplicate:true});
	if(!paidAmountMatches(payload.amount,payload.currency,order.amountCents??order.months*PRICE_PER_PERIOD_CENTS)) return json({received:false,error:'Payment amount does not match.'},400);
	const now=Math.floor(Date.now()/1000);
	for(let attempt=0;attempt<4;attempt++) {
		const alias=await env.DB.prepare('SELECT expiresAt FROM email_redirection WHERE id=? AND userId=? AND sponsored=0').bind(order.redirectionId,order.userId).first<{expiresAt:number}>();
		if(!alias) return json({received:false,error:'Alias not found.'},404);
		const nextExpiry=addPaidPeriods(Math.max(now,alias.expiresAt),order.months,order.periodDays);
		const result=await env.DB.batch([
			env.DB.prepare("UPDATE email_redirection SET expiresAt=?,pendingPayment=0,updatedAt=? WHERE id=? AND userId=? AND expiresAt=? AND sponsored=0 AND EXISTS (SELECT 1 FROM corepay_one_time_order WHERE id=? AND status='pending')").bind(nextExpiry,now,order.redirectionId,order.userId,alias.expiresAt,order.id),
			env.DB.prepare("UPDATE corepay_one_time_order SET status='completed',completedAt=? WHERE id=? AND status='pending' AND changes()=1").bind(now,order.id),
		]);
		if(result[0].meta.changes===1) return json({received:true});
		const latest=await env.DB.prepare('SELECT status FROM corepay_one_time_order WHERE id=?').bind(order.id).first<{status:string}>();
		if(latest?.status==='completed') return json({received:true,duplicate:true});
	}
	return json({received:false,error:'Could not apply payment. Retry delivery.'},503);
}

async function handleCorepayWebhook(request: Request, env: AuthEnv): Promise<Response> {
	const rawBody = await request.text();
	if (!await verifyCorepaySignature(request.headers.get('X-Signature'), rawBody, env.COREPAY_BASE_URL || COREPAY_BASE_URL)) return json({received: false, error: 'Invalid CorePay signature.'}, 401);
	let payload: {paymentId?: unknown; transactionId?: unknown; amount?: unknown; currency?: unknown; status?: unknown; addressTo?: unknown; rc?: unknown; customData?: unknown};
	try { payload = JSON.parse(rawBody); } catch { return json({received: false, error: 'Invalid JSON.'}, 400); }
	if (payload.status !== 'completed') return json({received: true, ignored: true});
	if (typeof payload.paymentId !== 'string' || !/^[a-f0-9]{32}$/.test(payload.paymentId) || typeof payload.transactionId !== 'string' || !/^[A-Za-z0-9._:-]{8,128}$/.test(payload.transactionId)) return json({received: false, error: 'Missing payment reference.'}, 400);
	if (typeof payload.addressTo !== 'string' || payload.addressTo.toUpperCase() !== env.COREPAY_MERCHANT_CORE_ID?.toUpperCase()) return json({received: false, error: 'Payment recipient does not match.'}, 400);
	const data = payload.customData && typeof payload.customData === 'object' && !Array.isArray(payload.customData) ? payload.customData as Record<string, unknown> : null;
	if (typeof data?.intentId === 'string') {
		const purchase = await env.DB.prepare('SELECT * FROM alias_purchase WHERE id = ? AND paymentId = ? AND provider IN (?, ?)').bind(data.intentId, payload.paymentId, 'corepay_once', 'corepay_recurring').first<AliasPurchaseRow>();
		if (purchase && (purchase.provider === 'corepay_once' || purchase.status !== 'fulfilled' || purchase.transactionId === payload.transactionId)) {
			if ((purchase.provider === 'corepay_recurring') !== (payload.rc === '30d') || !paidAmountMatches(payload.amount, payload.currency, purchase.amountCents)) return json({received: false, error: 'Payment amount or period does not match.'}, 400);
			if (purchase.status === 'fulfilled' || purchase.transactionId === payload.transactionId) return json({received: true, duplicate: true});
			if (purchase.status === 'address_taken') {
				if (purchase.provider === 'corepay_recurring') await env.DB.prepare('INSERT OR IGNORE INTO alias_purchase_receipt (transactionId, purchaseId, receivedAt) VALUES (?, ?, ?)').bind(payload.transactionId, purchase.id, Math.floor(Date.now() / 1000)).run();
				return json({received: true, addressTaken: true});
			}
			const status = await activateAliasPurchase(purchase, purchase.sourceAddress, payload.transactionId, env);
			if (status === 'address_taken_new') await notifyAliasPurchaseConflict(purchase, env);
			return status === 'retry' ? json({received: false, error: 'Could not apply payment. Retry delivery.'}, 503) : json({received: true, addressTaken: status.startsWith('address_taken')});
		}
	}
	if (payload.rc !== 'm' && payload.rc !== '30d') return applyCorepayOneTime(payload, data, env);
	if (!paidAmountMatches(payload.amount, payload.currency, PRICE_PER_PERIOD_CENTS)) return json({received: false, error: 'Payment amount or asset does not match.'}, 400);
	if (typeof data?.intentId !== 'string') return json({received: false, error: 'Missing subscription reference.'}, 400);
	const subscription = await env.DB.prepare(`SELECT * FROM alias_subscription WHERE corepayIntentId = ? AND corepayPaymentId = ? AND provider = 'corepay'`).bind(data.intentId, payload.paymentId).first<AliasSubscriptionRow>();
	if (!subscription) return json({received: false, error: 'Subscription not found.'}, 404);
	if (payload.rc !== (subscription.periodDays === 30 ? '30d' : 'm')) return json({received: false, error: 'Recurring period does not match.'}, 400);
	const now = Math.floor(Date.now() / 1000);
	for (let attempt = 0; attempt < 4; attempt++) {
		const receipt = await env.DB.prepare(`SELECT appliedAt FROM corepay_receipt WHERE transactionId = ? AND redirectionId = ?`).bind(payload.transactionId, subscription.redirectionId).first<{appliedAt: number | null}>();
		if (receipt?.appliedAt) return json({received: true, duplicate: true});
		const alias = await env.DB.prepare(`SELECT expiresAt FROM email_redirection WHERE id = ? AND userId = ? AND sponsored = 0`).bind(subscription.redirectionId, subscription.userId).first<{expiresAt: number}>();
		if (!alias) return json({received: false, error: 'Alias not found.'}, 404);
		const nextExpiry = addPaidPeriods(Math.max(now, alias.expiresAt), 1, subscription.periodDays);
		const result = await env.DB.batch([
			env.DB.prepare(`INSERT OR IGNORE INTO corepay_receipt (transactionId, redirectionId, paymentId, receivedAt) VALUES (?, ?, ?, ?)`).bind(payload.transactionId, subscription.redirectionId, payload.paymentId, now),
			env.DB.prepare(`UPDATE email_redirection SET expiresAt = ?, pendingPayment = 0, updatedAt = ? WHERE id = ? AND userId = ? AND expiresAt = ? AND sponsored = 0 AND EXISTS (SELECT 1 FROM corepay_receipt WHERE transactionId = ? AND redirectionId = email_redirection.id AND appliedAt IS NULL)`).bind(nextExpiry, now, subscription.redirectionId, subscription.userId, alias.expiresAt, payload.transactionId),
			env.DB.prepare(`UPDATE corepay_receipt SET appliedAt = ? WHERE transactionId = ? AND redirectionId = ? AND appliedAt IS NULL AND changes() = 1`).bind(now, payload.transactionId, subscription.redirectionId),
			env.DB.prepare(`UPDATE alias_subscription SET status = 'active', currentPeriodEnd = ?, graceUntil = 0, updatedAt = ? WHERE redirectionId = ? AND provider = 'corepay' AND EXISTS (SELECT 1 FROM corepay_receipt WHERE transactionId = ? AND appliedAt IS NOT NULL)`).bind(nextExpiry, now, subscription.redirectionId, payload.transactionId),
		]);
		if (result[1].meta.changes === 1) return json({received: true});
	}
	return json({received: false, error: 'Could not apply payment. Retry delivery.'}, 503);
}

async function handleCoreportWebhook(request: Request, env: AuthEnv): Promise<Response> {
	const rawBody = await request.text();
	if (!await verifyCoreportSignature(request.headers.get('X-JWS-Signature'), rawBody, env.COREPORT_BASE_URL || COREPORT_BASE_URL)) return json({received: false, error: 'Invalid signature.'}, 401);
	let payload: {event?: unknown; status?: unknown; transactionId?: unknown; amount?: unknown; netAmount?: unknown; currency?: unknown; paidCurrency?: unknown; amountStatus?: unknown; paidOut?: unknown; receiverCoreId?: unknown; receiverAddress?: unknown; customData?: unknown};
	try { payload = JSON.parse(rawBody); } catch { return json({received: false, error: 'Invalid JSON.'}, 400); }
	if (payload.event !== 'payment.completed' && payload.status !== 'completed') return json({received: true, ignored: true});
	const customData = payload.customData && typeof payload.customData === 'object' ? payload.customData as Record<string, unknown> : null;
	const paymentId = customData?.paymentOrderId;
	if (typeof paymentId !== 'string' || typeof payload.transactionId !== 'string') return json({received: false, error: 'Missing payment reference.'}, 400);
	const purchase = await env.DB.prepare('SELECT * FROM alias_purchase WHERE id = ? AND provider = ?').bind(paymentId, 'coreport').first<AliasPurchaseRow>();
	if (purchase) {
		if (!coreportSettlementMatches(payload, purchase.amountCents)) return json({received: false, error: 'Payment amount or settlement asset does not match.'}, 400);
		if (typeof payload.receiverCoreId !== 'string' || payload.receiverCoreId.toUpperCase() !== env.COREPORT_MERCHANT_CORE_ID?.toUpperCase()) return json({received: false, error: 'Payment recipient does not match.'}, 400);
		if (payload.receiverAddress !== undefined && (typeof payload.receiverAddress !== 'string' || payload.receiverAddress.toUpperCase() !== env.COREPORT_MERCHANT_CORE_ID?.toUpperCase())) return json({received: false, error: 'Payment receiver does not match.'}, 400);
		if (purchase.status !== 'pending') return json({received: true, duplicate: true, addressTaken: purchase.status === 'address_taken'});
		const status = await activateAliasPurchase(purchase, purchase.sourceAddress, payload.transactionId, env);
		if (status === 'address_taken_new') await notifyAliasPurchaseConflict(purchase, env);
		return status === 'retry' ? json({received: false, error: 'Could not apply payment. Retry delivery.'}, 503) : json({received: true, addressTaken: status.startsWith('address_taken')});
	}
	const order = await env.DB.prepare(`SELECT id, days, months, periodDays, amountCents, status FROM redirection_payment WHERE id = ? AND provider = 'coreport'`).bind(paymentId).first<{id: string; days: number; months: number; periodDays: number | null; amountCents: number; status: string}>();
	if (!order) return json({received: false, error: 'Payment order not found.'}, 404);
	if (order.status === 'completed') return json({received: true, duplicate: true});
	if (!coreportSettlementMatches(payload, order.amountCents)) return json({received: false, error: 'Payment amount or settlement asset does not match.'}, 400);
	if (order.months > 0 && (typeof payload.receiverCoreId !== 'string' || payload.receiverCoreId.toUpperCase() !== env.COREPORT_MERCHANT_CORE_ID?.toUpperCase())) return json({received: false, error: 'Payment recipient does not match.'}, 400);
	if (payload.receiverAddress !== undefined && (typeof payload.receiverAddress !== 'string' || payload.receiverAddress.toUpperCase() !== env.COREPORT_MERCHANT_CORE_ID?.toUpperCase())) return json({received: false, error: 'Payment receiver does not match.'}, 400);
	const now = Math.floor(Date.now() / 1000);
	if (order.months === 0) {
		const items = await env.DB.prepare(`SELECT redirectionId FROM redirection_payment_item WHERE paymentId = ? AND appliedAt IS NULL`).bind(paymentId).all<{redirectionId: string}>();
		await env.DB.batch([
			...items.results.map((item) => env.DB.prepare(`UPDATE email_redirection SET expiresAt = MAX(expiresAt, ?) + ?, updatedAt = ? WHERE id = ? AND EXISTS (SELECT 1 FROM redirection_payment_item i JOIN redirection_payment p ON p.id = i.paymentId WHERE i.paymentId = ? AND i.redirectionId = email_redirection.id AND i.appliedAt IS NULL AND p.status = 'pending')`).bind(now, order.days * DAY_SECONDS, now, item.redirectionId, paymentId)),
			...items.results.map((item) => env.DB.prepare(`UPDATE redirection_payment_item SET appliedAt = ? WHERE paymentId = ? AND redirectionId = ? AND appliedAt IS NULL AND EXISTS (SELECT 1 FROM redirection_payment p WHERE p.id = ? AND p.status = 'pending')`).bind(now, paymentId, item.redirectionId, paymentId)),
			env.DB.prepare(`UPDATE redirection_payment SET status = 'completed', coreportTransactionId = ?, completedAt = ? WHERE id = ? AND status = 'pending'`).bind(payload.transactionId, now, paymentId),
		]);
		return json({received: true});
	}
	for (let attempt = 0; attempt < 4; attempt++) {
		const item = await env.DB.prepare(`SELECT i.redirectionId, r.expiresAt FROM redirection_payment_item i JOIN email_redirection r ON r.id = i.redirectionId WHERE i.paymentId = ? AND i.appliedAt IS NULL`).bind(paymentId).first<{redirectionId: string; expiresAt: number}>();
		if (!item) return json({received: true, duplicate: true});
		const nextExpiry = order.months > 0 ? addPaidPeriods(Math.max(now, item.expiresAt), order.months, order.periodDays) : Math.max(now, item.expiresAt) + order.days * DAY_SECONDS;
		const result = await env.DB.batch([
			env.DB.prepare(`UPDATE email_redirection SET expiresAt = ?, pendingPayment = 0, updatedAt = ? WHERE id = ? AND expiresAt = ? AND sponsored = 0 AND EXISTS (SELECT 1 FROM redirection_payment_item i JOIN redirection_payment p ON p.id = i.paymentId WHERE i.paymentId = ? AND i.redirectionId = email_redirection.id AND i.appliedAt IS NULL AND p.status = 'pending')`).bind(nextExpiry, now, item.redirectionId, item.expiresAt, paymentId),
			env.DB.prepare(`UPDATE redirection_payment_item SET appliedAt = ? WHERE paymentId = ? AND redirectionId = ? AND appliedAt IS NULL AND changes() = 1`).bind(now, paymentId, item.redirectionId),
			env.DB.prepare(`UPDATE redirection_payment SET status = 'completed', coreportTransactionId = ?, completedAt = ? WHERE id = ? AND status = 'pending' AND EXISTS (SELECT 1 FROM redirection_payment_item WHERE paymentId = ? AND appliedAt IS NOT NULL)`).bind(payload.transactionId, now, paymentId, paymentId),
		]);
		if (result[0].meta.changes === 1) return json({received: true});
	}
	return json({received: false, error: 'Could not apply payment. Retry delivery.'}, 503);
}

function gatePayReply(success: boolean, message = ''): Response {
	return json({returnCode: success ? 'SUCCESS' : 'FAIL', returnMessage: message}, success ? 200 : 503);
}

async function handleGatePayWebhook(request: Request, env: AuthEnv): Promise<Response> {
	const rawBody = await request.text();
	if (rawBody.length > 64_000 || !await verifyGatePayCallback(request.headers, rawBody, env.GATEPAY_CLIENT_ID || '', env.GATEPAY_API_SECRET || '')) return gatePayReply(false, 'Invalid signature.');
	let payload: {bizType?: unknown; bizId?: unknown; bizStatus?: unknown; client_id?: unknown; data?: unknown};
	try {
		const parsed: unknown = JSON.parse(rawBody);
		const notification = Array.isArray(parsed) && parsed.length === 1 ? parsed[0] : parsed;
		if (!notification || typeof notification !== 'object' || Array.isArray(notification)) return gatePayReply(false, 'Invalid notification.');
		payload = notification as typeof payload;
	} catch { return gatePayReply(false, 'Invalid JSON.'); }
	if (payload.client_id !== env.GATEPAY_CLIENT_ID) return gatePayReply(false, 'Merchant does not match.');
	const paid = (payload.bizType === 'PAY' || payload.bizType === 'PAY_ADDRESS') && payload.bizStatus === 'PAY_SUCCESS'
		|| payload.bizType === 'TRANSFER_ADDRESS' && payload.bizStatus === 'TRANSFERRED_ADDRESS_IN_TERM';
	if (!paid) return gatePayReply(true);
	let data: {merchantTradeNo?: unknown; orderAmount?: unknown; currency?: unknown; transactionId?: unknown};
	try { data = typeof payload.data === 'string' ? JSON.parse(payload.data) : payload.data as typeof data; } catch { return gatePayReply(false, 'Invalid order data.'); }
	if (!data || typeof data.merchantTradeNo !== 'string' || typeof payload.bizId !== 'string') return gatePayReply(false, 'Missing order reference.');
	const order = await env.DB.prepare(`SELECT id, months, periodDays, amountCents, status, gatepayPrepayId FROM redirection_payment WHERE id = ? AND provider = 'gatepay'`).bind(data.merchantTradeNo).first<{id: string; months: number; periodDays: number | null; amountCents: number; status: string; gatepayPrepayId: string | null}>();
	if (!order || order.gatepayPrepayId !== payload.bizId) return gatePayReply(false, 'Order does not match.');
	if (order.status === 'completed') return gatePayReply(true);
	if (order.months < 1 || data.currency !== 'USDT' || !gatePayAmountMatches(data.orderAmount, order.amountCents)) return gatePayReply(false, 'Amount or asset does not match.');
	let details: {bizData?: {prepayId?: unknown; merchantTradeNo?: unknown; transactionId?: unknown; status?: unknown; currency?: unknown; orderAmount?: unknown}};
	try { details = await gatePayRequest('/v2/pay/order/query', 'GET', gatePayConfig(env), undefined, {prepayId: order.gatepayPrepayId}); }
	catch { return gatePayReply(false, 'Could not verify the order with Gate Pay.'); }
	const verified = details.bizData;
	if (!verified || !gatePayPaidOrderMatches(verified, order.gatepayPrepayId, order.id, order.amountCents)) return gatePayReply(false, 'Gate Pay order is not verified as paid.');
	const transactionId = typeof verified.transactionId === 'string' && verified.transactionId ? verified.transactionId
		: typeof data.transactionId === 'string' && data.transactionId ? data.transactionId : order.gatepayPrepayId;
	const now = Math.floor(Date.now() / 1000);
	for (let attempt = 0; attempt < 4; attempt++) {
		const item = await env.DB.prepare(`SELECT i.redirectionId, r.expiresAt FROM redirection_payment_item i JOIN email_redirection r ON r.id = i.redirectionId WHERE i.paymentId = ? AND i.appliedAt IS NULL`).bind(order.id).first<{redirectionId: string; expiresAt: number}>();
		if (!item) return gatePayReply(true);
		const nextExpiry = addPaidPeriods(Math.max(now, item.expiresAt), order.months, order.periodDays);
		const result = await env.DB.batch([
			env.DB.prepare(`UPDATE email_redirection SET expiresAt = ?, pendingPayment = 0, updatedAt = ? WHERE id = ? AND expiresAt = ? AND sponsored = 0 AND EXISTS (SELECT 1 FROM redirection_payment_item i JOIN redirection_payment p ON p.id = i.paymentId WHERE i.paymentId = ? AND i.redirectionId = email_redirection.id AND i.appliedAt IS NULL AND p.provider = 'gatepay' AND p.status = 'pending')`).bind(nextExpiry, now, item.redirectionId, item.expiresAt, order.id),
			env.DB.prepare(`UPDATE redirection_payment_item SET appliedAt = ? WHERE paymentId = ? AND redirectionId = ? AND appliedAt IS NULL AND changes() = 1`).bind(now, order.id, item.redirectionId),
			env.DB.prepare(`UPDATE redirection_payment SET status = 'completed', gatepayTransactionId = ?, completedAt = ? WHERE id = ? AND provider = 'gatepay' AND status = 'pending' AND EXISTS (SELECT 1 FROM redirection_payment_item WHERE paymentId = ? AND appliedAt IS NOT NULL)`).bind(transactionId, now, order.id, order.id),
		]);
		if (result[0].meta.changes === 1) return gatePayReply(true);
	}
	return gatePayReply(false, 'Could not apply payment. Retry delivery.');
}

async function trackedSubscription(subscription: Stripe.Subscription, env: AuthEnv, stripe: Stripe): Promise<AliasSubscriptionRow | null> {
	const id = subscription.metadata.redirectionId;
	const userId = subscription.metadata.userId;
	if (!id || !userId || subscription.items.data.length !== 1 || subscription.items.data[0]?.price.id !== env.STRIPE_PRICE_ID) return null;
	const row = await env.DB.prepare(`SELECT * FROM alias_subscription WHERE redirectionId = ? AND userId = ?`).bind(id, userId).first<AliasSubscriptionRow>();
	if (!row || row.stripeSubscriptionId && row.stripeSubscriptionId !== subscription.id) return null;
	if (!row.stripeSubscriptionId) {
		if (!row.checkoutSessionId) return null;
		const session = await stripe.checkout.sessions.retrieve(row.checkoutSessionId);
		const sessionSubscription = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
		if (sessionSubscription !== subscription.id) return null;
	}
	return row;
}

async function updateSubscriptionStatus(subscription: Stripe.Subscription, env: AuthEnv, stripe: Stripe, paymentFailed = false): Promise<void> {
	const row = await trackedSubscription(subscription, env, stripe);
	if (!row) return;
	const now = Math.floor(Date.now() / 1000);
	const customerId = typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id;
	const failed = ['past_due', 'unpaid'].includes(subscription.status) || paymentFailed && subscription.status === 'canceled';
	const graceUntil = failed ? await env.DB.prepare(`SELECT CASE WHEN expiresAt > 0 THEN expiresAt + ? ELSE 0 END AS graceUntil FROM email_redirection WHERE id = ?`).bind(GRACE_SECONDS, row.redirectionId).first<{graceUntil: number}>() : null;
	const accessGrace = failed ? graceUntil?.graceUntil ?? 0 : subscription.status === 'canceled' && row.graceUntil > now ? row.graceUntil : 0;
	await env.DB.prepare(`UPDATE alias_subscription SET stripeSubscriptionId = ?, stripeCustomerId = ?, status = ?, currentPeriodEnd = ?, graceUntil = ?, cancelAtPeriodEnd = ?, updatedAt = ? WHERE redirectionId = ? AND (stripeSubscriptionId IS NULL OR stripeSubscriptionId = ?)`).bind(subscription.id, customerId, subscription.status, subscriptionPeriodEnd(subscription), accessGrace, subscription.cancel_at_period_end ? 1 : 0, now, row.redirectionId, subscription.id).run();
}

async function applyPaidInvoice(invoice: Stripe.Invoice, env: AuthEnv, stripe: Stripe): Promise<void> {
	if (invoice.status !== 'paid') return;
	const id = invoiceSubscriptionId(invoice);
	if (!id) return;
	const subscription = await stripe.subscriptions.retrieve(id);
	if (subscription.status !== 'active') return;
	const row = await trackedSubscription(subscription, env, stripe);
	if (!row) return;
	const paidUntil = paidInvoicePeriodEnd(invoice, env.STRIPE_PRICE_ID);
	if (!paidUntil) return;
	const now = Math.floor(Date.now() / 1000);
	const customerId = typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id;
	await env.DB.batch([
		env.DB.prepare(`UPDATE email_redirection SET expiresAt = MAX(expiresAt, ?), updatedAt = ? WHERE id = ? AND userId = ? AND sponsored = 0`).bind(paidUntil, now, row.redirectionId, row.userId),
		env.DB.prepare(`UPDATE alias_subscription SET stripeSubscriptionId = ?, stripeCustomerId = ?, status = 'active', currentPeriodEnd = MAX(currentPeriodEnd, ?), graceUntil = 0, cancelAtPeriodEnd = ?, updatedAt = ? WHERE redirectionId = ? AND (stripeSubscriptionId IS NULL OR stripeSubscriptionId = ?)`).bind(subscription.id, customerId, subscriptionPeriodEnd(subscription), subscription.cancel_at_period_end ? 1 : 0, now, row.redirectionId, subscription.id),
	]);
}

async function handleStripeWebhook(request: Request, env: AuthEnv): Promise<Response> {
	const stripe = stripeClient(env.STRIPE_SECRET_KEY);
	let event: Stripe.Event;
	try {
		event = await verifiedStripeEvent(stripe, await request.text(), request.headers.get('Stripe-Signature'), env.STRIPE_WEBHOOK_SECRET);
	} catch {
		return json({received: false, error: 'Invalid Stripe signature.'}, 400);
	}
	if (event.type === 'checkout.session.completed') {
		const session = event.data.object as Stripe.Checkout.Session;
		if (session.mode === 'subscription' && session.subscription && session.metadata?.redirectionId && session.metadata.userId) {
			const id = typeof session.subscription === 'string' ? session.subscription : session.subscription.id;
			const row = await env.DB.prepare(`SELECT * FROM alias_subscription WHERE redirectionId = ? AND userId = ? AND checkoutSessionId = ?`).bind(session.metadata.redirectionId, session.metadata.userId, session.id).first<AliasSubscriptionRow>();
			if (row) await updateSubscriptionStatus(await stripe.subscriptions.retrieve(id), env, stripe);
		}
	} else if (event.type === 'invoice.paid') {
		await applyPaidInvoice(event.data.object as Stripe.Invoice, env, stripe);
	} else if (event.type === 'invoice.payment_failed') {
		const id = invoiceSubscriptionId(event.data.object as Stripe.Invoice);
		if (id) await updateSubscriptionStatus(await stripe.subscriptions.retrieve(id), env, stripe, true);
	} else if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
		const id = (event.data.object as Stripe.Subscription).id;
		await updateSubscriptionStatus(await stripe.subscriptions.retrieve(id), env, stripe);
	}
	return json({received: true});
}

function validEmail(value: string): boolean {
	const local = value.slice(0, value.lastIndexOf('@'));
	return value.length <= 254 && local.length <= 64 && !local.startsWith('.') && !local.endsWith('.') && !local.includes('..') && EMAIL_PATTERN.test(value);
}

async function getNotificationEmail(userId: string, env: AuthEnv, promptOnly = false): Promise<Response> {
	const row = await env.DB.prepare('SELECT email, dismissed FROM account_notification WHERE userId = ? AND (dismissed = 1 OR updatedAt > unixepoch() - ?)')
		.bind(userId, NOTIFICATION_DRAFT_SECONDS).first<{email: string | null; dismissed: number}>();
	if (row?.dismissed === 1) return json({email: row.email, prompted: true});
	return json({email: null, prompted: false, suggestedEmail: promptOnly ? row?.email : undefined});
}

async function setNotificationEmail(request: Request, userId: string, env: AuthEnv): Promise<Response> {
	const body = await request.json<{email?:unknown;skip?:unknown}>();
	if (body.skip === true) {
		await env.DB.prepare('INSERT INTO account_notification (userId, email, dismissed, updatedAt) VALUES (?, NULL, 1, ?) ON CONFLICT(userId) DO UPDATE SET email = NULL, dismissed = 1, updatedAt = excluded.updatedAt').bind(userId, Math.floor(Date.now()/1000)).run();
		return json({email:null,prompted:true});
	}
	const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
	if (!validEmail(email)) return json({error:'Enter a valid notification email address of up to 254 characters.'},400);
	await env.DB.prepare('INSERT INTO account_notification (userId, email, dismissed, updatedAt) VALUES (?, ?, 1, ?) ON CONFLICT(userId) DO UPDATE SET email = excluded.email, dismissed = 1, updatedAt = excluded.updatedAt').bind(userId,email,Math.floor(Date.now()/1000)).run();
	return json({email,prompted:true});
}

async function deleteNotificationEmail(userId:string,env:AuthEnv):Promise<Response> {
	await env.DB.prepare('INSERT INTO account_notification (userId, email, dismissed, updatedAt) VALUES (?, NULL, 1, ?) ON CONFLICT(userId) DO UPDATE SET email = NULL, dismissed = 1, updatedAt = excluded.updatedAt').bind(userId,Math.floor(Date.now()/1000)).run();
	return new Response(null,{status:204});
}

async function listWhitelists(userId: string, env: AuthEnv): Promise<Response> {
	const result = await env.DB.prepare('SELECT id, name FROM sender_whitelist WHERE userId = ? ORDER BY name, id').bind(userId).all();
	return json({lists: result.results});
}

async function createWhitelist(request: Request, userId: string, env: AuthEnv): Promise<Response> {
	const body = await request.json<{name?: unknown}>();
	const name = typeof body.name === 'string' ? body.name.trim() : '';
	if (!WHITELIST_NAME_PATTERN.test(name)) return json({error: 'Use 1–16 lowercase letters, underscores, or hyphens for the whitelist name.'}, 400);
	const list = {id: crypto.randomUUID(), name};
	try {
		await env.DB.prepare('INSERT INTO sender_whitelist (id, userId, name, createdAt) VALUES (?, ?, ?, ?)').bind(list.id, userId, name, Math.floor(Date.now() / 1000)).run();
		return json({list}, 201);
	} catch (error) {
		if (error instanceof Error && error.message.includes('WHITELIST_LIST_LIMIT')) return json({error: 'You can create up to 10 whitelists.'}, 409);
		if (error instanceof Error && error.message.includes('UNIQUE')) return json({error: 'You already have a whitelist with this name.'}, 409);
		throw error;
	}
}

async function updateWhitelist(request: Request, userId: string, listId: string, env: AuthEnv): Promise<Response> {
	const body = await request.json<{name?: unknown}>();
	const name = typeof body.name === 'string' ? body.name.trim() : '';
	if (!WHITELIST_NAME_PATTERN.test(name)) return json({error: 'Use 1–16 lowercase letters, underscores, or hyphens for the whitelist name.'}, 400);
	try {
		const result = await env.DB.prepare('UPDATE sender_whitelist SET name = ? WHERE id = ? AND userId = ?').bind(name, listId, userId).run();
		return result.meta.changes === 1 ? json({list: {id: listId, name}}) : json({error: 'Whitelist not found.'}, 404);
	} catch (error) {
		if (error instanceof Error && error.message.includes('UNIQUE')) return json({error: 'You already have a whitelist with this name.'}, 409);
		throw error;
	}
}

async function deleteWhitelist(userId: string, listId: string, env: AuthEnv): Promise<Response> {
	const used = await env.DB.prepare("SELECT id FROM email_redirection WHERE userId = ? AND whitelistMode = 'custom' AND whitelistId = ? LIMIT 1").bind(userId, listId).first();
	if (used) return json({error: 'Choose another whitelist for the aliases using this list before deleting it.'}, 409);
	try {
		const result = await env.DB.prepare('DELETE FROM sender_whitelist WHERE id = ? AND userId = ?').bind(listId, userId).run();
		return result.meta.changes === 1 ? new Response(null, {status: 204}) : json({error: 'Whitelist not found.'}, 404);
	} catch (error) {
		if (error instanceof Error && error.message.includes('FOREIGN KEY')) return json({error: 'Choose another whitelist for the aliases using this list before deleting it.'}, 409);
		throw error;
	}
}

async function listWhitelistEntries(userId: string, listId: string, env: AuthEnv): Promise<Response> {
	const list = await env.DB.prepare('SELECT id FROM sender_whitelist WHERE id = ? AND userId = ?').bind(listId, userId).first();
	if (!list) return json({error: 'Whitelist not found.'}, 404);
	const result = await env.DB.prepare('SELECT id, kind, value FROM sender_whitelist_entry WHERE listId = ? AND userId = ? ORDER BY createdAt, id').bind(listId, userId).all();
	return json({entries: result.results});
}

async function addWhitelistEntry(request: Request, userId: string, listId: string, env: AuthEnv): Promise<Response> {
	const body = await request.json<{kind?: unknown; value?: unknown}>();
	if (typeof body.kind !== 'string' || !['email', 'regex'].includes(body.kind) || typeof body.value !== 'string') return json({error: 'Choose an email address or regex pattern.'}, 400);
	if (!(await env.DB.prepare('SELECT id FROM sender_whitelist WHERE id = ? AND userId = ?').bind(listId, userId).first())) return json({error: 'Whitelist not found.'}, 404);
	let value = body.value.trim();
	if (!value || value.length > 512) return json({error: 'Whitelist entries must be between 1 and 512 characters.'}, 400);
	if (body.kind === 'email') {
		value = value.toLowerCase();
		if (!validEmail(value)) return json({error: 'Enter a valid email address.'}, 400);
	} else {
		const validation = validateWhitelistRegex(value);
		if (validation.error) return json({error: validation.error}, 400);
		value = validation.value;
	}
	const entry = {id: crypto.randomUUID(), kind: body.kind, value};
	try {
		await env.DB.prepare('INSERT INTO sender_whitelist_entry (id, listId, userId, kind, value, createdAt) VALUES (?, ?, ?, ?, ?, ?)').bind(entry.id, listId, userId, entry.kind, value, Math.floor(Date.now() / 1000)).run();
		return json({entry}, 201);
	} catch (error) {
		if (error instanceof Error && error.message.includes('WHITELIST_REGEX_LIMIT')) return json({error: 'You can add up to 10 regex patterns to each whitelist.'}, 409);
		if (error instanceof Error && error.message.includes('WHITELIST_LIMIT')) return json({error: 'You can add up to 100 entries to each whitelist.'}, 409);
		if (error instanceof Error && error.message.includes('UNIQUE')) return json({error: 'This whitelist entry already exists.'}, 409);
		throw error;
	}
}

async function deleteWhitelistEntry(userId: string, listId: string, id: string, env: AuthEnv): Promise<Response> {
	const result = await env.DB.prepare('DELETE FROM sender_whitelist_entry WHERE id = ? AND listId = ? AND userId = ?').bind(id, listId, userId).run();
	return result.meta.changes === 1 ? new Response(null, {status: 204}) : json({error: 'Whitelist entry not found.'}, 404);
}

async function handleApi(request: Request, env: AuthEnv): Promise<Response> {
	const url = new URL(request.url);
	if (url.pathname === '/api/payment-methods' && request.method === 'GET') return json({methods: paymentSettings(env), pricePerPeriodCents: PRICE_PER_PERIOD_CENTS, periodDays: 30});
	if (url.pathname === '/api/payments/corepay/webhook' && request.method === 'POST') return handleCorepayWebhook(request, env);
	if (url.pathname === '/api/payments/coreport/webhook' && request.method === 'POST') return handleCoreportWebhook(request, env);
	if (url.pathname === '/api/payments/gatepay/webhook' && request.method === 'POST') return handleGatePayWebhook(request, env);
	if (url.pathname === '/api/payments/stripe/webhook' && request.method === 'POST') return handleStripeWebhook(request, env);
	if (url.pathname === '/api/corepass/status' && request.method === 'GET') {
		const session = await createAuth(request, env).api.getSession({headers: request.headers});
		if (!session) return json({error: 'Authentication required.'}, 401);
		const passkey = await env.DB.prepare(`SELECT 1 FROM passkey WHERE userId = ? LIMIT 1`).bind(session.user.id).first();
		const profile = await env.DB.prepare(`SELECT coreId FROM corepass_profile WHERE userId = ?`).bind(session.user.id).first<{coreId: string}>();
		const userState = await env.DB.prepare(`SELECT isAnonymous FROM user WHERE id = ?`).bind(session.user.id).first<{isAnonymous: number}>();
		return json({hasPasskey: Boolean(passkey), coreId: profile?.coreId ?? null, registered: userState?.isAnonymous === 0});
	}
	const user = await getUser(request, env);
	if (!user) return json({error: 'Authentication required.'}, 401);
	if (url.pathname === '/api/referral' && request.method === 'POST') return saveAccountReferral(request, user.id, env);
	if (url.pathname === '/api/destination-verification' && request.method === 'POST') return checkOrRequestDestination(request, user.id, env);
	if (url.pathname === '/api/notification-email' && request.method === 'GET') return getNotificationEmail(user.id, env, url.searchParams.get('prompt') === '1');
	if (url.pathname === '/api/notification-email' && request.method === 'PUT') return setNotificationEmail(request,user.id,env);
	if (url.pathname === '/api/notification-email' && request.method === 'DELETE') return deleteNotificationEmail(user.id,env);
	if (url.pathname === '/api/whitelists' && request.method === 'GET') return listWhitelists(user.id, env);
	if (url.pathname === '/api/whitelists' && request.method === 'POST') return createWhitelist(request, user.id, env);
	const whitelistMatch = url.pathname.match(/^\/api\/whitelists\/([^/]+)$/);
	if (whitelistMatch && request.method === 'PUT') return updateWhitelist(request, user.id, whitelistMatch[1], env);
	if (whitelistMatch && request.method === 'DELETE') return deleteWhitelist(user.id, whitelistMatch[1], env);
	const entryListMatch = url.pathname.match(/^\/api\/whitelists\/([^/]+)\/entries$/);
	if (entryListMatch && request.method === 'GET') return listWhitelistEntries(user.id, entryListMatch[1], env);
	if (entryListMatch && request.method === 'POST') return addWhitelistEntry(request, user.id, entryListMatch[1], env);
	const entryMatch = url.pathname.match(/^\/api\/whitelists\/([^/]+)\/entries\/([^/]+)$/);
	if (entryMatch && request.method === 'DELETE') return deleteWhitelistEntry(user.id, entryMatch[1], entryMatch[2], env);
	await env.DB.prepare(`UPDATE email_redirection SET userId = ?, updatedAt = unixepoch() WHERE userId = 'legacy-import' AND destinationAddress = ?`).bind(user.id, user.email).run();
	if (url.pathname === '/api/alias-purchases' && request.method === 'GET') return listAliasPurchases(user.id, env);
	if (url.pathname === '/api/alias-purchases' && request.method === 'POST') return createAliasPurchase(request, user.id, env);
	const claimPurchase = url.pathname.match(/^\/api\/alias-purchases\/([^/]+)\/claim$/);
	if (claimPurchase && request.method === 'POST') return claimAliasPurchase(request, user.id, claimPurchase[1], env);
	if (url.pathname === '/api/redirections' && request.method === 'GET') return listRedirections(user.id, env);
	const subaddressList = url.pathname.match(/^\/api\/redirections\/([^/]+)\/subaddresses$/);
	if (subaddressList && request.method === 'GET') return listSubaddresses(user.id, subaddressList[1], env);
	if (subaddressList && request.method === 'POST') return saveSubaddress(request, user.id, subaddressList[1], null, env);
	const subaddress = url.pathname.match(/^\/api\/redirections\/([^/]+)\/subaddresses\/([^/]+)$/);
	if (subaddress && request.method === 'PUT') return saveSubaddress(request, user.id, subaddress[1], subaddress[2], env);
	if (subaddress && request.method === 'DELETE') return deleteSubaddress(user.id, subaddress[1], subaddress[2], env);
	const subscribe = url.pathname.match(/^\/api\/redirections\/([^/]+)\/subscribe$/);
	if (subscribe && request.method === 'POST') return createSubscriptionCheckout(request, user, subscribe[1], env);
	const corepayOneTime = url.pathname.match(/^\/api\/redirections\/([^/]+)\/extend-corepay$/);
	if (corepayOneTime && request.method === 'POST') return createCorepayOneTime(request,user.id,corepayOneTime[1],env);
	const corepaySubscribe = url.pathname.match(/^\/api\/redirections\/([^/]+)\/subscribe-corepay$/);
	if (corepaySubscribe && request.method === 'POST') return createCorepaySubscription(request, user.id, corepaySubscribe[1], env);
	const oneTimePayment = url.pathname.match(/^\/api\/redirections\/([^/]+)\/extend$/);
	if (oneTimePayment && request.method === 'POST') return createOneTimePayment(request, user.id, oneTimePayment[1], env);
	const gatePayPayment = url.pathname.match(/^\/api\/redirections\/([^/]+)\/extend-gatepay$/);
	if (gatePayPayment && request.method === 'POST') return createGatePayPayment(request, user.id, gatePayPayment[1], env);
	const billingPortal = url.pathname.match(/^\/api\/redirections\/([^/]+)\/billing-portal$/);
	if (billingPortal && request.method === 'POST') return openBillingPortal(request, user.id, billingPortal[1], env);
	const match = url.pathname.match(/^\/api\/redirections\/([^/]+)$/);
	if (match && request.method === 'PUT') return updateRedirection(request, user.id, match[1], env);
	if (match && request.method === 'DELETE') return deleteRedirection(user.id, match[1], env);
	return json({error: 'Not found.'}, 404);
}

function escapeHtml(value: string): string {
	return value.replace(/[&<>"']/g, (character) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[character]!));
}

async function sendLifecycleNotices(env: AuthEnv, scheduledAt: number): Promise<void> {
	const rows = await env.DB.prepare(`WITH due AS (
		SELECT r.id, r.sourceAddress, r.destinationAddress,
			CASE WHEN r.expiresAt > 0 THEN r.expiresAt ELSE r.createdAt END AS cutoff,
			r.lifecycleNoticeDay AS lastDay, r.lifecycleNoticeFor AS lastCutoff, r.cleanupNotBefore
		FROM email_redirection r WHERE r.sponsored = 0 AND r.pendingPayment = 0
	) SELECT * FROM due WHERE cutoff - 86400 <= ?
		AND MAX(cutoff + ?, COALESCE(cleanupNotBefore, 0)) > ?
		AND (lastCutoff IS NULL OR lastCutoff != cutoff OR lastDay IS NULL OR lastDay < CASE WHEN ? < cutoff THEN -1 ELSE CAST((? - cutoff) / 86400 AS INTEGER) END)
		ORDER BY cutoff LIMIT 500`).bind(scheduledAt, GRACE_SECONDS + RETENTION_SECONDS, scheduledAt, scheduledAt, scheduledAt).all<{id:string;sourceAddress:string;destinationAddress:string;cutoff:number;lastDay:number|null;lastCutoff:number|null;cleanupNotBefore:number|null}>();
	for (const row of rows.results) {
		const day = Math.floor((scheduledAt - row.cutoff) / DAY_SECONDS);
		if (row.lastCutoff === row.cutoff && row.lastDay !== null && row.lastDay >= day) continue;
		const graceEnd = row.cutoff + GRACE_SECONDS;
		const deleteAt = Math.max(row.cutoff + GRACE_SECONDS + RETENTION_SECONDS, row.cleanupNotBefore ?? 0);
		const beforeExpiry = scheduledAt < row.cutoff;
		const paused = !beforeExpiry && scheduledAt < graceEnd;
		const deadline = new Date(deleteAt * 1000).toISOString().replace('.000Z', ' UTC');
		const stage = beforeExpiry ? 'Alias expires tomorrow' : paused ? 'Grace period: delivery paused' : 'Final retention period';
		const message = beforeExpiry ? `${row.sourceAddress} will stop receiving mail when its paid period ends. Renew before ${new Date(row.cutoff * 1000).toISOString().replace('.000Z', ' UTC')}. If unpaid, it will be retained for seven days of grace and another seven days before deletion on ${deadline}.`
			: paused
			? `Delivery to ${row.sourceAddress} is paused because its paid period ended. Renew within seven days to resume delivery. The alias and its unused sender lists may be permanently deleted on ${deadline}.`
			: `${row.sourceAddress} is still paused. The seven-day grace period has ended. Renew before ${deadline} or the alias and its unused sender lists may be permanently deleted.`;
		const accountUrl = `${env.BETTER_AUTH_URL || 'https://onion.email'}/account/aliases`;
		try {
			await env.EMAIL.send({to:row.destinationAddress,from:{email:'notifications@onion.email',name:'Onion Email'},replyTo:'info@onion.email',subject:`${stage} for ${row.sourceAddress}`,
				text:`${message} Manage your alias: ${accountUrl}`,
				html:`<p>${escapeHtml(message)}</p><p><a href="${escapeHtml(accountUrl)}">Manage your alias</a></p>`});
			await env.DB.prepare('UPDATE email_redirection SET lifecycleNoticeDay = ?, lifecycleNoticeFor = ? WHERE id = ? AND (lifecycleNoticeFor IS NULL OR lifecycleNoticeFor != ? OR lifecycleNoticeDay < ?)').bind(day,row.cutoff,row.id,row.cutoff,day).run();
		} catch (error) {
			console.error(JSON.stringify({event:'lifecycle_notice_failed',redirectionId:row.id,error:error instanceof Error?error.message:String(error)}));
		}
	}
}

async function deleteExpiredAliases(env:AuthEnv,scheduledAt:number):Promise<void> {
	const rows=await env.DB.prepare(`SELECT r.id,r.userId,r.whitelistId FROM email_redirection r
		WHERE r.sponsored=0 AND r.pendingPayment=0
		AND MAX((CASE WHEN r.expiresAt>0 THEN r.expiresAt ELSE r.createdAt END)+?,COALESCE(r.cleanupNotBefore,0))<=? LIMIT 500`).bind(GRACE_SECONDS + RETENTION_SECONDS,scheduledAt).all<{id:string;userId:string;whitelistId:string|null}>();
	for(const row of rows.results){
		try{
			const deleted=await env.DB.prepare(`DELETE FROM email_redirection WHERE id=? AND sponsored=0 AND pendingPayment=0
				AND MAX((CASE WHEN expiresAt>0 THEN expiresAt ELSE createdAt END)+?,COALESCE(cleanupNotBefore,0))<=?`).bind(row.id,GRACE_SECONDS + RETENTION_SECONDS,scheduledAt).run();
			if(deleted.meta.changes!==1)continue;
			if(row.whitelistId)await env.DB.prepare('DELETE FROM sender_whitelist WHERE id=? AND userId=? AND NOT EXISTS (SELECT 1 FROM email_redirection WHERE whitelistId=?)').bind(row.whitelistId,row.userId,row.whitelistId).run();
			await env.DB.prepare('DELETE FROM sender_whitelist WHERE userId=? AND NOT EXISTS (SELECT 1 FROM email_redirection WHERE userId=?)').bind(row.userId,row.userId).run();
		}catch(error){console.error(JSON.stringify({event:'expired_alias_cleanup_failed',redirectionId:row.id,error:error instanceof Error?error.message:String(error)}));}
	}
}

export default {
	async fetch(request, env): Promise<Response> {
		const pathname = new URL(request.url).pathname;
		if (pathname === '/webauthn/data' || pathname.startsWith('/webauthn/restore')) {
			const response = await handlePasskeyDataRoute(request, {handler: createAuth(request, env).handler, basePath: '/api/auth'});
			if (response) return response;
		}
		if (pathname.startsWith('/api/auth/')) return createAuth(request, env).handler(request);
		if (pathname.startsWith('/api/')) return handleApi(request, env);
		return env.ASSETS.fetch(request);
	},
	async scheduled(controller, env): Promise<void> {
		const scheduledAt=Math.floor(controller.scheduledTime/1000);
		await sendLifecycleNotices(env,scheduledAt);
		await deleteExpiredAliases(env,scheduledAt);
		await env.DB.prepare('DELETE FROM account_notification WHERE dismissed = 0 AND updatedAt <= ?').bind(scheduledAt - NOTIFICATION_DRAFT_SECONDS).run();
	},
} satisfies ExportedHandler<AuthEnv>;
