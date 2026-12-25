import assert from 'node:assert/strict';
import {afterEach, test} from 'node:test';
import {DestinationVerificationError, destinationStatus, destinationStatuses, requestDestinationVerification} from '../worker/destination-verification.ts';

const originalFetch = globalThis.fetch;
afterEach(() => {globalThis.fetch = originalFetch;});

function response(result, totalPages = 1) {
	return Response.json({success: true, result, result_info: {total_pages: totalPages}});
}

function environment(changes = 1) {
	return {
		EMAIL_ROUTING_ACCOUNT_ID: '117390a7f7f959ba882daa5c127c6907',
		EMAIL_ROUTING_API_TOKEN: 'test-token',
		DB: {prepare: () => ({bind: () => ({run: async () => ({meta: {changes}})})})},
	};
}

test('a destination verified in the past is reused without another email', async () => {
	const calls = [];
	globalThis.fetch = async (url, init) => {
		calls.push({url: String(url), method: init?.method ?? 'GET'});
		return response([{email: 'private@example.com', verified: '2025-01-01T00:00:00Z'}]);
	};
	assert.equal(await requestDestinationVerification(environment(), 'user-id', 'private@example.com'), 'verified');
	assert.equal(calls.length, 1);
	assert.equal(calls[0].method, 'GET');
});

test('a pending destination is not created or emailed again', async () => {
	const calls = [];
	globalThis.fetch = async (url, init) => {
		calls.push(init?.method ?? 'GET');
		return response(String(url).includes('verified=false') ? [{email: 'private@example.com', verified: null}] : []);
	};
	assert.equal(await requestDestinationVerification(environment(), 'user-id', 'private@example.com'), 'pending');
	assert.deepEqual(calls, ['GET', 'GET']);
});

test('an explicit resend attempts to email a pending destination', async () => {
	const calls = [];
	globalThis.fetch = async (url, init) => {
		calls.push(init?.method ?? 'GET');
		return init?.method === 'POST' ? Response.json({success: true, result: {email: 'private@example.com', verified: null}}) : response(String(url).includes('verified=false') ? [{email: 'private@example.com', verified: null}] : []);
	};
	assert.equal(await requestDestinationVerification(environment(), 'user-id', 'private@example.com', true), 'sent');
	assert.deepEqual(calls, ['GET', 'GET', 'POST']);
});

test('Cloudflare resend cooldown returns an actionable rate-limit error', async () => {
	globalThis.fetch = async (url, init) => init?.method === 'POST'
		? Response.json({success: false, errors: [{code: 2025, message: 'Verification email has been sent too recently'}]}, {status: 400})
		: response(String(url).includes('verified=false') ? [{email: 'private@example.com', verified: null}] : []);
	await assert.rejects(() => requestDestinationVerification(environment(), 'user-id', 'private@example.com', true), error => error instanceof DestinationVerificationError && error.status === 429 && error.message.includes('recently'));
});

test('a missing destination creates one verification request', async () => {
	const calls = [];
	globalThis.fetch = async (url, init) => {
		calls.push(init?.method ?? 'GET');
		return init?.method === 'POST' ? Response.json({success: true, result: {email: 'private@example.com', verified: null}}) : response([]);
	};
	assert.equal(await requestDestinationVerification(environment(), 'user-id', 'private@example.com'), 'sent');
	assert.deepEqual(calls, ['GET', 'GET', 'POST']);
});

test('the account search checks later pages before treating an address as missing', async () => {
	globalThis.fetch = async (url) => response(new URL(url).searchParams.get('page') === '2' ? [{email: 'private@example.com', verified: '2026-01-01T00:00:00Z'}] : [], 2);
	assert.equal(await destinationStatus(environment(), 'private@example.com'), 'verified');
});

test('existing aliases get verified, pending, and missing statuses together', async () => {
	const calls = [];
	globalThis.fetch = async (url) => {
		calls.push(String(url));
		return response(String(url).includes('verified=true') ? [{email: 'OLD@example.com', verified: '2025-01-01T00:00:00Z'}] : [{email: 'new@example.com', verified: null}]);
	};
	assert.deepEqual(await destinationStatuses(environment(), ['old@example.com', 'NEW@example.com', 'absent@example.com']), {
		'old@example.com': 'verified',
		'new@example.com': 'pending',
		'absent@example.com': 'missing',
	});
	assert.equal(calls.length, 2);
});

test('missing API token never treats a destination as verified', async () => {
	const env = environment();
	delete env.EMAIL_ROUTING_API_TOKEN;
	await assert.rejects(() => destinationStatus(env, 'private@example.com'), error => error instanceof DestinationVerificationError && error.status === 503);
});

test('rate limiting blocks a new verification email', async () => {
	const calls = [];
	globalThis.fetch = async (url, init) => {calls.push(init?.method ?? 'GET'); return response([]);};
	await assert.rejects(() => requestDestinationVerification(environment(0), 'user-id', 'private@example.com'), error => error instanceof DestinationVerificationError && error.status === 429);
	assert.deepEqual(calls, ['GET', 'GET']);
});

test('an API failure does not mark a destination verified', async () => {
	globalThis.fetch = async () => Response.json({success: false, errors: [{message: 'denied'}]}, {status: 403});
	await assert.rejects(() => destinationStatus(environment(), 'private@example.com'), error => error instanceof DestinationVerificationError && error.status === 503);
});
