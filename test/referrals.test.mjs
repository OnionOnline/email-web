import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import vm from 'node:vm';
import ICAN from '@blockchainhub/ican';
import {transformSync} from 'esbuild';
import {DestinationVerificationError, destinationStatus} from '../worker/destination-verification.ts';
import {MAX_REFERRALS, mergeReferrals, normalizeReferrals, parsePendingReferrals, REFERRAL_PENDING_MS} from '../src/lib/referrals.ts';
import {addPaidPeriods, corepayCheckoutUrl, coreportCheckoutUrl, coreportSettlementMatches, oneTimePriceCents, paidAmountMatches, PRICE_PER_PERIOD_CENTS} from '../worker/payment-methods.ts';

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

test('paid 12-period order extends an existing alias for 360 days at US$100', async () => {
	const {db,env}=setup();
	try {
		const request=new Request('https://onion.email/api/redirections/alias/extend',{method:'POST',body:JSON.stringify({months:12})});
		const response=await context.createOneTimePayment(request,'owner','alias',env);
		assert.equal(response.status,201);
		const {orderId}=await response.json();
		assert.equal(db.prepare('SELECT amountCents FROM redirection_payment WHERE id=?').get(orderId).amountCents,10000);
		const before=Math.floor(Date.now()/1000);
		const webhook=new Request('https://onion.email/api/payments/coreport/webhook',{method:'POST',body:JSON.stringify({event:'payment.completed',transactionId:'paid-12-periods',netAmount:'100',paidCurrency:'USDX',amountStatus:'full',paidOut:true,receiverCoreId:ids[0],customData:{paymentOrderId:orderId}})});
		assert.equal((await context.handleCoreportWebhook(webhook,env)).status,200);
		const alias=db.prepare("SELECT expiresAt FROM email_redirection WHERE id='alias'").get();
		assert.ok(alias.expiresAt>=before+360*86400&&alias.expiresAt<=before+360*86400+5);
	} finally {db.close();}
});

test('CorePay accepts its discounted one-time amount and rejects underpayment', async () => {
	const {db,env}=setup();
	try {
		const orderId='corepay-discount-order';
		const paymentId='1'.repeat(32);
		db.prepare('INSERT INTO corepay_one_time_order (id,userId,redirectionId,months,periodDays,amountCents,paymentId,createdAt) VALUES (?,?,?,?,?,?,?,?)').run(orderId,'owner','alias',12,30,10000,paymentId,0);
		const webhook=amount=>new Request('https://onion.email/api/payments/corepay/webhook',{method:'POST',body:JSON.stringify({status:'completed',paymentId,transactionId:'transaction-123',amount,currency:'USD',addressTo:ids[0],customData:{intentId:orderId}})});
		assert.equal((await context.handleCorepayWebhook(webhook('99'),env)).status,400);
		assert.equal(db.prepare("SELECT expiresAt FROM email_redirection WHERE id='alias'").get().expiresAt,0);
		assert.equal((await context.handleCorepayWebhook(webhook('100'),env)).status,200);
		const alias=db.prepare("SELECT expiresAt FROM email_redirection WHERE id='alias'").get();
		assert.ok(alias.expiresAt>=Math.floor(Date.now()/1000)+360*86400-5);
	} finally {db.close();}
});

test('checkout does not reserve a name; first verified payment claims it and the other paid order can choose again', async () => {
	const {db,env}=setup();
	try {
		const notices=[];
		env.EMAIL={send:async notice=>{notices.push(notice);}};
		// A pending CorePass suggestion has not been approved for account notices.
		db.exec("INSERT INTO account_notification (userId,email,dismissed,updatedAt) VALUES ('owner','suggested@example.com',0,unixepoch())");
		db.exec("INSERT INTO user (id,name,email,createdAt,updatedAt) VALUES ('other','Other','other@example.com',0,0)");
		const form={sourceAddress:'winner@onion.email',destinationAddress:'inbox@example.com',preservePlus:true,whitelistMode:'default',whitelistId:null,requireSignature:false};
		const request=()=>new Request('https://onion.email/api/alias-purchases',{method:'POST',body:JSON.stringify({form,provider:'coreport',periods:12})});
		const first=await context.createAliasPurchase(request(),'owner',env);
		const second=await context.createAliasPurchase(request(),'other',env);
		assert.equal(first.status,201);
		assert.equal(second.status,201);
		assert.equal(db.prepare("SELECT COUNT(*) AS count FROM email_redirection WHERE sourceAddress='winner@onion.email'").get().count,0);
		const firstResult=await first.json();
		assert.equal(new URL(firstResult.checkoutUrl).searchParams.get('rd'),'https://onion.email/account/order?billing=success');
		const firstId=firstResult.purchaseId;
		const secondId=(await second.json()).purchaseId;
		const webhook=(id,transactionId)=>new Request('https://onion.email/api/payments/coreport/webhook',{method:'POST',body:JSON.stringify({event:'payment.completed',transactionId,netAmount:'100',paidCurrency:'USDX',amountStatus:'full',paidOut:true,receiverCoreId:ids[0],customData:{paymentOrderId:id}})});
		assert.equal((await context.handleCoreportWebhook(webhook(secondId,'paid-second'),env)).status,200);
		assert.equal(db.prepare("SELECT userId FROM email_redirection WHERE sourceAddress='winner@onion.email'").get().userId,'other');
		assert.equal((await context.handleCoreportWebhook(webhook(firstId,'paid-first'),env)).status,200);
		assert.equal(db.prepare('SELECT status FROM alias_purchase WHERE id=?').get(firstId).status,'address_taken');
		assert.equal(notices.length,1);
		assert.equal(notices[0].to,'inbox@example.com');
		assert.equal((await context.handleCoreportWebhook(webhook(firstId,'paid-first'),env)).status,200);
		assert.equal(notices.length,1);
		const claim=new Request(`https://onion.email/api/alias-purchases/${firstId}/claim`,{method:'POST',body:JSON.stringify({sourceAddress:'replacement@onion.email'})});
		assert.equal((await context.claimAliasPurchase(claim,'owner',firstId,env)).status,200);
		const replacement=db.prepare("SELECT userId,preservePlus,expiresAt FROM email_redirection WHERE sourceAddress='replacement@onion.email'").get();
		assert.equal(replacement.userId,'owner');
		assert.equal(replacement.preservePlus,1);
		assert.ok(replacement.expiresAt>Math.floor(Date.now()/1000)+359*86400);
	} finally {db.close();}
});

test('CorePay checkout stores a payment order without creating an alias', async () => {
	const {db,env}=setup();
	const previousFetch=context.fetch;
	context.fetch=async link=>{
		const requested=new URL(link);
		assert.equal(requested.searchParams.get('amount'),'100');
		const target=new URL('https://app.ping.exchange/pay');
		for(const key of ['currency','amount','digitize'])target.searchParams.set(key,requested.searchParams.get(key));
		target.searchParams.set('address',ids[0]);
		target.searchParams.set('payment-id','5'.repeat(32));
		return new Response(null,{status:302,headers:{Location:target.href}});
	};
	try {
		const form={sourceAddress:'corepay-checkout@onion.email',destinationAddress:'inbox@example.com',preservePlus:true,whitelistMode:'default',requireSignature:false};
		const request=new Request('https://onion.email/api/alias-purchases',{method:'POST',body:JSON.stringify({form,provider:'corepay_once',periods:12})});
		const response=await context.createAliasPurchase(request,'owner',env);
		assert.equal(response.status,201);
		const {purchaseId}=await response.json();
		assert.equal(db.prepare('SELECT amountCents FROM alias_purchase WHERE id=?').get(purchaseId).amountCents,10000);
		assert.equal(db.prepare("SELECT COUNT(*) AS count FROM email_redirection WHERE sourceAddress='corepay-checkout@onion.email'").get().count,0);
	} finally {context.fetch=previousFetch;db.close();}
});

test('a new recurring purchase creates its alias on the first payment and later renewals extend it', async () => {
	const {db,env}=setup();
	try {
		const id='new-recurring';
		const paymentId='2'.repeat(32);
		db.prepare(`INSERT INTO alias_purchase (id,userId,sourceAddress,destinationAddress,preservePlus,whitelistMode,requireSignature,provider,periods,amountCents,paymentId,checkoutUrl,createdAt)
			VALUES (?,?,?,?,?,'default',0,'corepay_recurring',1,1000,?,?,0)`).run(id,'owner','recurring@onion.email','inbox@example.com',1,paymentId,'https://app.ping.exchange/pay');
		const webhook=transactionId=>new Request('https://onion.email/api/payments/corepay/webhook',{method:'POST',body:JSON.stringify({status:'completed',paymentId,transactionId,amount:'10',currency:'USD',addressTo:ids[0],rc:'30d',customData:{intentId:id}})});
		assert.equal(db.prepare("SELECT COUNT(*) AS count FROM email_redirection WHERE sourceAddress='recurring@onion.email'").get().count,0);
		assert.equal((await context.handleCorepayWebhook(webhook('first-recurring'),env)).status,200);
		const first=db.prepare("SELECT id,expiresAt FROM email_redirection WHERE sourceAddress='recurring@onion.email'").get();
		assert.equal(db.prepare('SELECT status FROM alias_subscription WHERE redirectionId=?').get(first.id).status,'active');
		assert.equal((await context.handleCorepayWebhook(webhook('second-recurring'),env)).status,200);
		assert.equal(db.prepare('SELECT expiresAt FROM email_redirection WHERE id=?').get(first.id).expiresAt,first.expiresAt+30*86400);
	} finally {db.close();}
});

test('a new CorePay one-time purchase waits for its discounted verified payment', async () => {
	const {db,env}=setup();
	try {
		const id='new-corepay-once';
		const paymentId='3'.repeat(32);
		db.prepare(`INSERT INTO alias_purchase (id,userId,sourceAddress,destinationAddress,preservePlus,whitelistMode,requireSignature,provider,periods,amountCents,paymentId,checkoutUrl,createdAt)
			VALUES (?,?,?,?,?,'default',0,'corepay_once',12,10000,?,?,0)`).run(id,'owner','corepay-new@onion.email','inbox@example.com',1,paymentId,'https://app.ping.exchange/pay');
		const webhook=amount=>new Request('https://onion.email/api/payments/corepay/webhook',{method:'POST',body:JSON.stringify({status:'completed',paymentId,transactionId:'new-once-transaction',amount,currency:'USD',addressTo:ids[0],customData:{intentId:id}})});
		assert.equal(db.prepare("SELECT COUNT(*) AS count FROM email_redirection WHERE sourceAddress='corepay-new@onion.email'").get().count,0);
		assert.equal((await context.handleCorepayWebhook(webhook('99'),env)).status,400);
		assert.equal((await context.handleCorepayWebhook(webhook('100'),env)).status,200);
		assert.ok(db.prepare("SELECT expiresAt FROM email_redirection WHERE sourceAddress='corepay-new@onion.email'").get().expiresAt>Math.floor(Date.now()/1000)+359*86400);
	} finally {db.close();}
});

test('recurring payments received before a replacement address are credited once', async () => {
	const {db,env}=setup();
	try {
		const id='recurring-conflict';
		const paymentId='4'.repeat(32);
		db.exec("INSERT INTO email_redirection (id,userId,sourceAddress,destinationAddress,createdAt,updatedAt) VALUES ('taken','owner','taken@onion.email','inbox@example.com',0,0)");
		db.prepare(`INSERT INTO alias_purchase (id,userId,sourceAddress,destinationAddress,preservePlus,whitelistMode,requireSignature,provider,periods,amountCents,paymentId,checkoutUrl,createdAt)
			VALUES (?,?,?,?,?,'default',0,'corepay_recurring',1,1000,?,?,0)`).run(id,'owner','taken@onion.email','inbox@example.com',1,paymentId,'https://app.ping.exchange/pay');
		const webhook=transactionId=>new Request('https://onion.email/api/payments/corepay/webhook',{method:'POST',body:JSON.stringify({status:'completed',paymentId,transactionId,amount:'10',currency:'USD',addressTo:ids[0],rc:'30d',customData:{intentId:id}})});
		assert.equal((await context.handleCorepayWebhook(webhook('conflict-first'),env)).status,200);
		assert.equal(db.prepare('SELECT status FROM alias_purchase WHERE id=?').get(id).status,'address_taken');
		assert.equal((await context.handleCorepayWebhook(webhook('conflict-second'),env)).status,200);
		const claim=new Request(`https://onion.email/api/alias-purchases/${id}/claim`,{method:'POST',body:JSON.stringify({sourceAddress:'claimed@onion.email'})});
		assert.equal((await context.claimAliasPurchase(claim,'owner',id,env)).status,200);
		const alias=db.prepare("SELECT id,expiresAt FROM email_redirection WHERE sourceAddress='claimed@onion.email'").get();
		assert.ok(alias.expiresAt>=Math.floor(Date.now()/1000)+60*86400-5);
		assert.equal((await context.handleCorepayWebhook(webhook('conflict-second'),env)).status,200);
		assert.equal(db.prepare('SELECT expiresAt FROM email_redirection WHERE id=?').get(alias.id).expiresAt,alias.expiresAt);
	} finally {db.close();}
});

const source = readFileSync(new URL('../worker/index.ts', import.meta.url), 'utf8').replace(/^import .*;$/gm, '').replace('export default {', 'const worker = {');
const context = vm.createContext({Response, Request, crypto, URL, Error, DestinationVerificationError, destinationStatus, normalizeReferrals, mergeReferrals, corepayCheckoutUrl, coreportCheckoutUrl, coreportSettlementMatches, addPaidPeriods, oneTimePriceCents, paidAmountMatches, PRICE_PER_PERIOD_CENTS, COREPORT_BASE_URL: 'https://coreport.net', COREPAY_BASE_URL:'https://corepay.money', paymentSettings: () => ({coreport:true,corepay:true}), verifyCoreportSignature: async()=>true, verifyCorepaySignature:async()=>true});
vm.runInContext(transformSync(source, {loader:'ts'}).code, context);

function setup() {
	const db = new DatabaseSync(':memory:');
	db.exec('PRAGMA foreign_keys = ON');
	for (const name of ['0001_portal_initial.sql','0002_named_whitelists.sql','0003_notifications_and_whitelist_rules.sql','0004_account_referrals.sql','0005_alias_lifecycle.sql','0006_thirty_day_billing.sql','0007_pending_alias_payment.sql','0008_alias_purchase.sql']) db.exec(readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8'));
	db.exec("INSERT INTO user (id,name,email,createdAt,updatedAt) VALUES ('owner','Owner','owner@example.com',0,0)");
	db.exec("INSERT INTO email_redirection (id,userId,sourceAddress,destinationAddress,createdAt,updatedAt) VALUES ('alias','owner','alias@onion.email','private@example.com',0,0)");
	const env = {COREPORT_MERCHANT_CORE_ID:ids[0], COREPAY_MERCHANT_CORE_ID:ids[0], DB:{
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
