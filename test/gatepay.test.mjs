import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {test} from 'node:test';
import {gatePayAmountMatches, gatePayCashierUrl, gatePayCheckoutBody, gatePayPaidOrderMatches, gatePayRequest, gatePaySignature, verifyGatePayCallback} from '../worker/gatepay.ts';

const orderId = 'a'.repeat(32);
const prepayId = '65466648727916544';

test('checkout charges exact USDT price and uses the configured chain', () => {
	const body = gatePayCheckoutBody(orderId, 6, 42, 'alias@onion.email', 'ETH', 'USDT_ETH', 'https://onion.email/account?billing=success');
	assert.equal(body.currency, 'USDT');
	assert.equal(body.payCurrency, 'USDT');
	assert.equal(body.orderAmount, '60');
	assert.equal(body.merchantUserId, 42);
	assert.equal(body.chain, 'ETH');
	assert.equal(body.fullCurrType, 'USDT_ETH');
	assert.equal(gatePayAmountMatches('60.000000', 6000), true);
	assert.equal(gatePayAmountMatches('59.999999', 6000), false);
	assert.equal(gatePayCashierUrl(`https://www.gate.com/cashier?prepayid=${prepayId}`, prepayId), `https://www.gate.com/cashier?prepayid=${prepayId}`);
	assert.throws(() => gatePayCashierUrl(`https://example.com/cashier?prepayid=${prepayId}`, prepayId));
});

test('callback HMAC matches Gate Pay format and rejects tampering', async () => {
	const timestamp = String(Date.now());
	const nonce = '3133420233';
	const raw = JSON.stringify([{bizType:'PAY', bizStatus:'PAY_SUCCESS', client_id:'merchant'}]);
	const expected = createHmac('sha512', 'test-secret').update(`${timestamp}\n${nonce}\n${raw}\n`).digest('hex');
	assert.equal(await gatePaySignature(timestamp, nonce, raw, 'test-secret'), expected);
	const headers = new Headers({'X-GatePay-Timestamp':timestamp, 'X-GatePay-Nonce':nonce, 'X-GatePay-Signature':expected});
	assert.equal(await verifyGatePayCallback(headers, raw, 'merchant', 'test-secret'), true);
	assert.equal(await verifyGatePayCallback(headers, raw.replace('PAY_SUCCESS', 'PAY_ERROR'), 'merchant', 'test-secret'), false);
	assert.equal(await verifyGatePayCallback(headers, raw, 'merchant', 'other-secret'), false);
	const oldTimestamp = String(Date.now() - 6 * 60_000);
	const oldSignature = createHmac('sha512', 'test-secret').update(`${oldTimestamp}\n${nonce}\n${raw}\n`).digest('hex');
	const oldHeaders = new Headers({'X-GatePay-Timestamp':oldTimestamp, 'X-GatePay-Nonce':nonce, 'X-GatePay-Signature':oldSignature});
	assert.equal(await verifyGatePayCallback(oldHeaders, raw, 'merchant', 'test-secret'), false);
});

test('only a matching paid Gate Pay order can credit months', () => {
	const paid = {status:'PAID', prepayId, merchantTradeNo:orderId, currency:'USDT', orderAmount:'20', transactionId:'123'};
	assert.equal(gatePayPaidOrderMatches(paid, prepayId, orderId, 2000), true);
	assert.equal(gatePayPaidOrderMatches({...paid, status:'PROCESS'}, prepayId, orderId, 2000), false);
	assert.equal(gatePayPaidOrderMatches({...paid, orderAmount:'2'}, prepayId, orderId, 2000), false);
	assert.equal(gatePayPaidOrderMatches({...paid, merchantTradeNo:'other'}, prepayId, orderId, 2000), false);
});

test('API request signs the exact JSON sent to Gate Pay', async () => {
	const originalFetch = globalThis.fetch;
	try {
		globalThis.fetch = async (url, init) => {
			assert.equal(new URL(url).pathname, '/v1/pay/checkout/order');
			assert.equal(init.method, 'POST');
			assert.equal(init.headers['X-GatePay-Certificate-ClientId'], 'merchant');
			assert.equal(init.headers['X-GatePay-Signature'], await gatePaySignature(init.headers['X-GatePay-Timestamp'], init.headers['X-GatePay-Nonce'], init.body, 'test-secret'));
			return Response.json({status:'SUCCESS', code:'000000', data:{prepayId}});
		};
		const result = await gatePayRequest('/v1/pay/checkout/order', 'POST', {clientId:'merchant', apiSecret:'test-secret', chain:'ETH', fullCurrType:'USDT_ETH'}, {currency:'USDT', orderAmount:'10'});
		assert.equal(result.prepayId, prepayId);
	} finally {
		globalThis.fetch = originalFetch;
	}
});
