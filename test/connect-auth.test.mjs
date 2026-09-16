import assert from 'node:assert/strict';
import {test} from 'node:test';
import {generateKeyPairSync, sign} from 'node:crypto';
import {createRequire} from 'node:module';
import {join} from 'node:path';

// Run against `wrangler dev` after applying local D1 migrations.
const base = 'http://localhost:8787';
const origin = 'https://onion.email';
const require = createRequire(import.meta.url);
const pluginRequire = createRequire(import.meta.resolve('better-connect'));
const protocolPackage = pluginRequire.resolve('connect-protocol/package.json');
const {canonicalMessage, chains, accountFor} = await import(join(protocolPackage, '..', require(protocolPackage).main));

async function call(path, body, requestOrigin = origin) {
	return fetch(`${base}/api/auth/wallet-connect/${path}`, {
		method: body === undefined ? 'GET' : 'POST',
		headers: {origin: requestOrigin, 'Content-Type': 'application/json'},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
}

async function create() {
	const response = await call('create', {});
	assert.equal(response.status, 200, await response.clone().text());
	return response.json();
}

const credentials = ({requestId, redeemSecret}) => ({requestId, redeemSecret});

test('Connect signs in, reuses wallet identity, and rejects unauthorized redemption/replay', async () => {
	assert.equal((await call('create', {}, 'https://attacker.example')).status, 403);
	const keys = generateKeyPairSync('ed25519');
	const publicKey = keys.publicKey.export({type: 'spki', format: 'der'}).subarray(-32);
	let address = '';
	let value = BigInt(`0x${publicKey.toString('hex')}`);
	while (value) {
		address = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'[Number(value % 58n)] + address;
		value /= 58n;
	}
	for (const byte of publicKey) {
		if (byte !== 0) break;
		address = '1' + address;
	}
	const selection = accountFor(chains.solana, address);
	let userId;
	for (let attempt = 0; attempt < 2; attempt++) {
		const created = await create();
		assert.ok(created.connectUri.startsWith('connect://onion.email/connect/v1/'));
		assert.ok(!created.connectUri.includes(created.redeemSecret));
		assert.equal((await (await call(`status?requestId=${created.requestId}`)).json()).status, 'PENDING');
		assert.equal((await call('redeem', credentials(created))).status, 400);
		const proof = {...selection, requestId: created.requestId, signature: sign(null, Buffer.from(canonicalMessage(created.challenge, selection)), keys.privateKey).toString('hex')};
		const approved = await call('approve', proof);
		assert.equal(approved.status, 200, await approved.clone().text());
		assert.equal(approved.headers.get('set-cookie'), null);
		assert.equal((await call('redeem', {...credentials(created), redeemSecret: '0'.repeat(64)})).status, 400);
		const redeemed = await call('redeem', credentials(created));
		assert.equal(redeemed.status, 200, await redeemed.clone().text());
		const cookie = redeemed.headers.get('set-cookie');
		assert.match(cookie, /HttpOnly/);
		assert.match(cookie, /Secure/);
		const headers = {cookie: cookie.split(';')[0]};
		const session = await (await fetch(`${base}/api/auth/get-session`, {headers})).json();
		assert.ok(session.user.id);
		if (userId) assert.equal(session.user.id, userId);
		userId = session.user.id;
		assert.equal((await fetch(`${base}/api/redirections`, {headers})).status, 200);
		assert.equal((await call('redeem', credentials(created))).status, 400);
		assert.equal((await call('approve', proof)).status, 400);
	}
});

test('Connect cancellation rejects the wrong secret and prevents redemption', async () => {
	const created = await create();
	assert.equal((await call('deny', {...credentials(created), redeemSecret: '0'.repeat(64)})).status, 400);
	assert.equal((await call('deny', credentials(created))).status, 200);
	assert.equal((await (await call(`status?requestId=${created.requestId}`)).json()).status, 'DENIED');
	assert.equal((await call('redeem', credentials(created))).status, 400);
});

test('Google sign-in still starts with its configured callback', async () => {
	const response = await fetch(`${base}/api/auth/sign-in/social`, {
		method: 'POST', headers: {origin, 'Content-Type': 'application/json'},
		body: JSON.stringify({provider: 'google', callbackURL: '/account'}),
	});
	assert.equal(response.status, 200, await response.clone().text());
	const {url} = await response.json();
	assert.equal(new URL(url).searchParams.get('redirect_uri'), `${origin}/api/auth/callback/google`);
});
