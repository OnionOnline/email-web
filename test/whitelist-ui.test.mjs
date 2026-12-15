import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import {transformSync} from 'esbuild';

const source = readFileSync(new URL('../src/pages/account.tsx', import.meta.url), 'utf8').replace(/^import .*;$/gm, '').replace('export default function', 'function');
const code = transformSync(source, {loader: 'tsx'}).code;
function harness(fetch) {
	const state = [], effects = [];
	let index = 0, mounted = false;
	const context = vm.createContext({
		React: {createElement: (type, props, ...children) => ({type, props, children})}, styles: {}, Link: 'a', fetch, Error,
		useState(initial) {const i = index++; if (!(i in state)) state[i] = initial; return [state[i], value => {state[i] = typeof value === 'function' ? value(state[i]) : value;}];},
		useEffect(fn) {if (!mounted) effects.push(fn);},
	});
	vm.runInContext(code, context);
	return {render(name, props) {index = 0; const tree = context[name](props); if (!mounted) {mounted = true; effects.forEach(fn => fn());} return tree;}};
}
function nodes(node) {if (Array.isArray(node)) return node.flatMap(nodes); return node && typeof node === 'object' ? [node, ...node.children.flatMap(nodes)] : [];}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('redirection form offers all three modes and saves custom selection', async () => {
	const ui = harness();
	let saved;
	const props = {initial: {sourceAddress: 'alias@onion.email', destinationAddress: 'private@example.com', preservePlus: false, whitelistMode: 'default', requireSignature: false, days: 30}, editing: true, onSave: async form => {saved = form;}, onCancel() {}, busy: false};
	let rendered = nodes(ui.render('RedirectionForm', props));
	const select = rendered.find(node => node.type === 'select');
	assert.equal(select.props.value, 'default');
	assert.deepEqual(nodes(select).filter(node => node.type === 'option').map(node => node.props.value), ['default', 'off', 'custom']);
	select.props.onChange({target: {value: 'custom'}});
	rendered = nodes(ui.render('RedirectionForm', props));
	const signature = rendered.filter(node => node.type === 'input' && node.props.type === 'checkbox')[1];
	signature.props.onChange({target: {checked: true}});
	rendered = nodes(ui.render('RedirectionForm', props));
	rendered.find(node => node.type === 'form').props.onSubmit({preventDefault() {}});
	assert.equal(saved.whitelistMode, 'custom');
	assert.equal(saved.requireSignature, true);
});

test('custom list supports adding a regex with example and removing the entry', async () => {
	const requests = [];
	const ui = harness(async (url, init) => {
		requests.push({url, init});
		if (!init) return Response.json({entries: []});
		if (init.method === 'DELETE') return new Response(null, {status: 204});
		return Response.json({entry: {id: 'new-entry', ...JSON.parse(init.body)}});
	});
	ui.render('CustomWhitelist'); await settle();
	let rendered = nodes(ui.render('CustomWhitelist'));
	rendered.find(node => node.type === 'select').props.onChange({target: {value: 'regex'}});
	rendered = nodes(ui.render('CustomWhitelist'));
	const inputs = rendered.filter(node => node.type === 'input');
	inputs[0].props.onChange({target: {value: String.raw`codes\+[0-9]+@example\.com`}});
	inputs[1].props.onChange({target: {value: 'codes+123@example.com'}});
	rendered = nodes(ui.render('CustomWhitelist'));
	rendered.find(node => node.type === 'form').props.onSubmit({preventDefault() {}});
	await settle();
	assert.equal(JSON.parse(requests[1].init.body).sampleAddress, 'codes+123@example.com');
	rendered = nodes(ui.render('CustomWhitelist'));
	const remove = rendered.find(node => node.type === 'button' && node.props['aria-label']);
	assert.match(remove.props['aria-label'], /^Remove codes/);
	remove.props.onClick(); await settle();
	assert.equal(requests[2].url, '/api/whitelist/new-entry');
	assert.equal(requests[2].init.method, 'DELETE');
	assert.equal(nodes(ui.render('CustomWhitelist')).filter(node => node.type === 'li').length, 0);
});

test('custom list disables adding at 100 entries but allows removal', async () => {
	const ui = harness(async () => Response.json({entries: Array.from({length: 100}, (_, i) => ({id: String(i), kind: 'email', value: `codes${i}@example.com`}))}));
	ui.render('CustomWhitelist'); await settle();
	const rendered = nodes(ui.render('CustomWhitelist'));
	assert.equal(rendered.find(node => node.type === 'button' && node.props.type === 'submit').props.disabled, true);
	assert.equal(rendered.find(node => node.type === 'button' && node.props['aria-label']).props.disabled, false);
});
