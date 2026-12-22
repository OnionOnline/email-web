import {createRemoteJWKSet, flattenedVerify} from 'jose';
import ICAN from '@blockchainhub/ican';
import {oneTimePriceCents, PRICE_PER_PERIOD_CENTS} from '../src/lib/payment-pricing.js';

export {oneTimePriceCents, PRICE_PER_PERIOD_CENTS};
export const BILLING_PERIOD_DAYS = 30;
const DAY_SECONDS = 86_400;
export const COREPAY_BASE_URL = 'https://corepay.money';
export const COREPORT_BASE_URL = 'https://coreport.net';

export type PaymentSettings = {
	stripe: boolean;
	corepay: boolean;
	coreport: boolean;
	gatepay: boolean;
};

function validMerchantCoreId(value: string | undefined): boolean {
	return Boolean(value && /^CB[0-9A-Z]{42}$/i.test(value) && ICAN.isValid(value, 'main'));
}

export function paymentSettings(env: {
	STRIPE_ENABLED?: string;
	COREPAY_ENABLED?: string;
	COREPORT_ENABLED?: string;
	GATEPAY_ENABLED?: string;
	STRIPE_SECRET_KEY?: string;
	STRIPE_PRICE_ID?: string;
	COREPAY_MERCHANT_CORE_ID?: string;
	COREPORT_MERCHANT_CORE_ID?: string;
	GATEPAY_CLIENT_ID?: string;
	GATEPAY_API_SECRET?: string;
	GATEPAY_CHAIN?: string;
	GATEPAY_FULL_CURR_TYPE?: string;
}): PaymentSettings {
	return {
		stripe: false,
		corepay: env.COREPAY_ENABLED === 'true' && validMerchantCoreId(env.COREPAY_MERCHANT_CORE_ID),
		coreport: env.COREPORT_ENABLED === 'true' && validMerchantCoreId(env.COREPORT_MERCHANT_CORE_ID),
		gatepay: env.GATEPAY_ENABLED === 'true' && Boolean(env.GATEPAY_CLIENT_ID && env.GATEPAY_API_SECRET && env.GATEPAY_CHAIN && env.GATEPAY_FULL_CURR_TYPE),
	};
}

function secureBaseUrl(raw: string): URL {
	const url = new URL(raw);
	if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new Error('Payment service URL must be HTTPS.');
	return url;
}

export function corepayCheckoutUrl(base: string, merchantCoreId: string, intentId: string, alias: string, webhookUrl: string, months = 1, recurring = true): string {
	const url = new URL('/link', secureBaseUrl(base));
	url.searchParams.set('address', `ping:${merchantCoreId}`);
	url.searchParams.set('currency', 'USD');
	url.searchParams.set('amount', String(recurring ? PRICE_PER_PERIOD_CENTS / 100 : oneTimePriceCents(months) / 100));
	url.searchParams.set('digitize', '1');
	if (recurring) url.searchParams.set('rc', `${BILLING_PERIOD_DAYS}d`);
	url.searchParams.set('org', 'Onion Email');
	url.searchParams.set('item', alias);
	url.searchParams.set('wh', webhookUrl);
	url.searchParams.set('data', JSON.stringify({intentId}));
	return url.href;
}

export function coreportCheckoutUrl(base: string, merchantCoreId: string, orderId: string, months: number, webhookUrl: string, returnUrl: string, referrals: readonly string[] = []): string {
	const url = new URL('/link', secureBaseUrl(base));
	url.searchParams.set('id', merchantCoreId);
	url.searchParams.set('amount', String(oneTimePriceCents(months) / 100));
	url.searchParams.set('currency', 'USD');
	url.searchParams.set('settle', 'USDX');
	url.searchParams.set('strict', '1');
	url.searchParams.set('wh', webhookUrl);
	url.searchParams.set('wh-data', JSON.stringify({paymentOrderId: orderId}));
	url.searchParams.set('rd', returnUrl);
	if (referrals.length) url.searchParams.set('ref', referrals.join(','));
	return url.href;
}

const corepayKeys = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
const coreportKeys = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

export async function verifyCorepaySignature(signature: string | null, body: string, base = COREPAY_BASE_URL): Promise<boolean> {
	if (!signature) return false;
	const segments = signature.split('.');
	if (segments.length !== 3 || !segments[0] || segments[1] !== '' || !segments[2]) return false;
	try {
		const jwksUrl = new URL('/.well-known/jwks.json', secureBaseUrl(base)).href;
		let keys = corepayKeys.get(jwksUrl);
		if (!keys) {
			keys = createRemoteJWKSet(new URL(jwksUrl), {timeoutDuration: 5_000, cooldownDuration: 0, cacheMaxAge: 60_000});
			corepayKeys.set(jwksUrl, keys);
		}
		const verified = await flattenedVerify({protected: segments[0], payload: body, signature: segments[2]}, keys, {algorithms: ['EdDSA'], crit: {b64: false}});
		return verified.protectedHeader?.b64 === false;
	} catch {
		return false;
	}
}

export async function verifyCoreportSignature(signature: string | null, body: string, base = COREPORT_BASE_URL): Promise<boolean> {
	if (!signature) return false;
	const segments = signature.split('.');
	if (segments.length !== 3 || !segments[0] || segments[1] !== '' || !segments[2]) return false;
	try {
		const jwksUrl = new URL('/.well-known/jwks.json', secureBaseUrl(base)).href;
		let keys = coreportKeys.get(jwksUrl);
		if (!keys) {
			keys = createRemoteJWKSet(new URL(jwksUrl), {timeoutDuration: 5_000, cooldownDuration: 0, cacheMaxAge: 60_000});
			coreportKeys.set(jwksUrl, keys);
		}
		const verified = await flattenedVerify({protected: segments[0], payload: body, signature: segments[2]}, keys, {algorithms: ['ES256'], crit: {b64: false}});
		return verified.protectedHeader?.b64 === false;
	} catch {
		return false;
	}
}

export function paidAmountMatches(amount: unknown, currency: unknown, cents: number): boolean {
	if (typeof amount !== 'string' && typeof amount !== 'number') return false;
	if (!/^(?:\d+)(?:\.\d+)?$/.test(String(amount))) return false;
	if (typeof currency !== 'string' || !['USD', 'USDX'].includes(currency.toUpperCase())) return false;
	const paid = Number(amount);
	return Number.isFinite(paid) && paid >= cents / 100;
}

export function coreportSettlementMatches(payload: {
	amount?: unknown;
	netAmount?: unknown;
	currency?: unknown;
	paidCurrency?: unknown;
	amountStatus?: unknown;
	paidOut?: unknown;
}, cents: number): boolean {
	const currency = payload.paidCurrency ?? payload.currency;
	if (typeof currency !== 'string' || currency.toUpperCase() !== 'USDX') return false;
	if (payload.paidOut === false || (payload.amountStatus !== undefined && !['full', 'overpaid'].includes(String(payload.amountStatus)))) return false;
	return paidAmountMatches(payload.netAmount ?? payload.amount, currency, cents);
}

export function addCalendarMonths(unixSeconds: number, months: number): number {
	const date = new Date(unixSeconds * 1000);
	const day = date.getUTCDate();
	const next = new Date(date.getTime());
	next.setUTCDate(1);
	next.setUTCMonth(next.getUTCMonth() + months);
	const last = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
	next.setUTCDate(Math.min(day, last));
	return Math.floor(next.getTime() / 1000);
}

export function addBillingPeriods(unixSeconds: number, periods: number): number {
	return unixSeconds + periods * BILLING_PERIOD_DAYS * DAY_SECONDS;
}

export function addPaidPeriods(unixSeconds: number, periods: number, periodDays: number | null): number {
	return periodDays === BILLING_PERIOD_DAYS ? addBillingPeriods(unixSeconds, periods) : addCalendarMonths(unixSeconds, periods);
}
