import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import vm from 'node:vm';
import {RE2JS} from 're2js';
import {transformSync} from 'esbuild';
import {GRACE_SECONDS, RETENTION_SECONDS} from '../worker/billing.ts';
import {retainCoreIdOnly} from '../worker/corepass.ts';

// Exercise the actual API functions and SQL against an isolated SQLite database.
const source = readFileSync(new URL('../worker/index.ts', import.meta.url), 'utf8').replace(/^import .*;$/gm, '');
const code = transformSync(source.replace('export default {', 'const worker = {'), {loader: 'ts'}).code;
const context = vm.createContext({Response, Request, crypto, URL, RE2JS, Error, GRACE_SECONDS, RETENTION_SECONDS, COREPORT_BASE_URL:'https://coreport.net', PRICE_PER_PERIOD_CENTS:1000, oneTimePriceCents:periods=>periods*1000, coreportCheckoutUrl:()=> 'https://coreport.net/link', paymentSettings: () => ({stripe: true, corepay: true, coreport: true, gatepay: true}), DestinationVerificationError: class DestinationVerificationError extends Error {}, destinationStatus: async () => 'disabled', destinationStatuses: async (_env, emails) => Object.fromEntries(emails.map(email => [email, 'disabled']))});
const validatorSource = readFileSync(new URL('../src/lib/whitelist-regex.ts', import.meta.url), 'utf8').replace(/^import .*;$/gm, '').replace(/^export /gm, '');
vm.runInContext(transformSync(validatorSource, {loader: 'ts'}).code, context);
vm.runInContext(code, context);

function setup() {
	const db = new DatabaseSync(':memory:');
	db.exec('PRAGMA foreign_keys = ON');
	db.exec(readFileSync(new URL('../migrations/0001_portal_initial.sql', import.meta.url), 'utf8'));
	db.exec(readFileSync(new URL('../migrations/0002_named_whitelists.sql', import.meta.url), 'utf8'));
	db.exec(readFileSync(new URL('../migrations/0003_notifications_and_whitelist_rules.sql', import.meta.url), 'utf8'));
	db.exec(readFileSync(new URL('../migrations/0004_account_referrals.sql', import.meta.url), 'utf8'));
	db.exec(readFileSync(new URL('../migrations/0005_alias_lifecycle.sql', import.meta.url), 'utf8'));
	db.exec(readFileSync(new URL('../migrations/0006_thirty_day_billing.sql', import.meta.url), 'utf8'));
	db.exec(readFileSync(new URL('../migrations/0007_pending_alias_payment.sql', import.meta.url), 'utf8'));
	db.exec(readFileSync(new URL('../migrations/0008_alias_purchase.sql', import.meta.url), 'utf8'));
	db.exec(readFileSync(new URL('../migrations/0009_destination_verification.sql', import.meta.url), 'utf8'));
	db.exec(readFileSync(new URL('../migrations/0010_subaddress_routes.sql', import.meta.url), 'utf8'));
	db.exec("INSERT INTO user (id, name, email, createdAt, updatedAt) VALUES ('owner', 'Owner', 'owner@example.com', 0, 0)");
	db.exec("INSERT INTO sender_whitelist (id, userId, name, createdAt) VALUES ('list-owner', 'owner', 'main', 0)");
	db.exec("INSERT INTO email_redirection (id, userId, sourceAddress, destinationAddress, createdAt, updatedAt) VALUES ('existing', 'owner', 'existing@onion.email', 'private@example.com', 0, 0)");
	const env = {COREPORT_MERCHANT_CORE_ID:'CB147899FE017F4F5EB97D5E1E25A06E2F12DCB9EE01',DB: {
		async batch(statements) {return Promise.all(statements.map(statement => statement.run()));},
		prepare(sql) {return {bind(...args) {return {
			async run() {return {meta: {changes: Number(db.prepare(sql).run(...args).changes)}};},
			async first() {return db.prepare(sql).get(...args) ?? null;},
			async all() {return {results: db.prepare(sql).all(...args)};},
		};}};},
	}};
	return {db, env};
}
const request = (body) => new Request('https://onion.email/api/redirections', {method: 'POST', body: JSON.stringify({sourceAddress: 'test@onion.email', destinationAddress: 'private@example.com', ...body})});
const purchaseRequest = (body) => new Request('https://onion.email/api/alias-purchases', {method:'POST',body:JSON.stringify({form:{sourceAddress:'test@onion.email',destinationAddress:'private@example.com',whitelistMode:'default',...body},provider:'coreport',periods:1})});

test('reserved sample, pronoun, and service addresses cannot be created or assigned by edit', async () => {
	const {db, env} = setup();
	try {
		for (const localPart of ['extension', 'alice', 'bob', 'example', 'null', 'dev', 'notifications', 'Notifications', 'you', 'your', 'yours', 'me', 'my', 'mine', 'we', 'us', 'our', 'ours', 'they', 'them', 'their', 'theirs', 'he', 'him', 'his', 'she', 'her', 'hers', 'it', 'its', 'i', 'anyone', 'everyone', 'someone', 'nobody', 'name', 'username']) {
			const sourceAddress = `${localPart}@onion.email`;
			const created = await context.createAliasPurchase(purchaseRequest({sourceAddress}), 'owner', env);
			assert.equal(created.status, 400, sourceAddress);
			assert.match((await created.json()).error, /reserved/);
			const edited = await context.updateRedirection(request({sourceAddress}), 'owner', 'existing', env);
			assert.equal(edited.status, 400, sourceAddress);
			assert.match((await edited.json()).error, /reserved/);
		}
		assert.equal(db.prepare("SELECT sourceAddress FROM email_redirection WHERE id = 'existing'").get().sourceAddress, 'existing@onion.email');
	} finally {db.close();}
});

test('a manually assigned reserved alias can be edited without changing its address', async () => {
	const {db, env} = setup();
	try {
		db.exec("INSERT INTO email_redirection (id, userId, sourceAddress, destinationAddress, createdAt, updatedAt) VALUES ('manual-reserved', 'owner', 'null@onion.email', 'private@example.com', 0, 0)");
		const edited = await context.updateRedirection(request({sourceAddress: 'null@onion.email', whitelistMode: 'off', preservePlus: true}), 'owner', 'manual-reserved', env);
		assert.equal(edited.status, 200);
		assert.equal(db.prepare("SELECT whitelistMode FROM email_redirection WHERE id = 'manual-reserved'").get().whitelistMode, 'off');
		assert.equal((await context.updateRedirection(request({sourceAddress: 'admin@onion.email'}), 'owner', 'manual-reserved', env)).status, 400);
		assert.equal(db.prepare("SELECT sourceAddress FROM email_redirection WHERE id = 'manual-reserved'").get().sourceAddress, 'null@onion.email');
	} finally {db.close();}
});

test('existing reserved aliases cannot start a payment order', async () => {
	const {db, env} = setup();
	try {
		db.exec("INSERT INTO email_redirection (id, userId, sourceAddress, destinationAddress, createdAt, updatedAt) VALUES ('reserved', 'owner', 'notifications@onion.email', 'private@example.com', 0, 0)");
		const orderRequest = () => new Request('https://onion.email/account', {method: 'POST', body: JSON.stringify({months: 1})});
		for (const response of [
			await context.createSubscriptionCheckout(orderRequest(), {id: 'owner', email: 'owner@example.com'}, 'reserved', env),
			await context.createCorepaySubscription(orderRequest(), 'owner', 'reserved', env),
			await context.createOneTimePayment(orderRequest(), 'owner', 'reserved', env),
			await context.createGatePayPayment(orderRequest(), 'owner', 'reserved', env),
		]) {
			assert.equal(response.status, 400);
			assert.match((await response.json()).error, /reserved.*cannot be ordered/);
		}
		assert.equal(db.prepare('SELECT COUNT(*) AS count FROM redirection_payment').get().count, 0);
		assert.equal(db.prepare('SELECT COUNT(*) AS count FROM alias_subscription').get().count, 0);
		const listed = await (await context.listRedirections('owner', env)).json();
		assert.equal(listed.redirections.find((item) => item.id === 'reserved').orderable, false);
		assert.equal(listed.redirections.find((item) => item.id === 'existing').orderable, true);
	} finally {db.close();}
});

test('new paid orders keep the default whitelist and + addressing without creating an alias', async () => {
	const {db, env} = setup();
	try {
		assert.equal(db.prepare('SELECT allowWhitelist FROM email_redirection').get().allowWhitelist, 1);
		const response = await context.createAliasPurchase(purchaseRequest({}), 'owner', env);
		assert.equal(response.status, 201);
		const created=(await response.json()).purchaseId;
		const settings=db.prepare('SELECT whitelistMode,preservePlus FROM alias_purchase WHERE id=?').get(created);
		assert.equal(settings.whitelistMode,'default');
		assert.equal(settings.preservePlus,1);
		assert.equal(db.prepare("SELECT COUNT(*) AS count FROM email_redirection WHERE sourceAddress='test@onion.email'").get().count,0);
		const listed = await (await context.listRedirections('owner', env)).json();
		assert.equal(listed.redirections.some(row=>row.sourceAddress==='test@onion.email'),false);
		assert.ok(listed.redirections.every(row => row.allowWhitelist === true));
	} finally {db.close();}
});

test('multiple unpaid orders can choose the same address without holding it', async () => {
	const {db,env}=setup();
	try {
		assert.equal((await context.createAliasPurchase(purchaseRequest({}),'owner',env)).status,201);
		assert.equal((await context.createAliasPurchase(purchaseRequest({}),'owner',env)).status,201);
		assert.equal(db.prepare("SELECT COUNT(*) AS count FROM alias_purchase WHERE sourceAddress='test@onion.email'").get().count,2);
		assert.equal(db.prepare("SELECT COUNT(*) AS count FROM email_redirection WHERE sourceAddress='test@onion.email'").get().count,0);
	} finally {db.close();}
});

test('signature preference defaults off, round-trips, and is owner scoped', async () => {
	const {db, env} = setup();
	try {
		assert.equal(db.prepare("SELECT requireSignature FROM email_redirection WHERE id = 'existing'").get().requireSignature, 0);
		const created = await (await context.createAliasPurchase(purchaseRequest({}), 'owner', env)).json();
		const id = 'existing';
		const edit = body => request({sourceAddress:'existing@onion.email',...body});
		assert.equal(db.prepare('SELECT requireSignature FROM alias_purchase WHERE id=?').get(created.purchaseId).requireSignature,0);
		assert.equal((await context.updateRedirection(request({requireSignature:true}),'owner',created.purchaseId,env)).status,404);
		assert.equal((await (await context.updateRedirection(edit({requireSignature: true}), 'owner', id, env)).json()).redirection.requireSignature, true);
		assert.equal((await (await context.updateRedirection(edit({}), 'owner', id, env)).json()).redirection.requireSignature, true);
		assert.equal((await context.updateRedirection(edit({requireSignature: false}), 'other', id, env)).status, 404);
		assert.equal((await (await context.updateRedirection(edit({requireSignature: false}), 'owner', id, env)).json()).redirection.requireSignature, false);
		assert.equal((await (await context.listRedirections('owner', env)).json()).redirections.find(row => row.id === id).requireSignature, false);
		for (const requireSignature of ['true', 1, null]) {
			assert.equal((await context.createAliasPurchase(purchaseRequest({requireSignature}), 'owner', env)).status, 400);
			assert.equal((await context.updateRedirection(edit({requireSignature}), 'owner', id, env)).status, 400);
		}
	} finally {db.close();}
});

test('preference round-trips, omission preserves disabled, and ownership is enforced', async () => {
	const {db, env} = setup();
	try {
		const created = await (await context.createAliasPurchase(purchaseRequest({whitelistMode:'off'}), 'owner', env)).json();
		const id = 'existing';
		const edit = body => request({sourceAddress:'existing@onion.email',...body});
		assert.equal(db.prepare('SELECT whitelistMode FROM alias_purchase WHERE id=?').get(created.purchaseId).whitelistMode,'off');
		assert.equal((await context.updateRedirection(request({}), 'owner', created.purchaseId, env)).status,404);
		const unchanged = await (await context.updateRedirection(edit({allowWhitelist:false}), 'owner', id, env)).json();
		assert.equal(unchanged.redirection.allowWhitelist, false);
		assert.equal((await context.updateRedirection(edit({allowWhitelist: true}), 'other', id, env)).status, 404);
		assert.equal(db.prepare('SELECT allowWhitelist FROM email_redirection WHERE id = ?').get(id).allowWhitelist, 0);
		const enabled = await (await context.updateRedirection(edit({allowWhitelist: true}), 'owner', id, env)).json();
		assert.equal(enabled.redirection.allowWhitelist, true);
		const disabled = await (await context.updateRedirection(edit({allowWhitelist: false}), 'owner', id, env)).json();
		assert.equal(disabled.redirection.allowWhitelist, false);
	} finally {db.close();}
});

test('invalid preference types are rejected on create and update', async () => {
	const {db, env} = setup();
	try {
		for (const allowWhitelist of ['false', 0, null, {}]) {
			assert.equal((await context.createAliasPurchase(purchaseRequest({whitelistMode:allowWhitelist}), 'owner', env)).status, 400);
			assert.equal((await context.updateRedirection(request({allowWhitelist}), 'owner', 'existing', env)).status, 400);
		}
	} finally {db.close();}
});

const entryRequest = body => new Request('https://onion.email/api/whitelists/list-owner/entries', {method: 'POST', body: JSON.stringify(body)});

test('all three modes round-trip and invalid modes are rejected', async () => {
	const {db, env} = setup();
	try {
		for (const whitelistMode of ['default', 'off', 'custom']) {
			const response = await context.updateRedirection(request({whitelistMode,whitelistId:whitelistMode==='custom'?'list-owner':null}), 'owner', 'existing', env);
			assert.equal(response.status, 200);
			assert.equal((await response.json()).redirection.whitelistMode, whitelistMode);
		}
		const response = await context.updateRedirection(request({}), 'owner', 'existing', env);
		const {redirection} = await response.json();
		assert.equal(redirection.whitelistMode, 'custom');
		assert.equal(redirection.whitelistId, 'list-owner');
		assert.equal((await context.createAliasPurchase(purchaseRequest({whitelistMode:'custom',whitelistId:'other-list'}), 'owner', env)).status, 400);
		for (const whitelistMode of ['invalid', null, ['custom']]) assert.equal((await context.createAliasPurchase(purchaseRequest({whitelistMode}), 'owner', env)).status, 400);
	} finally {db.close();}
});

test('custom entries are normalized, deduplicated and isolated by user', async () => {
	const {db, env} = setup();
	try {
		db.exec("INSERT INTO user (id, name, email, createdAt, updatedAt) VALUES ('other', 'Other', 'other@example.com', 0, 0)");
		db.exec("INSERT INTO sender_whitelist (id, userId, name, createdAt) VALUES ('list-other', 'other', 'main', 0)");
		const response = await context.addWhitelistEntry(entryRequest({kind: 'email', value: ' Codes@Example.com '}), 'owner', 'list-owner', env);
		assert.equal(response.status, 201);
		const {entry} = await response.json();
		assert.equal(entry.value, 'codes@example.com');
		assert.equal((await context.addWhitelistEntry(entryRequest({kind: 'email', value: 'codes@example.com'}), 'owner', 'list-owner', env)).status, 409);
		assert.equal((await context.listWhitelistEntries('other', 'list-owner', env)).status, 404);
		assert.equal((await context.deleteWhitelistEntry('other', 'list-owner', entry.id, env)).status, 404);
		assert.equal((await (await context.listWhitelistEntries('owner', 'list-owner', env)).json()).entries.length, 1);
		assert.equal((await context.deleteWhitelistEntry('owner', 'list-owner', entry.id, env)).status, 204);
		assert.equal((await (await context.listWhitelistEntries('owner', 'list-owner', env)).json()).entries.length, 0);
	} finally {db.close();}
});

test('validates email addresses and regex syntax without an example address', async () => {
	const {db, env} = setup();
	try {
		const response = await context.addWhitelistEntry(entryRequest({kind: 'regex', value: String.raw`/noreply\+[a-f0-9]+@am\.atlassian\.com/i`}), 'owner', 'list-owner', env);
		assert.equal(response.status, 201);
		const {entry} = await response.json();
		assert.equal(entry.value, String.raw`noreply\+[a-f0-9]+@am\.atlassian\.com`);
		for (const body of [
			{kind: 'email', value: 'not-an-email'},
			{kind: 'email', value: '.codes@example.com'},
			{kind: 'email', value: 'a..b@example.com'},
			{kind: ['email'], value: 'codes@example.com'},
			{kind: 'regex', value: '.*'},
			{kind: 'regex', value: '[@example.com'},
			{kind: 'regex', value: '(?=codes)codes@example.com'},
			{kind: 'regex', value: '/codes@example.com/g'},
			{kind: 'regex', value: 'a{300}@example.com'},
			{kind: 'regex', value: 'codes\n@example.com'},
		]) assert.equal((await context.addWhitelistEntry(entryRequest(body), 'owner', 'list-owner', env)).status, 400, JSON.stringify(body));
	} finally {db.close();}
});

test('database enforces 100 entries per list and removal frees a slot', async () => {
	const {db, env} = setup();
	try {
		db.exec("INSERT INTO user (id, name, email, createdAt, updatedAt) VALUES ('other', 'Other', 'other@example.com', 0, 0)");
		for (let i = 0; i < 100; i++) assert.equal((await context.addWhitelistEntry(entryRequest({kind: 'email', value: `code${i}@example.com`}), 'owner', 'list-owner', env)).status, 201);
		assert.equal((await context.addWhitelistEntry(entryRequest({kind: 'email', value: 'overflow@example.com'}), 'owner', 'list-owner', env)).status, 409);
		assert.throws(()=>db.prepare("INSERT INTO sender_whitelist_entry VALUES ('bypass', 'list-owner', 'owner', 'email', 'direct@example.com', 0)").run(), /WHITELIST_LIMIT/);
		const id = db.prepare('SELECT id FROM sender_whitelist_entry WHERE userId = ? LIMIT 1').get('owner').id;
		await context.deleteWhitelistEntry('owner', 'list-owner', id, env);
		assert.equal((await context.addWhitelistEntry(entryRequest({kind: 'email', value: 'new@example.com'}), 'owner', 'list-owner', env)).status, 201);
	} finally {db.close();}
});

test('limits each account to 10 lists and each list to 10 regex patterns', async () => {
	const {db,env}=setup();
	try {
		const listRequest=name=>new Request('https://onion.email/api/whitelists',{method:'POST',body:JSON.stringify({name})});
		for(let i=1;i<10;i++) assert.equal((await context.createWhitelist(listRequest(`list_${String.fromCharCode(97+i)}`),'owner',env)).status,201);
		assert.equal((await context.createWhitelist(listRequest('overflow'),'owner',env)).status,409);
		assert.throws(()=>db.prepare("INSERT INTO sender_whitelist VALUES ('extra','owner','extra',0)").run(),/WHITELIST_LIST_LIMIT/);
		for(let i=0;i<10;i++) assert.equal((await context.addWhitelistEntry(entryRequest({kind:'regex',value:`codes${i}@example.com`}), 'owner','list-owner',env)).status,201);
		assert.equal((await context.addWhitelistEntry(entryRequest({kind:'regex',value:'overflow@example.com'}), 'owner','list-owner',env)).status,409);
		assert.throws(()=>db.prepare("INSERT INTO sender_whitelist_entry VALUES ('extra','list-owner','owner','regex','extra@example.com',0)").run(),/WHITELIST_REGEX_LIMIT/);
		assert.equal((await context.addWhitelistEntry(entryRequest({kind:'regex',value:'overflow@example.com'}), 'owner',db.prepare("SELECT id FROM sender_whitelist WHERE name = 'list_b'").get().id,env)).status,201);
	} finally {db.close();}
});

test('whitelist names use only lowercase letters, underscores and hyphens up to 16 characters', async () => {
	const {db,env}=setup();
	try {
		const make=name=>new Request('https://onion.email/api/whitelists',{method:'POST',body:JSON.stringify({name})});
		for(const name of ['with space','Upper','digits1','too_long_for_a_name','']) assert.equal((await context.createWhitelist(make(name),'owner',env)).status,400,name);
		assert.equal((await context.createWhitelist(make('work_senders'),'owner',env)).status,201);
		assert.equal((await context.updateWhitelist(make('bad name'),'owner','list-owner',env)).status,400);
		assert.throws(()=>db.prepare("INSERT INTO sender_whitelist VALUES ('bad','owner','bad name',0)").run(),/WHITELIST_NAME_INVALID/);
	} finally {db.close();}
});

test('selected whitelist must belong to the alias owner and cannot be deleted while in use', async () => {
	const {db,env}=setup();
	try {
		db.exec("INSERT INTO user (id,name,email,createdAt,updatedAt) VALUES ('other','Other','other@example.com',0,0)");
		db.exec("INSERT INTO sender_whitelist (id,userId,name,createdAt) VALUES ('other-list','other','other',0)");
		assert.equal((await context.updateRedirection(request({whitelistMode:'custom',whitelistId:'other-list'}),'owner','existing',env)).status,400);
		assert.equal((await context.updateRedirection(request({whitelistMode:'custom',whitelistId:'list-owner'}),'owner','existing',env)).status,200);
		assert.equal((await context.deleteWhitelist('owner','list-owner',env)).status,409);
		assert.equal((await context.updateRedirection(request({whitelistMode:'default'}),'owner','existing',env)).status,200);
		assert.equal((await context.deleteWhitelist('owner','list-owner',env)).status,204);
	} finally {db.close();}
});

test('removing a whitelist also removes its sender entries', async () => {
	const {db,env}=setup();
	try {
		assert.equal((await context.addWhitelistEntry(entryRequest({kind:'email',value:'codes@example.com'}),'owner','list-owner',env)).status,201);
		assert.equal((await context.deleteWhitelist('owner','list-owner',env)).status,204);
		assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sender_whitelist_entry WHERE userId='owner'").get().count,0);
	} finally {db.close();}
});

function pendingRegistration(db, providedTill = null) {
	db.exec("UPDATE user SET isAnonymous = 1 WHERE id = 'owner'");
	db.prepare("INSERT INTO corepass_profile (id, userId, coreId, o18y, o21y, kyc, providedTill) VALUES ('profile', 'owner', 'CB01EXAMPLE', 0, 0, 0, ?)").run(providedTill);
}

for (const choice of [{email: 'edited@example.com'}, {skip: true}]) {
	test(`registration suggests a private, unsaved address until ${choice.skip ? 'skip' : 'save'}`, async () => {
		const {db, env} = setup();
		try {
			pendingRegistration(db);
			const suggestedEmail = 'primary+news@example.com';
			await retainCoreIdOnly(env.DB, 'owner', suggestedEmail);
			const read = async (id, prompt) => (await context.getNotificationEmail(id, env, prompt)).json();
			assert.deepEqual(await read('owner', true), {email: null, prompted: false, suggestedEmail});
			assert.deepEqual(await read('owner', false), {email: null, prompted: false});
			assert.deepEqual(await read('another-user', true), {email: null, prompted: false});
			const profile = () => ({...db.prepare("SELECT email, dismissed FROM account_notification WHERE userId = 'owner'").get()});
			assert.deepEqual(profile(), {email: suggestedEmail, dismissed: 0});
			assert.equal(db.prepare("SELECT email FROM user WHERE id = 'owner'").get().email, 'owner@corepass.onion.email');

			const request = new Request('https://onion.email/api/notification-email', {method: 'PUT', body: JSON.stringify(choice)});
			assert.equal((await context.setNotificationEmail(request, 'owner', env)).status, 200);
			assert.deepEqual(profile(), {email: choice.email ?? null, dismissed: 1});
			await retainCoreIdOnly(env.DB, 'owner', 'later@example.com');
			assert.deepEqual(await read('owner', true), {email: choice.email ?? null, prompted: true});
		} finally {db.close();}
	});
}

test('expired CorePass data cannot prefill the notification form', async () => {
	const {db, env} = setup();
	try {
		pendingRegistration(db, Math.floor(Date.now() / 1000) - 1);
		await retainCoreIdOnly(env.DB, 'owner', 'shared@example.com');
		assert.equal(db.prepare('SELECT * FROM account_notification').get(), undefined);
	} finally {db.close();}
});

test('only unconfirmed suggestions expire when registration is abandoned', async () => {
	const {db, env} = setup();
	try {
		pendingRegistration(db);
		await retainCoreIdOnly(env.DB, 'owner', 'shared@example.com');
		db.exec("UPDATE account_notification SET updatedAt = unixepoch() - 601");
		db.exec("INSERT INTO user (id,name,email,createdAt,updatedAt) VALUES ('other','Other','other@example.com',0,0)");
		db.exec("INSERT INTO account_notification (userId,email,dismissed,updatedAt) VALUES ('other','saved@example.com',1,0)");
		assert.deepEqual(await (await context.getNotificationEmail('owner', env, true)).json(), {email: null, prompted: false});
		await vm.runInContext('worker', context).scheduled({scheduledTime: Date.now()}, env);
		assert.deepEqual(db.prepare('SELECT email FROM account_notification').all().map(row => row.email), ['saved@example.com']);
	} finally {db.close();}
});

test('notification email can be set, skipped, changed, and removed', async () => {
	const {db,env}=setup();
	try {
		const make=body=>new Request('https://onion.email/api/notification-email',{method:'PUT',body:JSON.stringify(body)});
		assert.deepEqual(JSON.parse(JSON.stringify(await (await context.getNotificationEmail('owner',env)).json())),{email:null,prompted:false});
		assert.equal((await context.setNotificationEmail(make({email:'invalid'}),'owner',env)).status,400);
		assert.equal((await context.setNotificationEmail(make({email:'You@Example.com'}),'owner',env)).status,200);
		assert.equal((await (await context.getNotificationEmail('owner',env)).json()).email,'you@example.com');
		assert.equal((await context.setNotificationEmail(make({skip:true}),'owner',env)).status,200);
		assert.equal((await (await context.getNotificationEmail('owner',env)).json()).email,null);
		assert.equal((await context.setNotificationEmail(make({email:'new@example.com'}),'owner',env)).status,200);
		assert.equal((await context.deleteNotificationEmail('owner',env)).status,204);
		assert.equal((await (await context.getNotificationEmail('owner',env)).json()).prompted,true);
	} finally {db.close();}
});

test('expired unpaid aliases and their unused sender lists are removed after retention', async () => {
	const {db,env}=setup();
	try {
		const now=Math.floor(Date.now()/1000);
		db.prepare("UPDATE email_redirection SET whitelistMode='custom',whitelistId='list-owner',createdAt=?,expiresAt=? WHERE id='existing'").run(now-10*86400,now-15*86400);
		assert.equal((await context.addWhitelistEntry(entryRequest({kind:'email',value:'codes@example.com'}),'owner','list-owner',env)).status,201);
		await context.deleteExpiredAliases(env,now);
		assert.equal(db.prepare("SELECT COUNT(*) AS count FROM email_redirection WHERE id='existing'").get().count,0);
		assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sender_whitelist WHERE id='list-owner'").get().count,0);
		assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sender_whitelist_entry WHERE userId='owner'").get().count,0);
	} finally {db.close();}
});

test('cleanup retains a sender list until its last alias expires', async () => {
	const {db,env}=setup();
	try {
		const now=Math.floor(Date.now()/1000);
		db.prepare("UPDATE email_redirection SET whitelistMode='custom',whitelistId='list-owner',createdAt=?,expiresAt=? WHERE id='existing'").run(now-10*86400,now-15*86400);
		db.prepare("INSERT INTO email_redirection (id,userId,sourceAddress,destinationAddress,whitelistMode,whitelistId,expiresAt,createdAt,updatedAt) VALUES ('second','owner','second@onion.email','private@example.com','custom','list-owner',?,?,?)").run(now+86400,now,now);
		assert.equal((await context.addWhitelistEntry(entryRequest({kind:'email',value:'codes@example.com'}),'owner','list-owner',env)).status,201);
		await context.deleteExpiredAliases(env,now);
		assert.equal(db.prepare("SELECT COUNT(*) AS count FROM email_redirection WHERE id='existing'").get().count,0);
		assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sender_whitelist WHERE id='list-owner'").get().count,1);
		assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sender_whitelist_entry WHERE listId='list-owner'").get().count,1);
		await context.deleteExpiredAliases(env,now+16*86400);
		assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sender_whitelist WHERE id='list-owner'").get().count,0);
		assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sender_whitelist_entry WHERE listId='list-owner'").get().count,0);
	} finally {db.close();}
});

test('migration assigns existing custom aliases and entries to a named list', () => {
	const db=new DatabaseSync(':memory:');
	try {
		db.exec(readFileSync(new URL('../migrations/0001_portal_initial.sql',import.meta.url),'utf8'));
		db.exec("INSERT INTO user (id,name,email,createdAt,updatedAt) VALUES ('owner','Owner','owner@example.com',0,0)");
		db.exec("INSERT INTO user_whitelist (id,userId,kind,value,createdAt) VALUES ('old-entry','owner','email','codes@example.com',0)");
		for(let i=0;i<11;i++) db.prepare('INSERT INTO user_whitelist (id,userId,kind,value,createdAt) VALUES (?,?,?,?,?)').run(`regex-${i}`,'owner','regex',`codes${i}@example.com`,i);
		db.exec("INSERT INTO email_redirection (id,userId,sourceAddress,destinationAddress,whitelistMode,createdAt,updatedAt) VALUES ('old-alias','owner','old@onion.email','private@example.com','custom',0,0)");
		db.exec(readFileSync(new URL('../migrations/0002_named_whitelists.sql',import.meta.url),'utf8'));
		assert.equal(db.prepare("SELECT whitelistId FROM email_redirection WHERE id='old-alias'").get().whitelistId,'legacy:owner');
		assert.equal(db.prepare("SELECT name FROM sender_whitelist WHERE id='legacy:owner'").get().name,'My whitelist');
		assert.equal(db.prepare("SELECT value FROM sender_whitelist_entry WHERE id='old-entry'").get().value,'codes@example.com');
		assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sender_whitelist_entry WHERE kind='regex'").get().n,11);
		assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sender_whitelist WHERE userId='owner'").get().n,2);
	} finally {db.close();}
});

test('initial schema defaults whitelist mode and validates values', () => {
	const db = new DatabaseSync(':memory:');
	try {
		db.exec(readFileSync(new URL('../migrations/0001_portal_initial.sql', import.meta.url), 'utf8'));
		db.exec("INSERT INTO user (id, name, email, createdAt, updatedAt) VALUES ('owner', 'Owner', 'owner@example.com', 0, 0)");
		db.exec("INSERT INTO email_redirection (id, userId, sourceAddress, destinationAddress, createdAt, updatedAt) VALUES ('enabled', 'owner', 'on@onion.email', 'private@example.com', 0, 0)");
		assert.equal(db.prepare("SELECT whitelistMode FROM email_redirection WHERE id = 'enabled'").get().whitelistMode, 'default');
		assert.throws(() => db.exec("UPDATE email_redirection SET whitelistMode = 'invalid' WHERE id = 'enabled'"), /CHECK constraint failed/);
	} finally {db.close();}
});


test('expiry notices go to the forwarding destination once per day', async () => {
	const {db,env}=setup();
	try {
		const now=Math.floor(Date.now()/1000);
		db.prepare("UPDATE email_redirection SET expiresAt=?,cleanupNotBefore=0 WHERE id='existing'").run(now-3600);
		const sent=[];
		env.EMAIL={send:async message=>{sent.push(message);}};
		await context.sendLifecycleNotices(env,now);
		await context.sendLifecycleNotices(env,now+3600);
		await context.sendLifecycleNotices(env,now+86400);
		assert.equal(sent.length,2);
		assert.equal(sent[0].to,'private@example.com');
		assert.match(sent[0].text,/delivery|Delivery/);
		assert.match(sent[0].text,/seven days/i);
	} finally {db.close();}
});
