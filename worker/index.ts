import {betterAuth} from 'better-auth';
import {betterConnect, allChains} from 'better-connect';
import {createRemoteJWKSet, flattenedVerify} from 'jose';

type AuthEnv = Env & {
	BETTER_AUTH_SECRET: string;
	GOOGLE_CLIENT_ID: string;
	GOOGLE_CLIENT_SECRET: string;
	COREPORT_RECEIVER_CORE_ID: string;
};

type RedirectionRow = {
	id: string;
	sourceAddress: string;
	destinationAddress: string;
	preservePlus: number;
	sponsored: number;
	sponsored_level: number | null;
	expiresAt: number;
	createdAt: number;
	updatedAt: number;
};

const EMAIL_PATTERN = /^[a-z0-9.!#$%&'*\/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const DAY_SECONDS = 86_400;
const HOUR_SECONDS = 3_600;
const RESERVED_LOCAL_PARTS = new Set([
	'abuse',
	'admin',
	'administrator',
	'billing',
	'hostmaster',
	'info',
	'mailer-daemon',
	'no-reply',
	'noreply',
	'notifications',
	'onion',
	'postmaster',
	'privacy',
	'root',
	'security',
	'support',
	'system',
	'user',
	'users',
	'webmaster',
]);
const RESERVED_ADDRESS_WHITELIST = new Set(['info@onion.email']);

function createAuth(request: Request, env: AuthEnv) {
	const origin = (env.BETTER_AUTH_URL || new URL(request.url).origin).replace(/\/$/, '');
	// Connect requires a public HTTPS DNS origin without a port.
	const connectEnabled = /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/.test(origin);
	return betterAuth({
		appName: 'Onion Email',
		baseURL: origin,
		// Monero's Node-only WASM loader cannot run in the Workers runtime.
		plugins: connectEnabled ? [betterConnect({origin, chains: allChains.filter((chain) => chain.namespace !== 'monero')})] : [],
		basePath: '/api/auth',
		secret: env.BETTER_AUTH_SECRET,
		database: env.DB,
		emailAndPassword: {enabled: false},
		socialProviders: {google: {clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, prompt: 'select_account'}},
		trustedOrigins: [new URL(request.url).origin],
	});
}

function json(data: unknown, status = 200): Response {
	return Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});
}

function normalizeAddress(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const address = value.trim().toLowerCase();
	if (!EMAIL_PATTERN.test(address) || address.includes('+') || address.length > 254) return null;
	return address;
}

function isReservedSourceAddress(address: string): boolean {
	if (RESERVED_ADDRESS_WHITELIST.has(address)) return false;
	return RESERVED_LOCAL_PARTS.has(address.slice(0, address.indexOf('@')));
}

function validateSourceAddress(address: string | null): Response | null {
	if (!address || !address.endsWith('@onion.email')) return json({error: 'Use a plain @onion.email source address without + addressing.'}, 400);
	if (isReservedSourceAddress(address)) return json({error: 'That Onion Email address is reserved and cannot be created.'}, 400);
	return null;
}

async function getUser(request: Request, env: AuthEnv): Promise<{id: string; email: string} | null> {
	const session = await createAuth(request, env).api.getSession({headers: request.headers});
	return session ? {id: session.user.id, email: session.user.email.toLowerCase()} : null;
}

function serializeRedirection(row: RedirectionRow) {
	const now = Math.floor(Date.now() / 1000);
	return {
		id: row.id,
		sourceAddress: row.sourceAddress,
		destinationAddress: row.destinationAddress,
		preservePlus: row.preservePlus === 1,
		sponsored: row.sponsored === 1,
		sponsoredLevel: row.sponsored_level,
		expiresAt: row.expiresAt > 0 ? new Date(row.expiresAt * 1000).toISOString() : null,
		remainingDays: row.sponsored === 1 ? null : row.expiresAt > now ? Math.ceil((row.expiresAt - now) / DAY_SECONDS) : 0,
		active: row.sponsored === 1 || row.expiresAt > now,
		createdAt: new Date(row.createdAt * 1000).toISOString(),
		updatedAt: new Date(row.updatedAt * 1000).toISOString(),
	};
}

async function listRedirections(userId: string, env: AuthEnv): Promise<Response> {
	const result = await env.DB.prepare(`SELECT id, sourceAddress, destinationAddress, preservePlus, sponsored, sponsored_level, expiresAt, createdAt, updatedAt FROM email_redirection WHERE userId = ? ORDER BY createdAt DESC`).bind(userId).all<RedirectionRow>();
	return json({redirections: result.results.map(serializeRedirection)});
}

async function createRedirection(request: Request, userId: string, env: AuthEnv): Promise<Response> {
	const body = await request.json<{sourceAddress?: unknown; destinationAddress?: unknown; preservePlus?: unknown}>();
	const sourceAddress = normalizeAddress(body.sourceAddress);
	const destinationAddress = normalizeAddress(body.destinationAddress);
	const sourceError = validateSourceAddress(sourceAddress);
	if (sourceError) return sourceError;
	if (!destinationAddress) return json({error: 'Use a plain destination email address without + addressing.'}, 400);
	if (sourceAddress === destinationAddress) return json({error: 'Source and destination addresses must be different.'}, 400);
	const now = Math.floor(Date.now() / 1000);
	try {
		const id = crypto.randomUUID();
		await env.DB.prepare(`INSERT INTO email_redirection (id, userId, sourceAddress, destinationAddress, preservePlus, expiresAt, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, 0, ?, ?)`).bind(id, userId, sourceAddress, destinationAddress, body.preservePlus === true ? 1 : 0, now, now).run();
		const row = await env.DB.prepare(`SELECT id, sourceAddress, destinationAddress, preservePlus, sponsored, sponsored_level, expiresAt, createdAt, updatedAt FROM email_redirection WHERE id = ?`).bind(id).first<RedirectionRow>();
		return json({redirection: row && serializeRedirection(row)}, 201);
	} catch (error) {
		if (error instanceof Error && error.message.includes('UNIQUE')) return json({error: 'That Onion Email address is already in use.'}, 409);
		throw error;
	}
}

async function updateRedirection(request: Request, userId: string, id: string, env: AuthEnv): Promise<Response> {
	const body = await request.json<{sourceAddress?: unknown; destinationAddress?: unknown; preservePlus?: unknown}>();
	const sourceAddress = normalizeAddress(body.sourceAddress);
	const destinationAddress = normalizeAddress(body.destinationAddress);
	const sourceError = validateSourceAddress(sourceAddress);
	if (sourceError) return sourceError;
	if (!destinationAddress) return json({error: 'Use a plain destination email address without + addressing.'}, 400);
	if (sourceAddress === destinationAddress) return json({error: 'Source and destination addresses must be different.'}, 400);
	try {
		const result = await env.DB.prepare(`UPDATE email_redirection SET sourceAddress = ?, destinationAddress = ?, preservePlus = ?, updatedAt = ? WHERE id = ? AND userId = ?`).bind(sourceAddress, destinationAddress, body.preservePlus === true ? 1 : 0, Math.floor(Date.now() / 1000), id, userId).run();
		if (result.meta.changes !== 1) return json({error: 'Redirection not found.'}, 404);
		const row = await env.DB.prepare(`SELECT id, sourceAddress, destinationAddress, preservePlus, sponsored, sponsored_level, expiresAt, createdAt, updatedAt FROM email_redirection WHERE id = ?`).bind(id).first<RedirectionRow>();
		return json({redirection: row && serializeRedirection(row)});
	} catch (error) {
		if (error instanceof Error && error.message.includes('UNIQUE')) return json({error: 'That Onion Email address is already in use.'}, 409);
		throw error;
	}
}

async function deleteRedirection(userId: string, id: string, env: AuthEnv): Promise<Response> {
	const result = await env.DB.prepare(`DELETE FROM email_redirection WHERE id = ? AND userId = ?`).bind(id, userId).run();
	return result.meta.changes === 1 ? new Response(null, {status: 204}) : json({error: 'Redirection not found.'}, 404);
}

async function createPayment(request: Request, userId: string, env: AuthEnv): Promise<Response> {
	const body = await request.json<{redirectionIds?: unknown; days?: unknown}>();
	if (!Array.isArray(body.redirectionIds) || body.redirectionIds.length === 0 || body.redirectionIds.some((id) => typeof id !== 'string')) return json({error: 'Select at least one redirection.'}, 400);
	const ids = [...new Set(body.redirectionIds as string[])];
	const days = Number(body.days);
	if (!Number.isInteger(days) || days < 30 || days % 30 !== 0 || days > 1080) return json({error: 'Extension must be between 30 and 1080 days, in 30-day steps.'}, 400);
	const placeholders = ids.map(() => '?').join(',');
	const owned = await env.DB.prepare(`SELECT id, sponsored FROM email_redirection WHERE userId = ? AND id IN (${placeholders})`).bind(userId, ...ids).all<{id: string; sponsored: number}>();
	if (owned.results.length !== ids.length) return json({error: 'One or more redirections were not found.'}, 404);
	if (owned.results.some((redirection) => redirection.sponsored === 1)) return json({error: 'Sponsored aliases are active for free and cannot be extended.'}, 400);

	const paymentId = crypto.randomUUID();
	const amountCents = ids.length * (days / 30) * 100;
	const now = Math.floor(Date.now() / 1000);
	await env.DB.batch([
		env.DB.prepare(`INSERT INTO redirection_payment (id, userId, days, amountCents, status, createdAt) VALUES (?, ?, ?, ?, 'pending', ?)`).bind(paymentId, userId, days, amountCents, now),
		...ids.map((id) => env.DB.prepare(`INSERT INTO redirection_payment_item (paymentId, redirectionId) VALUES (?, ?)`).bind(paymentId, id)),
	]);

	const origin = new URL(request.url).origin;
	const paymentUrl = new URL('/link', env.COREPORT_BASE_URL);
	paymentUrl.searchParams.set('currency', 'usd');
	paymentUrl.searchParams.set('id', env.COREPORT_RECEIVER_CORE_ID);
	paymentUrl.searchParams.set('amount', (amountCents / 100).toFixed(2));
	paymentUrl.searchParams.set('settle', 'usdx');
	paymentUrl.searchParams.set('name', 'Onion Email');
	paymentUrl.searchParams.set('item', `${ids.length} redirection${ids.length === 1 ? '' : 's'} · ${days} days`);
	paymentUrl.searchParams.set('showtip', '0');
	paymentUrl.searchParams.set('rd', `${origin}/account?payment=${paymentId}`);
	paymentUrl.searchParams.set('wh', `${origin}/api/payments/coreport/webhook`);
	paymentUrl.searchParams.set('wh-data', JSON.stringify({paymentOrderId: paymentId}));
	return json({paymentId, checkoutUrl: paymentUrl.toString(), amount: amountCents / 100, currency: 'USD', days, count: ids.length}, 201);
}

async function verifyCoreportWebhook(request: Request, env: AuthEnv, body: string): Promise<boolean> {
	const signature = request.headers.get('X-JWS-Signature');
	if (!signature) return false;
	const segments = signature.split('.');
	if (segments.length !== 3 || segments[1] !== '') return false;
	try {
		const keys = createRemoteJWKSet(new URL('/.well-known/jwks.json', env.COREPORT_BASE_URL));
		await flattenedVerify({protected: segments[0], payload: body, signature: segments[2]}, keys, {algorithms: ['ES256'], crit: {b64: false}});
		return true;
	} catch {
		return false;
	}
}

async function handleCoreportWebhook(request: Request, env: AuthEnv): Promise<Response> {
	const rawBody = await request.text();
	if (!await verifyCoreportWebhook(request, env, rawBody)) return json({received: false, error: 'Invalid signature.'}, 401);
	let payload: {event?: unknown; status?: unknown; transactionId?: unknown; amount?: unknown; currency?: unknown; customData?: unknown};
	try { payload = JSON.parse(rawBody); } catch { return json({received: false, error: 'Invalid JSON.'}, 400); }
	if (payload.event !== 'payment.completed' && payload.status !== 'completed') return json({received: true, ignored: true});
	const customData = payload.customData && typeof payload.customData === 'object' ? payload.customData as Record<string, unknown> : null;
	const paymentId = customData?.paymentOrderId;
	if (typeof paymentId !== 'string' || typeof payload.transactionId !== 'string') return json({received: false, error: 'Missing payment reference.'}, 400);
	const order = await env.DB.prepare(`SELECT id, days, amountCents, status FROM redirection_payment WHERE id = ?`).bind(paymentId).first<{id: string; days: number; amountCents: number; status: string}>();
	if (!order) return json({received: false, error: 'Payment order not found.'}, 404);
	if (order.status === 'completed') return json({received: true, duplicate: true});
	const paidCents = Math.round(Number(payload.amount) * 100);
	if (!Number.isFinite(paidCents) || paidCents < order.amountCents || !['USD', 'USDX'].includes(String(payload.currency).toUpperCase())) return json({received: false, error: 'Payment amount or currency does not match.'}, 400);
	const now = Math.floor(Date.now() / 1000);
	const items = await env.DB.prepare(`SELECT redirectionId FROM redirection_payment_item WHERE paymentId = ? AND appliedAt IS NULL`).bind(paymentId).all<{redirectionId: string}>();
	await env.DB.batch([
		...items.results.map((item) => env.DB.prepare(`UPDATE email_redirection SET expiresAt = MAX(expiresAt, ?) + ?, updatedAt = ? WHERE id = ? AND EXISTS (SELECT 1 FROM redirection_payment_item i JOIN redirection_payment p ON p.id = i.paymentId WHERE i.paymentId = ? AND i.redirectionId = email_redirection.id AND i.appliedAt IS NULL AND p.status = 'pending')`).bind(now, order.days * DAY_SECONDS, now, item.redirectionId, paymentId)),
		...items.results.map((item) => env.DB.prepare(`UPDATE redirection_payment_item SET appliedAt = ? WHERE paymentId = ? AND redirectionId = ? AND appliedAt IS NULL AND EXISTS (SELECT 1 FROM redirection_payment p WHERE p.id = ? AND p.status = 'pending')`).bind(now, paymentId, item.redirectionId, paymentId)),
		env.DB.prepare(`UPDATE redirection_payment SET status = 'completed', coreportTransactionId = ?, completedAt = ? WHERE id = ? AND status = 'pending'`).bind(payload.transactionId, now, paymentId),
	]);
	return json({received: true});
}

async function handleApi(request: Request, env: AuthEnv): Promise<Response> {
	const url = new URL(request.url);
	if (url.pathname === '/api/payments/coreport/webhook' && request.method === 'POST') return handleCoreportWebhook(request, env);
	const user = await getUser(request, env);
	if (!user) return json({error: 'Authentication required.'}, 401);
	await env.DB.prepare(`UPDATE email_redirection SET userId = ?, updatedAt = unixepoch() WHERE userId = 'legacy-import' AND destinationAddress = ?`).bind(user.id, user.email).run();
	if (url.pathname === '/api/redirections' && request.method === 'GET') return listRedirections(user.id, env);
	if (url.pathname === '/api/redirections' && request.method === 'POST') return createRedirection(request, user.id, env);
	if (url.pathname === '/api/redirections/checkout' && request.method === 'POST') return createPayment(request, user.id, env);
	const match = url.pathname.match(/^\/api\/redirections\/([^/]+)$/);
	if (match && request.method === 'PUT') return updateRedirection(request, user.id, match[1], env);
	if (match && request.method === 'DELETE') return deleteRedirection(user.id, match[1], env);
	return json({error: 'Not found.'}, 404);
}

type ExpiryReminderRow = {
	id: string;
	sourceAddress: string;
	expiresAt: number;
	userEmail: string;
};

function escapeHtml(value: string): string {
	return value.replace(/[&<>"']/g, (character) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[character]!));
}

async function sendExpiryReminders(env: AuthEnv, scheduledAt: number): Promise<void> {
	const windowStart = scheduledAt + DAY_SECONDS;
	const windowEnd = windowStart + HOUR_SECONDS;
	const reminders = await env.DB.prepare(`
		SELECT r.id, r.sourceAddress, r.expiresAt, CASE WHEN u.email LIKE '%@connect.invalid' THEN r.destinationAddress ELSE u.email END AS userEmail
		FROM email_redirection r
		JOIN user u ON u.id = r.userId
		WHERE r.userId != 'legacy-import'
			AND r.sponsored = 0
			AND r.expiresAt >= ?
			AND r.expiresAt < ?
			AND (r.expiryReminderSentFor IS NULL OR r.expiryReminderSentFor != r.expiresAt)
		ORDER BY r.expiresAt
		LIMIT 500
	`).bind(windowStart, windowEnd).all<ExpiryReminderRow>();

	for (const reminder of reminders.results) {
		const expiryText = new Date(reminder.expiresAt * 1000).toISOString().replace('.000Z', ' UTC');
		try {
			await env.EMAIL.send({
				to: reminder.userEmail,
				from: {email: 'notifications@onion.email', name: 'Onion Email'},
				replyTo: 'info@onion.email',
				subject: `${reminder.sourceAddress} expires in one day`,
				text: `${reminder.sourceAddress} will expire on ${expiryText}. After it expires, messages will no longer be redirected. Extend it in your Onion Email account: ${env.BETTER_AUTH_URL}/account`,
				html: `<p><strong>${escapeHtml(reminder.sourceAddress)}</strong> will expire on ${escapeHtml(expiryText)}.</p><p>After it expires, messages will no longer be redirected.</p><p><a href="${escapeHtml(env.BETTER_AUTH_URL)}/account">Extend this alias in your Onion Email account</a>.</p>`,
			});
			await env.DB.prepare(`UPDATE email_redirection SET expiryReminderSentFor = ? WHERE id = ? AND expiresAt = ?`).bind(reminder.expiresAt, reminder.id, reminder.expiresAt).run();
		} catch (error) {
			console.error(JSON.stringify({event: 'expiry_reminder_failed', redirectionId: reminder.id, error: error instanceof Error ? error.message : String(error)}));
		}
	}
}

export default {
	async fetch(request, env): Promise<Response> {
		const pathname = new URL(request.url).pathname;
		if (pathname.startsWith('/api/auth/')) return createAuth(request, env).handler(request);
		if (pathname.startsWith('/api/')) return handleApi(request, env);
		return env.ASSETS.fetch(request);
	},
	async scheduled(controller, env): Promise<void> {
		await sendExpiryReminders(env, Math.floor(controller.scheduledTime / 1000));
	},
} satisfies ExportedHandler<AuthEnv>;
