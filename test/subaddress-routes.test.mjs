import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import vm from 'node:vm';
import {transformSync} from 'esbuild';

const source = readFileSync(new URL('../worker/index.ts', import.meta.url), 'utf8').replace(/^import .*;$/gm, '');
const code = transformSync(source.replace('export default {', 'const worker = {'), {loader: 'ts'}).code;
const context = vm.createContext({
	Response, Request, crypto, URL, Error,
	destinationStatus: async (env) => env.testDestinationStatus ?? 'verified',
	destinationStatuses: async (_env, emails) => Object.fromEntries(emails.map(email => [email, 'verified'])),
});
vm.runInContext(code, context);

function setup() {
	const db = new DatabaseSync(':memory:');
	db.exec('PRAGMA foreign_keys = ON');
	for (let index = 1; index <= 10; index++) {
		const names = ['portal_initial', 'named_whitelists', 'notifications_and_whitelist_rules', 'account_referrals', 'alias_lifecycle', 'thirty_day_billing', 'pending_alias_payment', 'alias_purchase', 'destination_verification', 'subaddress_routes'];
		db.exec(readFileSync(new URL(`../migrations/${String(index).padStart(4, '0')}_${names[index - 1]}.sql`, import.meta.url), 'utf8'));
	}
	db.exec("INSERT INTO user (id, name, email, createdAt, updatedAt) VALUES ('owner', 'Owner', 'owner@example.com', 0, 0), ('other', 'Other', 'other@example.com', 0, 0)");
	db.exec("INSERT INTO email_redirection (id, userId, sourceAddress, destinationAddress, expiresAt, createdAt, updatedAt) VALUES ('base', 'owner', 'name@onion.email', 'base@example.com', 1893452400, 0, 0)");
	const env = {DB: {prepare(sql) {return {bind(...args) {return {
		async run() {return {meta: {changes: Number(db.prepare(sql).run(...args).changes)}};},
		async first() {return db.prepare(sql).get(...args) ?? null;},
		async all() {return {results: db.prepare(sql).all(...args)};},
	};}};}}};
	return {db, env};
}

function request(body, method = 'POST') {
	return new Request('https://onion.email/api/redirections/base/subaddresses', {method, body: JSON.stringify(body)});
}

test('a paid base alias can use a separate verified destination for a free tag', async () => {
	const {db, env} = setup();
	try {
		const created = await context.saveSubaddress(request({tag: 'Orders', destinationAddress: 'orders@example.com'}), 'owner', 'base', null, env);
		assert.equal(created.status, 200);
		const rows = (await created.json()).subaddresses;
		assert.equal(rows.length, 1);
		assert.equal(rows[0].sourceAddress, 'name+orders@onion.email');
		assert.equal(rows[0].destinationAddress, 'orders@example.com');
		assert.equal(db.prepare('SELECT tag FROM email_subaddress').get().tag, 'orders');
		const updated = await context.saveSubaddress(request({tag: 'news', destinationAddress: 'base@example.com'}, 'PUT'), 'owner', 'base', rows[0].id, env);
		assert.equal(updated.status, 200);
		assert.equal((await updated.json()).subaddresses[0].sourceAddress, 'name+news@onion.email');
		const removed = await context.deleteSubaddress('owner', 'base', rows[0].id, env);
		assert.equal(removed.status, 204);
		assert.equal(db.prepare('SELECT COUNT(*) AS count FROM email_subaddress').get().count, 0);
	} finally {db.close();}
});

test('tag routes require a verified destination and belong to the alias owner', async () => {
	const {db, env} = setup();
	try {
		env.testDestinationStatus = 'pending';
		const pending = await context.saveSubaddress(request({tag: 'orders', destinationAddress: 'new@example.com'}), 'owner', 'base', null, env);
		assert.equal(pending.status, 409);
		assert.equal((await pending.json()).code, 'DESTINATION_VERIFICATION_REQUIRED');
		env.testDestinationStatus = 'verified';
		assert.equal((await context.listSubaddresses('other', 'base', env)).status, 404);
		assert.equal((await context.saveSubaddress(request({tag: 'orders', destinationAddress: 'new@example.com'}), 'other', 'base', null, env)).status, 404);
		assert.equal(db.prepare('SELECT COUNT(*) AS count FROM email_subaddress').get().count, 0);
	} finally {db.close();}
});

test('the base alias cannot be deleted without removing its tag routes', async () => {
	const {db, env} = setup();
	try {
		assert.equal((await context.saveSubaddress(request({tag: 'orders', destinationAddress: 'orders@example.com'}), 'owner', 'base', null, env)).status, 200);
		db.exec("DELETE FROM email_redirection WHERE id = 'base'");
		assert.equal(db.prepare('SELECT COUNT(*) AS count FROM email_subaddress').get().count, 0);
	} finally {db.close();}
});

test('invalid tag and duplicate tag are rejected', async () => {
	const {db, env} = setup();
	try {
		assert.equal((await context.saveSubaddress(request({tag: 'not+allowed', destinationAddress: 'orders@example.com'}), 'owner', 'base', null, env)).status, 400);
		assert.equal((await context.saveSubaddress(request({tag: 'loop', destinationAddress: 'name@onion.email'}), 'owner', 'base', null, env)).status, 400);
		assert.equal((await context.saveSubaddress(request({tag: 'orders', destinationAddress: 'orders@example.com'}), 'owner', 'base', null, env)).status, 200);
		assert.equal((await context.saveSubaddress(request({tag: 'ORDERS', destinationAddress: 'orders@example.com'}), 'owner', 'base', null, env)).status, 409);
	} finally {db.close();}
});
