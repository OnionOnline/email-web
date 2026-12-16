import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import vm from 'node:vm';
import {RE2JS} from 're2js';
import {transformSync} from 'esbuild';

// Exercise the actual API functions and SQL against an isolated SQLite database.
const source = readFileSync(new URL('../worker/index.ts', import.meta.url), 'utf8').replace(/^import .*;$/gm, '');
const code = transformSync(source.replace('export default {', 'const worker = {'), {loader: 'ts'}).code;
const context = vm.createContext({Response, Request, crypto, URL, RE2JS, Error, paymentSettings: () => ({stripe: true, corepay: true, coreport: true, gatepay: true})});
vm.runInContext(code, context);

function setup() {
	const db = new DatabaseSync(':memory:');
	db.exec(readFileSync(new URL('../migrations/0001_portal_initial.sql', import.meta.url), 'utf8'));
	db.exec("INSERT INTO user (id, name, email, createdAt, updatedAt) VALUES ('owner', 'Owner', 'owner@example.com', 0, 0)");
	db.exec("INSERT INTO email_redirection (id, userId, sourceAddress, destinationAddress, createdAt, updatedAt) VALUES ('existing', 'owner', 'existing@onion.email', 'private@example.com', 0, 0)");
	const env = {DB: {prepare(sql) {return {bind(...args) {return {
		async run() {return {meta: {changes: Number(db.prepare(sql).run(...args).changes)}};},
		async first() {return db.prepare(sql).get(...args) ?? null;},
		async all() {return {results: db.prepare(sql).all(...args)};},
	};}};}}};
	return {db, env};
}
const request = (body) => new Request('https://onion.email/api/redirections', {method: 'POST', body: JSON.stringify({sourceAddress: 'test@onion.email', destinationAddress: 'private@example.com', ...body})});

test('reserved sample, pronoun, and service addresses cannot be created or assigned by edit', async () => {
	const {db, env} = setup();
	try {
		for (const localPart of ['extension', 'alice', 'bob', 'example', 'null', 'dev', 'notifications', 'Notifications', 'you', 'your', 'yours', 'me', 'my', 'mine', 'we', 'us', 'our', 'ours', 'they', 'them', 'their', 'theirs', 'he', 'him', 'his', 'she', 'her', 'hers', 'it', 'its', 'i', 'anyone', 'everyone', 'someone', 'nobody', 'name', 'username']) {
			const sourceAddress = `${localPart}@onion.email`;
			const created = await context.createRedirection(request({sourceAddress}), 'owner', env);
			assert.equal(created.status, 400, sourceAddress);
			assert.match((await created.json()).error, /reserved/);
			const edited = await context.updateRedirection(request({sourceAddress}), 'owner', 'existing', env);
			assert.equal(edited.status, 400, sourceAddress);
			assert.match((await edited.json()).error, /reserved/);
		}
		assert.equal(db.prepare("SELECT sourceAddress FROM email_redirection WHERE id = 'existing'").get().sourceAddress, 'existing@onion.email');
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

test('new aliases default to whitelist enabled', async () => {
	const {db, env} = setup();
	try {
		assert.equal(db.prepare('SELECT allowWhitelist FROM email_redirection').get().allowWhitelist, 1);
		const response = await context.createRedirection(request({}), 'owner', env);
		assert.equal(response.status, 201);
		assert.equal((await response.json()).redirection.allowWhitelist, true);
		const listed = await (await context.listRedirections('owner', env)).json();
		assert.ok(listed.redirections.every(row => row.allowWhitelist === true));
	} finally {db.close();}
});

test('signature preference defaults off, round-trips, and is owner scoped', async () => {
	const {db, env} = setup();
	try {
		assert.equal(db.prepare("SELECT requireSignature FROM email_redirection WHERE id = 'existing'").get().requireSignature, 0);
		const created = await (await context.createRedirection(request({}), 'owner', env)).json();
		const id = created.redirection.id;
		assert.equal(created.redirection.requireSignature, false);
		assert.equal((await (await context.updateRedirection(request({requireSignature: true}), 'owner', id, env)).json()).redirection.requireSignature, true);
		assert.equal((await (await context.updateRedirection(request({}), 'owner', id, env)).json()).redirection.requireSignature, true);
		assert.equal((await context.updateRedirection(request({requireSignature: false}), 'other', id, env)).status, 404);
		assert.equal((await (await context.updateRedirection(request({requireSignature: false}), 'owner', id, env)).json()).redirection.requireSignature, false);
		assert.equal((await (await context.listRedirections('owner', env)).json()).redirections.find(row => row.id === id).requireSignature, false);
		for (const requireSignature of ['true', 1, null]) {
			assert.equal((await context.createRedirection(request({requireSignature}), 'owner', env)).status, 400);
			assert.equal((await context.updateRedirection(request({requireSignature}), 'owner', id, env)).status, 400);
		}
	} finally {db.close();}
});

test('preference round-trips, omission preserves disabled, and ownership is enforced', async () => {
	const {db, env} = setup();
	try {
		const created = await (await context.createRedirection(request({allowWhitelist: false}), 'owner', env)).json();
		const id = created.redirection.id;
		assert.equal(created.redirection.allowWhitelist, false);
		const unchanged = await (await context.updateRedirection(request({}), 'owner', id, env)).json();
		assert.equal(unchanged.redirection.allowWhitelist, false);
		assert.equal((await context.updateRedirection(request({allowWhitelist: true}), 'other', id, env)).status, 404);
		assert.equal(db.prepare('SELECT allowWhitelist FROM email_redirection WHERE id = ?').get(id).allowWhitelist, 0);
		const enabled = await (await context.updateRedirection(request({allowWhitelist: true}), 'owner', id, env)).json();
		assert.equal(enabled.redirection.allowWhitelist, true);
		const disabled = await (await context.updateRedirection(request({allowWhitelist: false}), 'owner', id, env)).json();
		assert.equal(disabled.redirection.allowWhitelist, false);
	} finally {db.close();}
});

test('invalid preference types are rejected on create and update', async () => {
	const {db, env} = setup();
	try {
		for (const allowWhitelist of ['false', 0, null, {}]) {
			assert.equal((await context.createRedirection(request({allowWhitelist}), 'owner', env)).status, 400);
			assert.equal((await context.updateRedirection(request({allowWhitelist}), 'owner', 'existing', env)).status, 400);
		}
	} finally {db.close();}
});

const entryRequest = body => new Request('https://onion.email/api/whitelist', {method: 'POST', body: JSON.stringify(body)});

test('all three modes round-trip and invalid modes are rejected', async () => {
	const {db, env} = setup();
	try {
		for (const whitelistMode of ['default', 'off', 'custom']) {
			const response = await context.updateRedirection(request({whitelistMode}), 'owner', 'existing', env);
			assert.equal(response.status, 200);
			assert.equal((await response.json()).redirection.whitelistMode, whitelistMode);
		}
		const response = await context.updateRedirection(request({}), 'owner', 'existing', env);
		assert.equal((await response.json()).redirection.whitelistMode, 'custom');
		for (const whitelistMode of ['invalid', null, ['custom']]) assert.equal((await context.createRedirection(request({whitelistMode}), 'owner', env)).status, 400);
	} finally {db.close();}
});

test('custom entries are normalized, deduplicated and isolated by user', async () => {
	const {db, env} = setup();
	try {
		db.exec("INSERT INTO user (id, name, email, createdAt, updatedAt) VALUES ('other', 'Other', 'other@example.com', 0, 0)");
		const response = await context.addWhitelist(entryRequest({kind: 'email', value: ' Codes@Example.com '}), 'owner', env);
		assert.equal(response.status, 201);
		const {entry} = await response.json();
		assert.equal(entry.value, 'codes@example.com');
		assert.equal((await context.addWhitelist(entryRequest({kind: 'email', value: 'codes@example.com'}), 'owner', env)).status, 409);
		assert.equal((await (await context.listWhitelist('other', env)).json()).entries.length, 0);
		assert.equal((await context.deleteWhitelist('other', entry.id, env)).status, 404);
		assert.equal((await (await context.listWhitelist('owner', env)).json()).entries.length, 1);
		assert.equal((await context.deleteWhitelist('owner', entry.id, env)).status, 204);
		assert.equal((await (await context.listWhitelist('owner', env)).json()).entries.length, 0);
	} finally {db.close();}
});

test('validates email addresses and full-email regex examples', async () => {
	const {db, env} = setup();
	try {
		const response = await context.addWhitelist(entryRequest({kind: 'regex', value: String.raw`/noreply\+[a-f0-9]+@am\.atlassian\.com/i`, sampleAddress: 'noreply+abc123@am.atlassian.com'}), 'owner', env);
		assert.equal(response.status, 201);
		assert.equal((await response.json()).entry.value, String.raw`noreply\+[a-f0-9]+@am\.atlassian\.com`);
		for (const body of [
			{kind: 'email', value: 'not-an-email'},
			{kind: 'email', value: '.codes@example.com'},
			{kind: 'email', value: 'a..b@example.com'},
			{kind: ['email'], value: 'codes@example.com'},
			{kind: 'regex', value: '.*', sampleAddress: 'codes@example.com'},
			{kind: 'regex', value: '[@example.com', sampleAddress: 'codes@example.com'},
			{kind: 'regex', value: 'codes@example.com', sampleAddress: 'other@example.com'},
			{kind: 'regex', value: 'codes@example.com', sampleAddress: 'not-email'},
			{kind: 'regex', value: '(?=codes)codes@example.com', sampleAddress: 'codes@example.com'},
			{kind: 'regex', value: '/codes@example.com/g', sampleAddress: 'codes@example.com'},
		]) assert.equal((await context.addWhitelist(entryRequest(body), 'owner', env)).status, 400, JSON.stringify(body));
	} finally {db.close();}
});

test('database enforces 100 entries per user and removal frees a slot', async () => {
	const {db, env} = setup();
	try {
		db.exec("INSERT INTO user (id, name, email, createdAt, updatedAt) VALUES ('other', 'Other', 'other@example.com', 0, 0)");
		for (let i = 0; i < 100; i++) assert.equal((await context.addWhitelist(entryRequest({kind: 'email', value: `code${i}@example.com`}), 'owner', env)).status, 201);
		assert.equal((await context.addWhitelist(entryRequest({kind: 'email', value: 'overflow@example.com'}), 'owner', env)).status, 409);
		assert.throws(()=>db.prepare("INSERT INTO user_whitelist VALUES ('bypass', 'owner', 'email', 'direct@example.com', NULL, 0)").run(), /WHITELIST_LIMIT/);
		assert.equal((await context.addWhitelist(entryRequest({kind: 'email', value: 'overflow@example.com'}), 'other', env)).status, 201);
		const id = db.prepare('SELECT id FROM user_whitelist WHERE userId = ? LIMIT 1').get('owner').id;
		await context.deleteWhitelist('owner', id, env);
		assert.equal((await context.addWhitelist(entryRequest({kind: 'email', value: 'new@example.com'}), 'owner', env)).status, 201);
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
