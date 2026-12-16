import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import {transformSync} from 'esbuild';
import {RE2JS} from 're2js';

const source = readFileSync(new URL('../src/pages/account/aliases.tsx', import.meta.url), 'utf8').replace(/^import .*;$/gm, '').replace('export default function', 'function').replace(/^export /gm, '');
const code = transformSync(source, {loader: 'tsx'}).code;
const validatorSource = readFileSync(new URL('../src/lib/whitelist-regex.ts', import.meta.url), 'utf8').replace(/^import .*;$/gm, '').replace(/^export /gm, '');
const validatorCode = transformSync(validatorSource, {loader: 'ts'}).code;
function harness(fetch) {
	const state = [], effects = [];
	let index = 0, mounted = false;
	const context = vm.createContext({
		React: {createElement: (type, props, ...children) => ({type, props, children})}, styles: {}, Link: 'a', fetch, Error, RE2JS,
		...Object.fromEntries(['ArrowDown','ArrowLeft','ArrowRight','ArrowUp','ArrowUpDown','Check','ChevronLeft','ChevronRight','CreditCard','ExternalLink','Pencil','Plus','Trash2','X'].map(name => [name, name])),
		useState(initial) {const i = index++; if (!(i in state)) state[i] = initial; return [state[i], value => {state[i] = typeof value === 'function' ? value(state[i]) : value;}];},
		useMemo(fn) {return fn();},
		useRef(initial) {const i=index++; if(!(i in state))state[i]={current:initial}; return state[i];},
		useEffect(fn) {if (!mounted) effects.push(fn);},
	});
	vm.runInContext(validatorCode, context);
	vm.runInContext(code, context);
	return {render(name, props) {index = 0; const tree = context[name](props); if (!mounted) {mounted = true; effects.forEach(fn => fn());} return tree;}};
}
function nodes(node) {if (Array.isArray(node)) return node.flatMap(nodes); return node && typeof node === 'object' ? [node, ...node.children.flatMap(nodes)] : [];}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('redirection form offers all three modes and saves custom selection', async () => {
	const ui = harness();
	let saved;
	const props = {initial: {sourceAddress: 'alias@onion.email', destinationAddress: 'private@example.com', preservePlus: false, whitelistMode: 'default', whitelistId: null, requireSignature: false, days: 30}, editing: true, whitelists: [{id:'main-list',name:'Main'}], onSave: async form => {saved = form;}, onCancel() {}, busy: false};
	let rendered = nodes(ui.render('RedirectionForm', props));
	const select = rendered.find(node => node.type === 'select' && node.props.value === 'default');
	assert.equal(select.props.value, 'default');
	assert.deepEqual(nodes(select).filter(node => node.type === 'option').map(node => node.props.value), ['default', 'off', 'custom']);
	select.props.onChange({target: {value: 'custom'}});
	rendered = nodes(ui.render('RedirectionForm', props));
	const signature = rendered.filter(node => node.type === 'input' && node.props.type === 'checkbox')[1];
	signature.props.onChange({target: {checked: true}});
	rendered = nodes(ui.render('RedirectionForm', props));
	rendered.find(node => node.type === 'form').props.onSubmit({preventDefault() {}});
	assert.equal(saved.whitelistMode, 'custom');
	assert.equal(saved.whitelistId, 'main-list');
	assert.equal(saved.requireSignature, true);
});

test('custom list adds a regex without an example and removes the entry', async () => {
	const requests = [];
	const ui = harness(async (url, init) => {
		requests.push({url, init});
		if (url === '/api/whitelists') return Response.json({lists: [{id:'main-list',name:'Main'}]});
		if (!init) return Response.json({entries: []});
		if (init.method === 'DELETE') return new Response(null, {status: 204});
		return Response.json({entry: {id: 'new-entry', ...JSON.parse(init.body)}});
	});
	ui.render('CustomWhitelist'); await settle(); await settle();
	let rendered = nodes(ui.render('CustomWhitelist'));
	rendered.find(node => node.type === 'select' && node.props.value === 'email').props.onChange({target: {value: 'regex'}});
	rendered = nodes(ui.render('CustomWhitelist'));
	const input = rendered.find(node => node.type === 'input' && node.props.placeholder?.includes('noreply'));
	input.props.onChange({target: {value: String.raw`codes\+[0-9]+@example\.com`}});
	rendered = nodes(ui.render('CustomWhitelist'));
		rendered.filter(node => node.type === 'form')[1].props.onSubmit({preventDefault() {}});
	await settle();
	assert.deepEqual(JSON.parse(requests[2].init.body), {kind: 'regex', value: String.raw`codes\+[0-9]+@example\.com`});
	rendered = nodes(ui.render('CustomWhitelist'));
	const remove = rendered.find(node => node.type === 'button' && node.props['aria-label']?.startsWith('Remove '));
	assert.match(remove.props['aria-label'], /^Remove codes/);
	remove.props.onClick(); await settle();
	assert.equal(requests[3].url, '/api/whitelists/main-list/entries/new-entry');
	assert.equal(requests[3].init.method, 'DELETE');
	assert.equal(nodes(ui.render('CustomWhitelist')).filter(node => node.type === 'code').length, 0);
});

test('invalid and overly complex regex patterns cannot be added', async () => {
	const requests = [];
	const ui = harness(async (url, init) => {requests.push({url, init}); return url === '/api/whitelists' ? Response.json({lists:[{id:'main-list',name:'Main'}]}) : Response.json({entries: []});});
	ui.render('CustomWhitelist'); await settle(); await settle();
	let rendered = nodes(ui.render('CustomWhitelist'));
	rendered.find(node => node.type === 'select' && node.props.value === 'email').props.onChange({target: {value: 'regex'}});
	for (const pattern of ['(?=codes)codes@example.com', 'a{300}@example.com']) {
		rendered = nodes(ui.render('CustomWhitelist'));
		rendered.find(node => node.type === 'input' && node.props.placeholder?.includes('noreply')).props.onChange({target: {value: pattern}});
		rendered = nodes(ui.render('CustomWhitelist'));
			assert.equal(rendered.filter(node => node.type === 'button' && node.props.type === 'submit')[1].props.disabled, true);
		assert.equal(rendered.find(node => node.type === 'input' && node.props.placeholder?.includes('noreply')).props['aria-invalid'], true);
		assert.ok(rendered.find(node => node?.type === 'small' && node.props?.id === 'whitelist-regex-error'));
	}
	assert.equal(requests.length, 2);
});

test('custom list disables adding at 100 entries but allows removal', async () => {
	const ui = harness(async url => url === '/api/whitelists' ? Response.json({lists:[{id:'main-list',name:'Main'}]}) : Response.json({entries: Array.from({length: 100}, (_, i) => ({id: String(i), kind: 'email', value: `codes${i}@example.com`}))}));
	ui.render('CustomWhitelist'); await settle(); await settle();
	const rendered = nodes(ui.render('CustomWhitelist'));
		assert.equal(rendered.filter(node => node.type === 'button' && node.props.type === 'submit')[1].props.disabled, true);
	assert.equal(rendered.find(node => node.type === 'button' && node.props['aria-label']?.startsWith('Remove ')).props.disabled, false);
});

test('a list with 10 regex entries still accepts email entries', async () => {
	const ui=harness(async url=>url==='/api/whitelists'?Response.json({lists:[{id:'main-list',name:'Main'}]}):Response.json({entries:Array.from({length:10},(_,i)=>({id:String(i),kind:'regex',value:`codes${i}@example.com`}))}));
	ui.render('CustomWhitelist');await settle();await settle();
	let rendered=nodes(ui.render('CustomWhitelist'));
	rendered.find(node=>node.type==='select'&&node.props.value==='email').props.onChange({target:{value:'regex'}});
	rendered=nodes(ui.render('CustomWhitelist'));
	assert.equal(rendered.filter(node=>node.type==='button'&&node.props.type==='submit')[1].props.disabled,true);
	rendered.find(node=>node.type==='select'&&node.props.value==='regex').props.onChange({target:{value:'email'}});
	rendered=nodes(ui.render('CustomWhitelist'));
	assert.equal(rendered.filter(node=>node.type==='button'&&node.props.type==='submit')[1].props.disabled,false);
});

test('deleting the last list uses the in-page dialog and clears the selected list', async () => {
	const requests=[];
	const ui=harness(async (url,init)=>{
		requests.push({url,init});
		if(url==='/api/whitelists')return Response.json({lists:[{id:'main-list',name:'main'}]});
		if(init?.method==='DELETE')return new Response(null,{status:204});
		return Response.json({entries:[]});
	});
	ui.render('CustomWhitelist');await settle();await settle();
	let rendered=nodes(ui.render('CustomWhitelist'));
	rendered.find(node=>node.type==='button'&&node.children.includes('Delete list')).props.onClick();
	rendered=nodes(ui.render('CustomWhitelist'));
	assert.ok(rendered.find(node=>node.props?.role==='dialog'));
	assert.equal(requests.length,2);
	rendered.find(node=>node.type==='button'&&node.children.includes('Delete whitelist')).props.onClick();
	await settle();
	rendered=nodes(ui.render('CustomWhitelist'));
	assert.equal(requests[2].init.method,'DELETE');
	assert.equal(rendered.some(node=>node.props?.role==='dialog'),false);
	assert.equal(rendered.some(node=>node.type==='select'&&node.props.value==='main-list'),false);
	assert.equal(rendered.some(node=>node.props?.role==='alert'),false);
});
