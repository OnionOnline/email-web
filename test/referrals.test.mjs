import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import vm from 'node:vm';
import ICAN from '@blockchainhub/ican';
import {transformSync} from 'esbuild';
import {MAX_REFERRALS, mergeReferrals, normalizeReferrals, parsePendingReferrals, REFERRAL_PENDING_MS} from '../src/lib/referrals.ts';
import {coreportCheckoutUrl, PRICE_PER_PERIOD_CENTS} from '../worker/payment-methods.ts';

const ids = Array.from({length: MAX_REFERRALS}, (_, i) => ICAN.fromBCAN('CB', String(i + 1).repeat(40)));

test('referrals accept one to five valid mainnet Core IDs and reject bad lists', () => {
	assert.deepEqual(normalizeReferrals([ids[0].toLowerCase()]), [ids[0]]);
	assert.deepEqual(normalizeReferrals([ids[0].toLowerCase(), ids[1]]), ids.slice(0, 2));
	assert.deepEqual(normalizeReferrals([ids.slice(0, 3).join(','), ids[3], ids[4]]), ids);
	assert.equal(normalizeReferrals([ids[0], ids[0]]), null);
	assert.equal(normalizeReferrals([ids[0], ids[0].toLowerCase()]), null);
	assert.equal(normalizeReferrals([`${ids[0].slice(0, -1)}0`]), null);
	assert.equal(normalizeReferrals([...ids, ids[0]]), null);
	assert.equal(normalizeReferrals([`${ids[0]},invalid`]), null);
	assert.equal(normalizeReferrals(['']), null);
	assert.deepEqual(mergeReferrals(ids.slice(0,2),[ids[1],ids[2]]),ids.slice(0,3));
	assert.equal(mergeReferrals(ids.slice(0,4),[ids[4],ids[0]]).length,5);
	assert.equal(mergeReferrals(ids.slice(0,4),[ids[4],ICAN.fromBCAN('CB','6'.repeat(40))]),null);
});

test('pending browser referrals expire after 15 minutes', () => {
	const now = 1_000_000;
	const pending = {referrals: [ids[0]], expiresAt: now + REFERRAL_PENDING_MS};
	assert.deepEqual(parsePendingReferrals(pending, now), pending);
	assert.deepEqual(parsePendingReferrals(pending, pending.expiresAt - 1), pending);
	assert.equal(parsePendingReferrals(pending, pending.expiresAt), null);
	assert.equal(parsePendingReferrals([ids[0]], now), null);
	assert.equal(parsePendingReferrals({referrals: ['invalid'], expiresAt: pending.expiresAt}, now), null);
	assert.equal(parsePendingReferrals({referrals: [ids[0]], expiresAt: now + REFERRAL_PENDING_MS + 1}, now), null);
});

test('CorePort checkout includes canonical comma-separated referrals', () => {
	const url = new URL(coreportCheckoutUrl('https://coreport.net', ids[0], 'order-id', 1, 'https://onion.email/webhook', 'https://onion.email/account', ids.slice(1, 3)));
	assert.equal(url.searchParams.get('ref'), `${ids[1]},${ids[2]}`);
	assert.equal(new URL(coreportCheckoutUrl('https://coreport.net', ids[0], 'order-id', 1, 'https://onion.email/webhook', 'https://onion.email/account')).searchParams.has('ref'), false);
});

const source = readFileSync(new URL('../worker/index.ts', import.meta.url), 'utf8').replace(/^import .*;$/gm, '').replace('export default {', 'const worker = {');
const context = vm.createContext({Response, Request, crypto, URL, Error, normalizeReferrals, mergeReferrals, coreportCheckoutUrl, PRICE_PER_PERIOD_CENTS, COREPORT_BASE_URL: 'https://coreport.net', paymentSettings: () => ({coreport:true})});
vm.runInContext(transformSync(source, {loader:'ts'}).code, context);

function setup() {
	const db = new DatabaseSync(':memory:');
	db.exec('PRAGMA foreign_keys = ON');
	for (const name of ['0001_portal_initial.sql','0002_named_whitelists.sql','0003_notifications_and_whitelist_rules.sql','0004_account_referrals.sql','0005_alias_lifecycle.sql','0006_thirty_day_billing.sql']) db.exec(readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8'));
	db.exec("INSERT INTO user (id,name,email,createdAt,updatedAt) VALUES ('owner','Owner','owner@example.com',0,0)");
	db.exec("INSERT INTO email_redirection (id,userId,sourceAddress,destinationAddress,createdAt,updatedAt) VALUES ('alias','owner','alias@onion.email','private@example.com',0,0)");
	const env = {COREPORT_MERCHANT_CORE_ID:ids[0], DB:{
		prepare(sql) {return {bind(...args) {return {
			async run() {return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}};},
			async first() {return db.prepare(sql).get(...args) ?? null;},
			async all() {return {results:db.prepare(sql).all(...args)};},
		};}};},
		async batch(statements) {return Promise.all(statements.map(statement=>statement.run()));},
	}};
	return {db,env};
}

test('later valid Core IDs append in order and follow CorePort renewals', async () => {
	const {db,env}=setup();
	try {
		const request = referrals => new Request('https://onion.email/api/referral', {method:'POST',body:JSON.stringify({referrals})});
		assert.equal((await context.saveAccountReferral(request([ids[1],ids[2]]),'owner',env)).status,204);
		assert.equal((await context.saveAccountReferral(request([ids[3]]),'owner',env)).status,204);
		assert.deepEqual(JSON.parse(db.prepare("SELECT referrals FROM account_referral WHERE userId='owner'").get().referrals),ids.slice(1,4));
		assert.equal((await context.saveAccountReferral(request([ids[2],ids[4],ids[0]]),'owner',env)).status,204);
		assert.deepEqual(JSON.parse(db.prepare("SELECT referrals FROM account_referral WHERE userId='owner'").get().referrals),[ids[1],ids[2],ids[3],ids[4],ids[0]]);
		assert.equal((await context.saveAccountReferral(request([ICAN.fromBCAN('CB','6'.repeat(40))]),'owner',env)).status,400);
		assert.equal((await context.saveAccountReferral(request(['invalid']),'owner',env)).status,400);
		const checkout = await context.createOneTimePayment(new Request('https://onion.email/api/redirections/alias/extend',{method:'POST',body:JSON.stringify({months:1})}),'owner','alias',env);
		assert.equal(checkout.status,201);
		assert.equal(db.prepare("SELECT periodDays FROM redirection_payment WHERE userId='owner'").get().periodDays,30);
		assert.equal(new URL((await checkout.json()).checkoutUrl).searchParams.get('ref'),[ids[1],ids[2],ids[3],ids[4],ids[0]].join(','));
	} finally {db.close();}
});

test('database saves uppercase Core IDs and never stores duplicates', async () => {
	const {db,env}=setup();
	try {
		const request = referrals => new Request('https://onion.email/api/referral', {method:'POST',body:JSON.stringify({referrals})});
		assert.equal((await context.saveAccountReferral(request([ids[0].toLowerCase(),ids[1].toLowerCase()]),'owner',env)).status,204);
		assert.deepEqual(JSON.parse(db.prepare("SELECT referrals FROM account_referral WHERE userId='owner'").get().referrals),ids.slice(0,2));
		assert.equal((await context.saveAccountReferral(request([ids[1],ids[1].toLowerCase()]),'owner',env)).status,400);
		assert.equal((await context.saveAccountReferral(request([ids[1].toLowerCase(),ids[2].toLowerCase()]),'owner',env)).status,204);
		assert.deepEqual(JSON.parse(db.prepare("SELECT referrals FROM account_referral WHERE userId='owner'").get().referrals),ids.slice(0,3));
		assert.equal((await context.saveAccountReferral(new Request('https://onion.email/api/referral',{method:'POST',body:'null'}),'owner',env)).status,400);
	} finally {db.close();}
});

test('saving a referral canonicalizes an existing mixed-case row', async () => {
	const {db,env}=setup();
	try {
		db.prepare('INSERT INTO account_referral (userId, referrals, createdAt) VALUES (?, ?, ?)').run('owner',JSON.stringify([ids[0].toLowerCase()]),0);
		const request = new Request('https://onion.email/api/referral',{method:'POST',body:JSON.stringify({referrals:[ids[0]]})});
		assert.equal((await context.saveAccountReferral(request,'owner',env)).status,204);
		assert.deepEqual(JSON.parse(db.prepare("SELECT referrals FROM account_referral WHERE userId='owner'").get().referrals),[ids[0]]);
	} finally {db.close();}
});

test('checkout saves a pending valid referral before creating the CorePort link', async () => {
	const {db,env}=setup();
	try {
		const checkout = await context.createOneTimePayment(new Request('https://onion.email/api/redirections/alias/extend',{method:'POST',body:JSON.stringify({months:1,referrals:[ids[1],ids[2]]})}),'owner','alias',env);
		assert.equal(checkout.status,201);
		assert.deepEqual(JSON.parse(db.prepare("SELECT referrals FROM account_referral WHERE userId='owner'").get().referrals),ids.slice(1,3));
		assert.equal(new URL((await checkout.json()).checkoutUrl).searchParams.get('ref'),`${ids[1]},${ids[2]}`);
	} finally {db.close();}
});
