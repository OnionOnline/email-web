import assert from 'node:assert/strict';
import {test} from 'node:test';
import Stripe from 'stripe';
import {expectedPrice, invoiceSubscriptionId, paidInvoicePeriodEnd, subscriptionPeriodEnd, verifiedStripeEvent} from '../worker/billing.ts';

test('only an active USD $10 monthly price is accepted', () => {
	const price = {active: true, currency: 'usd', unit_amount: 1000, recurring: {interval: 'month', interval_count: 1}};
	assert.equal(expectedPrice(price), true);
	assert.equal(expectedPrice({...price, unit_amount: 100}), false);
	assert.equal(expectedPrice({...price, currency: 'eur'}), false);
	assert.equal(expectedPrice({...price, recurring: {interval: 'year', interval_count: 1}}), false);
});

test('paid access follows the matching subscription invoice period', () => {
	const invoice = {
		parent: {subscription_details: {subscription: 'sub_123'}},
		lines: {data: [
			{pricing: {price_details: {price: 'price_monthly'}}, period: {end: 1_800_000_000}},
			{pricing: {price_details: {price: 'price_other'}}, period: {end: 1_900_000_000}},
		]},
	};
	assert.equal(invoiceSubscriptionId(invoice), 'sub_123');
	assert.equal(paidInvoicePeriodEnd(invoice, 'price_monthly'), 1_800_000_000);
	assert.equal(paidInvoicePeriodEnd(invoice, 'missing'), 0);
	assert.equal(subscriptionPeriodEnd({items: {data: [{current_period_end: 1_800_000_000}]}}), 1_800_000_000);
});

test('webhook verification rejects a modified event body', async () => {
	const stripe = new Stripe('sk_test_not_real', {httpClient: Stripe.createFetchHttpClient()});
	const secret = 'whsec_test';
	const body = JSON.stringify({id: 'evt_test', type: 'invoice.paid', data: {object: {id: 'in_test'}}});
	const signature = await stripe.webhooks.generateTestHeaderStringAsync({payload: body, secret}, Stripe.createSubtleCryptoProvider());
	assert.equal((await verifiedStripeEvent(stripe, body, signature, secret)).id, 'evt_test');
	await assert.rejects(verifiedStripeEvent(stripe, `${body} `, signature, secret));
});
