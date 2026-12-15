import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import vm from 'node:vm';
import {transformSync} from 'esbuild';
import {GRACE_SECONDS, invoiceSubscriptionId, paidInvoicePeriodEnd, subscriptionPeriodEnd} from '../worker/billing.ts';

const source = readFileSync(new URL('../worker/index.ts', import.meta.url), 'utf8').replace(/^import .*;$/gm, '');
const code = transformSync(source.replace('export default {', 'const worker = {'), {loader: 'ts'}).code;
const context = vm.createContext({Response, Request, crypto, URL, Error, Date, GRACE_SECONDS, invoiceSubscriptionId, paidInvoicePeriodEnd, subscriptionPeriodEnd});
vm.runInContext(code, context);

test('paid renewal activates an alias, failure grants five days, and retry clears grace', async () => {
	const db = new DatabaseSync(':memory:');
	try {
		db.exec(readFileSync(new URL('../migrations/0001_portal_initial.sql', import.meta.url), 'utf8'));
		db.exec("INSERT INTO user (id, name, email, createdAt, updatedAt) VALUES ('owner', 'Owner', 'owner@example.com', 0, 0)");
		const now = Math.floor(Date.now() / 1000);
		const periodEnd = now + 30 * 86_400;
		db.prepare("INSERT INTO email_redirection (id, userId, sourceAddress, destinationAddress, createdAt, updatedAt) VALUES ('alias', 'owner', 'alias@onion.email', 'private@example.com', ?, ?)").run(now, now);
		db.prepare("INSERT INTO alias_subscription (redirectionId, userId, checkoutSessionId, status, createdAt, updatedAt) VALUES ('alias', 'owner', 'cs_test', 'checkout_pending', ?, ?)").run(now, now);
		const prepare = (sql) => ({bind: (...args) => ({
			async first() {return db.prepare(sql).get(...args) ?? null;},
			async run() {return {meta: {changes: db.prepare(sql).run(...args).changes}};},
		})});
		const env = {STRIPE_PRICE_ID: 'price_10_monthly', DB: {prepare, async batch(statements) {return Promise.all(statements.map((statement) => statement.run()));}}};
		let status = 'active';
		const subscription = () => ({id: 'sub_test', metadata: {redirectionId: 'alias', userId: 'owner'}, items: {data: [{price: {id: 'price_10_monthly'}, current_period_end: periodEnd}]}, customer: 'cus_test', status, cancel_at_period_end: false});
		const stripe = {subscriptions: {async retrieve() {return subscription();}}, checkout: {sessions: {async retrieve() {return {subscription: 'sub_test'};}}}};
		const invoice = {status: 'paid', parent: {subscription_details: {subscription: 'sub_test'}}, lines: {data: [{pricing: {price_details: {price: 'price_10_monthly'}}, period: {end: periodEnd}}]}};
		await context.applyPaidInvoice(invoice, env, stripe);
		assert.equal(db.prepare("SELECT expiresAt FROM email_redirection WHERE id = 'alias'").get().expiresAt, periodEnd);
		assert.equal(db.prepare("SELECT status FROM alias_subscription WHERE redirectionId = 'alias'").get().status, 'active');

		status = 'past_due';
		await context.updateSubscriptionStatus(subscription(), env, stripe);
		assert.equal(db.prepare("SELECT graceUntil FROM alias_subscription WHERE redirectionId = 'alias'").get().graceUntil, periodEnd + GRACE_SECONDS);

		status = 'canceled';
		await context.updateSubscriptionStatus(subscription(), env, stripe);
		assert.equal(db.prepare("SELECT graceUntil FROM alias_subscription WHERE redirectionId = 'alias'").get().graceUntil, periodEnd + GRACE_SECONDS);

		status = 'active';
		await context.updateSubscriptionStatus(subscription(), env, stripe);
		assert.equal(db.prepare("SELECT graceUntil FROM alias_subscription WHERE redirectionId = 'alias'").get().graceUntil, 0);
	} finally {
		db.close();
	}
});
