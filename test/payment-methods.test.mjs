import assert from 'node:assert/strict';
import {test} from 'node:test';
import {FlattenedSign, exportJWK, generateKeyPair} from 'jose';
import {addCalendarMonths, corepayCheckoutUrl, coreportCheckoutUrl, paidAmountMatches, paymentSettings, verifyCorepaySignature, verifyCoreportSignature} from '../worker/payment-methods.ts';

test('independent method flags require matching configuration', () => {
	assert.deepEqual(paymentSettings({STRIPE_ENABLED:'false', COREPAY_ENABLED:'true', COREPAY_MERCHANT_CORE_ID:'merchant-a', COREPORT_ENABLED:'true'}), {stripe:false, corepay:true, coreport:false, gatepay:false});
	assert.deepEqual(paymentSettings({STRIPE_ENABLED:'true', STRIPE_SECRET_KEY:'sk_test', STRIPE_PRICE_ID:'price_test', COREPORT_ENABLED:'true', COREPORT_MERCHANT_CORE_ID:'merchant-b'}), {stripe:true, corepay:false, coreport:true, gatepay:false});
	assert.equal(paymentSettings({STRIPE_SECRET_KEY:'sk_test', STRIPE_PRICE_ID:'price_test'}).stripe, false);
	assert.deepEqual(paymentSettings({GATEPAY_ENABLED:'true', GATEPAY_CLIENT_ID:'merchant', GATEPAY_API_SECRET:'secret', GATEPAY_CHAIN:'ETH', GATEPAY_FULL_CURR_TYPE:'USDT_ETH'}), {stripe:false, corepay:false, coreport:false, gatepay:true});
});

test('payment links use separate merchants and USD digitization', () => {
	const corepay = new URL(corepayCheckoutUrl('https://corepay.money', 'recurring-merchant', 'intent-123', 'alias@onion.email', 'https://onion.email/api/payments/corepay/webhook'));
	assert.equal(corepay.searchParams.get('address'), 'ping:recurring-merchant');
	assert.equal(corepay.searchParams.get('currency'), 'USD');
	assert.equal(corepay.searchParams.get('digitize'), '1');
	assert.equal(corepay.searchParams.get('rc'), 'm');
	assert.deepEqual(JSON.parse(corepay.searchParams.get('data')), {intentId:'intent-123'});
	const coreport = new URL(coreportCheckoutUrl('https://coreport.net', 'one-time-merchant', 'order-123', 6, 'https://onion.email/api/payments/coreport/webhook', 'https://onion.email/account'));
	assert.equal(coreport.searchParams.get('id'), 'one-time-merchant');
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
