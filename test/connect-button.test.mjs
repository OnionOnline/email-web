import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import {transformSync} from 'esbuild';

const source = readFileSync(new URL('../src/components/ConnectLogin/index.tsx', import.meta.url), 'utf8')
	.replace(/^import .*;$/gm, '').replace('export default function', 'function');
const code = transformSync(source, {loader: 'tsx'}).code;

function renderConnect(origin, response, comingSoon = false) {
	const states = [], refs = [], busyChanges = [];
	let stateIndex = 0, refIndex = 0, calls = 0;
	const context = vm.createContext({
		React: {createElement: (type, props, ...children) => ({type, props, children})},
		QRCodeSVG: 'qr', styles: {}, AbortController, AbortSignal,
		window: {location: {origin}, addEventListener() {}, removeEventListener() {}},
		useEffect() {},
		useRef(value) {const index = refIndex++; return refs[index] ??= {current: value};},
		useState(value) {const index = stateIndex++; if (!(index in states)) states[index] = value; return [states[index], next => {states[index] = next;}];},
		fetch: async () => {calls++; return response;},
		setTimeout: () => 1, clearTimeout() {},
	});
	vm.runInContext(code, context);
	return {
		render() {stateIndex = 0; refIndex = 0; return context.ConnectLogin({disabled: false, comingSoon, onBusyChange: value => busyChanges.push(value)});},
		get calls() {return calls;}, busyChanges,
	};
}

test('coming-soon wallet control is disabled and cannot start sign-in', async () => {
	const harness = renderConnect('https://onion.email', Response.json({}), true);
	const rendered = nodes(harness.render());
	const button = rendered.find(node => node.type === 'button');
	assert.equal(button.props.disabled, true);
	assert.ok(rendered.some(node => node.type === 'span' && node.children.join('') === 'Comming soon'));
	button.props.onClick();
	await new Promise(resolve => setImmediate(resolve));
	assert.equal(harness.calls, 0);
});

function nodes(tree) {
	return tree && typeof tree === 'object' ? [tree, ...tree.children.flatMap(nodes)] : [];
}

for (const origin of ['http://localhost:3000', 'https://preview.example.com:8443', 'https://onion.email']) {
	test(`Connect is clickable and starts the backend request at ${origin}`, async () => {
		const harness = renderConnect(origin, Response.json({requestId: 'id', redeemSecret: 'secret', connectUri: 'connect://onion.email/connect/v1/test', expiresAt: new Date(Date.now() + 60000).toISOString()}));
		const button = nodes(harness.render()).find(node => node.type === 'button');
		assert.equal(button.props.disabled, false);
		button.props.onClick();
		await new Promise(resolve => setImmediate(resolve));
		assert.equal(harness.calls, 1);
		const rendered = nodes(harness.render());
		assert.ok(rendered.some(node => node.type === 'a' && node.props.href.startsWith('connect://')));
		assert.equal(rendered.find(node => node.type === 'button').props['aria-busy'], true);
	});
}

for (const response of [new Response(null, {status: 404}), new Response(null, {status: 405}), new Response('<html>Local preview</html>', {headers: {'content-type': 'text/html'}})]) {
	test(`unavailable backend (${response.status}, ${response.headers.get('content-type')}) shows error and enables retry`, async () => {
		const harness = renderConnect('http://localhost:3000', response);
		nodes(harness.render()).find(node => node.type === 'button').props.onClick();
		await new Promise(resolve => setImmediate(resolve));
		const rendered = nodes(harness.render());
		assert.equal(rendered.find(node => node.type === 'button').props.disabled, false);
		assert.match(rendered.find(node => node.props?.role === 'alert').children.join(''), /Connect is not available.*https:\/\/onion.email\/login/);
		assert.deepEqual(harness.busyChanges, [true, false]);
	});
}
