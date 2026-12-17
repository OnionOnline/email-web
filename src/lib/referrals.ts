import ICAN from '@blockchainhub/ican';

export const MAX_REFERRALS = 5;
export const REFERRAL_STORAGE_KEY = 'onion-email-pending-referral';
export const REFERRAL_PENDING_MS = 15 * 60 * 1000;

export type PendingReferrals = {referrals: string[]; expiresAt: number};

export function parsePendingReferrals(value: unknown, now = Date.now()): PendingReferrals | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const pending = value as Partial<PendingReferrals>;
	const expiresAt = pending.expiresAt;
	if (typeof expiresAt !== 'number' || !Number.isSafeInteger(expiresAt) || expiresAt <= now || expiresAt > now + REFERRAL_PENDING_MS) return null;
	const referrals = normalizeReferrals(pending.referrals);
	return referrals ? {referrals, expiresAt} : null;
}

export function normalizeReferrals(values: unknown): string[] | null {
	if (!Array.isArray(values) || values.length === 0 || values.length > MAX_REFERRALS) return null;
	const parts: string[] = [];
	for (const value of values) {
		if (typeof value !== 'string' || value.length > 300) return null;
		parts.push(...value.split(','));
	}
	if (parts.length === 0 || parts.length > MAX_REFERRALS) return null;
	const referrals: string[] = [];
	const seen = new Set<string>();
	for (const part of parts) {
		const input = part.trim().toUpperCase();
		if (!/^[A-Z0-9 ]{44,60}$/.test(input)) return null;
		let coreId: string;
		try {coreId = ICAN.electronicFormat(input);} catch {return null;}
		if (!/^CB[0-9A-Z]{42}$/.test(coreId) || !ICAN.isValid(coreId, 'main') || seen.has(coreId)) return null;
		seen.add(coreId);
		referrals.push(coreId);
	}
	return referrals;
}

export function mergeReferrals(existing: readonly string[], incoming: readonly string[]): string[] | null {
	const merged = [...existing];
	for (const coreId of incoming) if (!merged.includes(coreId)) merged.push(coreId);
	return merged.length <= MAX_REFERRALS ? merged : null;
}
