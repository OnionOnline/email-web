import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import {transformSync} from 'esbuild';

const source = readFileSync(new URL('../worker/index.ts', import.meta.url), 'utf8').replace(/^import .*;$/gm, '');
const code = transformSync(source.replace('export default {', 'const worker = {'), {loader: 'ts'}).code;
const context = vm.createContext({URL, Request});
vm.runInContext(code, context);

test('WebAuthn uses the request hostname when the configured portal URL belongs to another host', () => {
	const configured = 'https://onion.email';
	assert.equal(context.authOrigin(new Request('https://onion.email/login'), configured), configured);
	assert.equal(context.authOrigin(new Request('https://onionemail-web.kvdata.workers.dev/login'), configured), 'https://onionemail-web.kvdata.workers.dev');
	assert.equal(context.authOrigin(new Request('https://feature-onionemail-web.kvdata.workers.dev/login')), 'https://feature-onionemail-web.kvdata.workers.dev');
	assert.equal(context.authOrigin(new Request('http://localhost:8787/login'), configured), configured);
});
