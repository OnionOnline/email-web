import {oneTimePriceCents} from '../src/lib/payment-pricing.js';

const encoder = new TextEncoder();
const GATEPAY_API_ORIGIN = 'https://openplatform.gateapi.io';

export type GatePayConfig = {
	clientId: string;
	apiSecret: string;
	chain: string;
	fullCurrType: string;
	apiBaseUrl?: string;
};

function apiBaseUrl(raw?: string): URL {
	const base = new URL(raw || GATEPAY_API_ORIGIN);
	if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash || base.pathname !== '/') throw new Error('Gate Pay API URL must be an HTTPS origin.');
	return base;
}

function signingPayload(timestamp: string, nonce: string, body: string): Uint8Array<ArrayBuffer> {
	return encoder.encode(`${timestamp}\n${nonce}\n${body}\n`);
}

async function hmacKey(secret: string): Promise<CryptoKey> {
	return crypto.subtle.importKey('raw', encoder.encode(secret), {name: 'HMAC', hash: 'SHA-512'}, false, ['sign', 'verify']);
}

export async function gatePaySignature(timestamp: string, nonce: string, body: string, secret: string): Promise<string> {
	const signature = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret), signingPayload(timestamp, nonce, body)));
	return [...signature].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function verifyGatePayCallback(headers: Headers, body: string, clientId: string, secret: string): Promise<boolean> {
	const timestamp = headers.get('X-GatePay-Timestamp');
	const nonce = headers.get('X-GatePay-Nonce');
	const signature = headers.get('X-GatePay-Signature');
	if (!clientId || !secret || !timestamp || !/^\d{13}$/.test(timestamp) ||
		!nonce || !/^[A-Za-z0-9]{1,32}$/.test(nonce) || !signature || !/^[a-fA-F0-9]{128}$/.test(signature)) return false;
	if (Math.abs(Date.now() - Number(timestamp)) > 5 * 60_000) return false;
	const bytes = new Uint8Array(64);
	for (let index = 0; index < bytes.length; index++) bytes[index] = parseInt(signature.slice(index * 2, index * 2 + 2), 16);
	return crypto.subtle.verify('HMAC', await hmacKey(secret), bytes, signingPayload(timestamp, nonce, body));
}

export function gatePayCheckoutBody(orderId: string, months: number, customerId: number, alias: string, chain: string, fullCurrType: string, returnUrl: string): Record<string, unknown> {
	if (!/^[a-f0-9]{32}$/.test(orderId) || !Number.isInteger(months) || months < 1 || months > 24 || !Number.isSafeInteger(customerId) || customerId < 1) throw new Error('Invalid Gate Pay order.');
	if (!/^[A-Z0-9_-]{2,32}$/.test(chain) || !/^USDT_[A-Z0-9_-]{2,32}$/.test(fullCurrType)) throw new Error('Configure a supported Gate Pay USDT chain.');
	return {
		merchantTradeNo: orderId,
		currency: 'USDT',
		payCurrency: 'USDT',
		orderAmount: String(oneTimePriceCents(months) / 100),
		merchantUserId: customerId,
		env: {terminalType: 'WEB'},
		goods: {goodsName: `${months} × 30 days for ${alias}`.slice(0, 160)},
		chain,
		fullCurrType,
		returnUrl,
		cancelUrl: returnUrl,
	};
}

export async function gatePayRequest<T>(path: string, method: 'GET' | 'POST', config: GatePayConfig, body?: unknown, query?: Record<string, string>): Promise<T> {
	const url = new URL(path, apiBaseUrl(config.apiBaseUrl));
	for (const [key, value] of Object.entries(query || {})) url.searchParams.set(key, value);
	const rawBody = method === 'POST' ? JSON.stringify(body) : '';
	const timestamp = String(Date.now());
	const nonce = crypto.randomUUID().replaceAll('-', '').slice(0, 24);
	const response = await fetch(url, {
		method,
		redirect: 'manual',
		headers: {
			'Content-Type': 'application/json',
			'X-GatePay-Certificate-ClientId': config.clientId,
			'X-GatePay-Timestamp': timestamp,
			'X-GatePay-Nonce': nonce,
			'X-GatePay-Signature': await gatePaySignature(timestamp, nonce, rawBody, config.apiSecret),
		},
		...(method === 'POST' ? {body: rawBody} : {}),
	});
	if (!response.ok || response.status >= 300) throw new Error(`Gate Pay API returned HTTP ${response.status}.`);
	const result = await response.json<{status?: string; code?: string; data?: T}>();
	if (result.status !== 'SUCCESS' || result.code !== '000000' || !result.data) throw new Error('Gate Pay API rejected the request.');
	return result.data;
}

export function gatePayCashierUrl(location: unknown, prepayId: string): string {
	if (typeof location !== 'string' || !/^\d{1,32}$/.test(prepayId)) throw new Error('Gate Pay did not return a valid checkout.');
	const url = new URL(location);
	if (url.protocol !== 'https:' || url.hostname !== 'www.gate.com' || url.pathname !== '/cashier' || url.searchParams.get('prepayid') !== prepayId || url.username || url.password || url.hash) throw new Error('Gate Pay returned an unexpected checkout URL.');
	return url.href;
}

export function gatePayAmountMatches(amount: unknown, cents: number): boolean {
	if (typeof amount !== 'string' || !/^\d+(?:\.\d{1,6})?$/.test(amount)) return false;
	const [whole, fraction = ''] = amount.split('.');
	return BigInt(whole!) * 1_000_000n + BigInt(fraction.padEnd(6, '0')) === BigInt(cents) * 10_000n;
}

export function gatePayPaidOrderMatches(details: unknown, prepayId: string, orderId: string, cents: number): boolean {
	if (!details || typeof details !== 'object') return false;
	const order = details as Record<string, unknown>;
	return order.status === 'PAID' && order.prepayId === prepayId && order.merchantTradeNo === orderId
		&& order.currency === 'USDT' && gatePayAmountMatches(order.orderAmount, cents);
}
