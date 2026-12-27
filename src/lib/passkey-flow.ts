// A phone may switch apps twice (unlock CorePass, then approve). Better Auth keeps
// the challenge for five minutes. Leave time to send the result back to the server.
export const passkeyTimeout = 180_000;

export const passkeyFetchOptions = {
	cache: 'no-store' as const,
	onSuccess({ data, request }: { data: unknown; request: { url: string | URL } }) {
		if (!/\/passkey\/generate-(?:register|authenticate)-options(?:\?|$)/.test(String(request.url))) return;
		if (data && typeof data === 'object' && 'challenge' in data) {
			Object.assign(data, { timeout: passkeyTimeout });
		}
	}
};

// Providers can return the same error for cancellation and an empty credential
// store. Only offer choices. Never create an account or start recovery on error.
export function noPasskeyReturned(error: unknown): boolean {
	if (!error || typeof error !== 'object') return false;
	const { code, name } = error as { code?: string; name?: string };
	return ['UnknownError', 'NotAllowedError', 'NotFoundError'].includes(name ?? '')
		|| ['ERROR_AUTHENTICATOR_GENERAL_ERROR', 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY',
			'AUTH_CANCELLED', 'UNKNOWN_ERROR', 'PASSKEY_NOT_FOUND'].includes(code ?? '');
}

export function onPasskeyReturn(check: () => void): () => void {
	const resume = () => { if (document.visibilityState === 'visible') check(); };
	document.addEventListener('visibilitychange', resume);
	window.addEventListener('pageshow', resume);
	return () => {
		document.removeEventListener('visibilitychange', resume);
		window.removeEventListener('pageshow', resume);
	};
}

// A successful WebAuthn response alone does not mean the browser has a usable
// session cookie. Confirm the same session before leaving the sign-in screen.
export async function confirmedLogin(
	result: { data?: { session?: { id?: string } } | null; error?: { code?: string; message?: string } | null },
	basePath: string
): Promise<'ready' | 'pending'> {
	if (result.error) throw Object.assign(new Error(result.error.message), { code: result.error.code });
	const id = result.data?.session?.id;
	if (id) {
		for (const delay of [0, 350, 1000]) {
			if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
			// A radio can take a moment to reconnect after app switching. Retry
			// only the read, never the one-time WebAuthn verification.
			const response = await fetch(`${basePath}/get-session?disableCookieCache=true`, {
				credentials: 'same-origin', cache: 'no-store'
			}).catch(() => null);
			if (!response?.ok) continue;
			const state = await response.json().catch(() => null) as { session?: { id?: string }; user?: { profile?: { coreId?: string } } } | null;
			if (state?.session?.id === id && state.user) return state.user.profile?.coreId ? 'ready' : 'pending';
		}
	}
	throw Object.assign(new Error('Could not confirm your sign-in. Allow site cookies and try again.'), { code: 'SESSION_NOT_FOUND' });
}
