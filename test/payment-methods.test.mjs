import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {FlattenedSign, exportJWK, generateKeyPair} from 'jose';
import ICAN from '@blockchainhub/ican';
import {addBillingPeriods, addCalendarMonths, addPaidPeriods, corepayCheckoutUrl, coreportCheckoutUrl, coreportSettlementMatches, oneTimePriceCents, paidAmountMatches, paymentSettings, verifyCorepaySignature, verifyCoreportSignature} from '../worker/payment-methods.ts';

const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
const corepayMerchant = 'CB675FFBDBB79C60F695C9F5B9DF2EC16FB8171EE13D';
const coreportMerchant = 'CB147899FE017F4F5EB97D5E1E25A06E2F12DCB9EE01';

test('independent method flags require matching configuration', () => {
	assert.deepEqual(paymentSettings({STRIPE_ENABLED:'false', COREPAY_ENABLED:'true', COREPAY_MERCHANT_CORE_ID:corepayMerchant, COREPORT_ENABLED:'true'}), {stripe:false, corepay:true, coreport:false, gatepay:false});
	assert.deepEqual(paymentSettings({STRIPE_ENABLED:'true', STRIPE_SECRET_KEY:'sk_test', STRIPE_PRICE_ID:'price_test', COREPORT_ENABLED:'true', COREPORT_MERCHANT_CORE_ID:coreportMerchant}), {stripe:false, corepay:false, coreport:true, gatepay:false});
	assert.equal(paymentSettings({COREPAY_ENABLED:'true',COREPAY_MERCHANT_CORE_ID:'invalid'}).corepay, false);
	assert.equal(paymentSettings({COREPORT_ENABLED:'true',COREPORT_MERCHANT_CORE_ID:'invalid'}).coreport, false);
	assert.equal(paymentSettings({STRIPE_SECRET_KEY:'sk_test', STRIPE_PRICE_ID:'price_test'}).stripe, false);
	assert.deepEqual(paymentSettings({GATEPAY_ENABLED:'true', GATEPAY_CLIENT_ID:'merchant', GATEPAY_API_SECRET:'secret', GATEPAY_CHAIN:'ETH', GATEPAY_FULL_CURR_TYPE:'USDT_ETH'}), {stripe:false, corepay:false, coreport:false, gatepay:true});
});

test('default deploy binds production and the dev environment and Previews bind development', () => {
	assert.equal(config.d1_databases[0].database_id, 'c609687d-4309-4f6d-8417-002e7500b817');
	assert.equal(config.env.dev.d1_databases[0].database_id, '319aeb07-e7c9-475c-a7f7-bee029c9a618');
	assert.equal(config.previews.d1_databases[0].database_id, '319aeb07-e7c9-475c-a7f7-bee029c9a618');
	assert.equal(config.vars.BETTER_AUTH_URL, 'https://onion.email');
});

test('production, Preview, and dev configure valid separate merchant Core IDs', () => {
	for (const vars of [config.vars, config.previews.vars, config.env.dev.vars]) {
		assert.equal(vars.COREPAY_MERCHANT_CORE_ID, corepayMerchant);
		assert.equal(vars.COREPORT_MERCHANT_CORE_ID, coreportMerchant);
		assert.equal(ICAN.isValid(vars.COREPAY_MERCHANT_CORE_ID,'main'), true);
		assert.equal(ICAN.isValid(vars.COREPORT_MERCHANT_CORE_ID,'main'), true);
		assert.equal(paymentSettings(vars).corepay, true);
		assert.equal(paymentSettings(vars).coreport, true);
	}
});

test('payment links use separate merchants and USD digitization', () => {
	const corepay = new URL(corepayCheckoutUrl('https://corepay.money', corepayMerchant, 'intent-123', 'alias@onion.email', 'https://onion.email/api/payments/corepay/webhook'));
	assert.equal(corepay.searchParams.get('address'), `ping:${corepayMerchant}`);
	assert.equal(corepay.searchParams.get('currency'), 'USD');
	assert.equal(corepay.searchParams.get('digitize'), '1');
	const once = new URL(corepayCheckoutUrl('https://corepay.money', corepayMerchant, 'order-123', 'alias@onion.email', 'https://onion.email/api/payments/corepay/webhook', 6, false));
	assert.equal(once.searchParams.get('amount'), '60');
	assert.equal(once.searchParams.has('rc'), false);
	assert.equal(corepay.searchParams.get('rc'), '30d');
	assert.deepEqual(JSON.parse(corepay.searchParams.get('data')), {intentId:'intent-123'});
	const coreport = new URL(coreportCheckoutUrl('https://coreport.net', coreportMerchant, 'order-123', 6, 'https://onion.email/api/payments/coreport/webhook', 'https://onion.email/account'));
	assert.equal(coreport.searchParams.get('id'), coreportMerchant);
	assert.equal(coreport.searchParams.get('currency'), 'USD');
	assert.equal(coreport.searchParams.get('settle'), 'USDX');
	assert.equal(coreport.searchParams.get('amount'), '60');
	assert.deepEqual(JSON.parse(coreport.searchParams.get('wh-data')), {paymentOrderId:'order-123'});
});

test('calendar months clamp end-of-month dates', () => {
	const jan31 = Date.UTC(2027, 0, 31) / 1000;
	assert.equal(new Date(addCalendarMonths(jan31, 1) * 1000).toISOString(), '2027-02-28T00:00:00.000Z');
	assert.equal(paidAmountMatches('10', 'USD', 1000), true);
	assert.equal(paidAmountMatches('9.99', 'USD', 1000), false);
	assert.equal(paidAmountMatches('10', 'EUR', 1000), false);
});

test('new billing periods always credit 30 days, including at month boundaries', () => {
	const jan31 = Date.UTC(2027, 0, 31) / 1000;
	assert.equal(new Date(addBillingPeriods(jan31, 1) * 1000).toISOString(), '2027-03-02T00:00:00.000Z');
	assert.equal(addBillingPeriods(jan31, 12) - jan31, 360 * 86_400);
	assert.equal(addPaidPeriods(jan31, 1, 30), addBillingPeriods(jan31, 1));
	assert.equal(addPaidPeriods(jan31, 1, null), addCalendarMonths(jan31, 1));
});

test('one-time 12 and 24 period prices are discounted at every checkout', () => {
	assert.equal(oneTimePriceCents(1),1000);
	assert.equal(oneTimePriceCents(12),10000);
	assert.equal(oneTimePriceCents(24),19000);
	assert.equal(new URL(corepayCheckoutUrl('https://corepay.money',corepayMerchant,'order','alias@onion.email','https://onion.email/webhook',12,false)).searchParams.get('amount'),'100');
	assert.equal(new URL(coreportCheckoutUrl('https://coreport.net',coreportMerchant,'order',24,'https://onion.email/webhook','https://onion.email/account')).searchParams.get('amount'),'190');
});

test('CorePort credits only a sufficient USDX settlement', () => {
	assert.equal(coreportSettlementMatches({amount:'10',currency:'USDX'},1000),true);
	assert.equal(coreportSettlementMatches({amount:'10.31',netAmount:'10.0007',currency:'USDX',paidCurrency:'USDX',amountStatus:'full',paidOut:true},1000),true);
	assert.equal(coreportSettlementMatches({amount:'10.31',netAmount:'9.99',currency:'USDX',paidCurrency:'USDX',amountStatus:'full',paidOut:true},1000),false);
	assert.equal(coreportSettlementMatches({amount:'10',currency:'USD'},1000),false);
	assert.equal(coreportSettlementMatches({amount:'10',currency:'USDX',amountStatus:'underpaid'},1000),false);
	assert.equal(coreportSettlementMatches({amount:'10',currency:'USDX',paidOut:false},1000),false);
});

test('CorePort webhook verification refreshes rotated JWKS keys and rejects tampering', async () => {
	const firstKeys = await generateKeyPair('ES256', {extractable:true});
	const secondKeys = await generateKeyPair('ES256', {extractable:true});
	let currentJwks = {keys: [{...await exportJWK(firstKeys.publicKey), kid: 'first', alg: 'ES256', use: 'sig'}]};
	let fetchCount = 0;
	const originalFetch = globalThis.fetch;
	globalThis.fetch = async (url) => {
		assert.equal(String(url), 'https://coreport.net/.well-known/jwks.json');
		fetchCount++;
		return Response.json(currentJwks);
	};
	const body = JSON.stringify({status:'completed', amount:'10', currency:'USD'});
	const sign = async (key, kid) => {
		const jws = await new FlattenedSign(new TextEncoder().encode(body)).setProtectedHeader({alg:'ES256', kid, b64:false, crit:['b64']}).sign(key);
		return `${jws.protected}..${jws.signature}`;
	};
	try {
		const firstSignature = await sign(firstKeys.privateKey, 'first');
		assert.equal(await verifyCoreportSignature(firstSignature, body), true);
		assert.equal(await verifyCoreportSignature(firstSignature, body.replace('10', '100')), false);
		currentJwks = {keys: [{...await exportJWK(secondKeys.publicKey), kid: 'second', alg: 'ES256', use: 'sig'}]};
		assert.equal(await verifyCoreportSignature(await sign(secondKeys.privateKey, 'second'), body), true);
		assert.ok(fetchCount >= 2);
		assert.equal(await verifyCoreportSignature(firstSignature, body), false);
		assert.equal(await verifyCoreportSignature(null, body), false);
		globalThis.fetch = async () => new Response('Unavailable', {status: 503});
		assert.equal(await verifyCoreportSignature(firstSignature, body, 'https://coreport-unavailable.test'), false);
	} finally {
		globalThis.fetch = originalFetch;
	}
});

test('CorePay webhook verification uses its default JWKS and refreshes rotated keys', async () => {
	const firstKeys = await generateKeyPair('EdDSA', {extractable:true});
	const secondKeys = await generateKeyPair('EdDSA', {extractable:true});
	let currentJwks = {keys: [{...await exportJWK(firstKeys.publicKey), kid: 'first', alg: 'EdDSA', use: 'sig'}]};
	let fetchCount = 0;
	const originalFetch = globalThis.fetch;
	globalThis.fetch = async (url) => {
		assert.equal(String(url), 'https://corepay.money/.well-known/jwks.json');
		fetchCount++;
		return Response.json(currentJwks);
	};
	const body = JSON.stringify({status:'completed', amount:'10', currency:'USD'});
	const sign = async (key, kid) => {
		const jws = await new FlattenedSign(new TextEncoder().encode(body)).setProtectedHeader({alg:'EdDSA', kid, b64:false, crit:['b64']}).sign(key);
		return `${jws.protected}..${jws.signature}`;
	};
	try {
		const firstSignature = await sign(firstKeys.privateKey, 'first');
		assert.equal(await verifyCorepaySignature(firstSignature, body), true);
		assert.equal(await verifyCorepaySignature(firstSignature, body.replace('10', '100')), false);
		currentJwks = {keys: [{...await exportJWK(secondKeys.publicKey), kid: 'second', alg: 'EdDSA', use: 'sig'}]};
		assert.equal(await verifyCorepaySignature(await sign(secondKeys.privateKey, 'second'), body), true);
		assert.ok(fetchCount >= 2);
		assert.equal(await verifyCorepaySignature(firstSignature, body), false);
	} finally {
		globalThis.fetch = originalFetch;
	}
});
