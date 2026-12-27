import React, {useEffect, useRef, useState} from 'react';
import {QRCodeSVG} from 'qrcode.react';
import {authClient} from '../../lib/auth-client';
import {confirmedLogin, noPasskeyReturned, onPasskeyReturn} from '../../lib/passkey-flow';
import styles from '../../pages/login.module.css';

export type CorePassMode = 'login' | 'register' | 'waiting' | 'restore' | 'restore-wait' | 'restore-ready';
type RestoreChallenge = {restoreId: string; expiresAt: number; signaturePath: string; uri: string};
class RestoreRequestError extends Error {}
class PasskeyRequestError extends Error {}
const PASSKEY_CONNECTION_HELP = 'The passkey request did not finish. Enable CorePass as a passkey provider and set up fingerprint or Face ID in device settings, then choose CorePass and try again. If no passkey is offered, create or recover your account. When using another device, keep both devices nearby with Bluetooth on.';
const PASSKEY_GUIDES = [
	{label: 'Android', preview: '/img/passkey-guides/android-preview.png', animation: '/img/passkey-guides/android.gif'},
	{label: 'iOS', preview: '/img/passkey-guides/ios-preview.png', animation: '/img/passkey-guides/ios.gif'},
] as const;

async function postRestore<T>(path: string, body: object): Promise<T> {
	const response = await fetch(`/webauthn/restore${path}`, {
		method: 'POST',
		credentials: 'same-origin',
		cache: 'no-store',
		headers: {'Content-Type': 'application/json'},
		body: JSON.stringify(body),
	});
	const result = await response.json().catch(() => ({})) as T & {message?: string; error?: string};
	if (!response.ok) {
		const message = response.status === 429 ? 'Too many attempts. Please wait a minute and try again.'
			: response.status === 404 || response.status === 405 ? 'Account recovery is not available on this site.'
				: response.status >= 500 ? 'Account recovery is temporarily unavailable. Please try again later.'
					: result.message || result.error || 'Account recovery could not continue.';
		throw new RestoreRequestError(message);
	}
	return result;
}

function errorMessage(error: unknown, fallback: string): string {
	if (error instanceof Error) {
		if ('code' in error && error.code === 'CHALLENGE_NOT_FOUND') return 'The passkey request expired. Please try again.';
		if (error instanceof RestoreRequestError || error instanceof PasskeyRequestError) return error.message;
		if (('code' in error && error.code === 'ERROR_AUTHENTICATOR_GENERAL_ERROR') || error.name === 'UnknownError') return PASSKEY_CONNECTION_HELP;
		if (error.name === 'NotAllowedError' || /operation either timed out|was not allowed|biometric|fingerprint|authenticator was unable|devices? (?:couldn.t|could not|can.t|cannot) connect|bluetooth/i.test(error.message)) return PASSKEY_CONNECTION_HELP;
		if (error.name === 'AbortError' || /cancelled|canceled|aborted/i.test(error.message)) return 'The passkey prompt was closed. Try again when you’re ready.';
		if (error.name === 'NotSupportedError') return 'This browser cannot use passkeys. Try a supported browser.';
		if (error.name === 'InvalidStateError') return 'This passkey is already registered. Try signing in or choose another passkey.';
		if (error.name === 'TypeError' || /network|failed to fetch|offline/i.test(error.message)) return 'Check your connection and try again.';
		if (/too many|rate limit/i.test(error.message)) return 'Too many attempts. Please wait a minute and try again.';
	}
	return fallback;
}

function passkeyResultError(error: {code?: string; message?: string}, fallback: string): Error {
	if (error.code === 'AAGUID_NOT_ALLOWED') return new PasskeyRequestError('Choose CorePass as the passkey provider when you create your passkey.');
	if (error.code === 'CHALLENGE_NOT_FOUND') return new PasskeyRequestError('The passkey request expired. Please try again.');
	if (error.code === 'AUTH_CANCELLED' || error.code === 'ERROR_CEREMONY_ABORTED') return new PasskeyRequestError('The passkey prompt was closed. Try again when you’re ready.');
	if (error.code === 'ERROR_AUTHENTICATOR_GENERAL_ERROR') return new PasskeyRequestError(PASSKEY_CONNECTION_HELP);
	return new Error(error.message || fallback);
}

export default function CorePassLogin({pendingRegistration, mode, setMode}: {pendingRegistration: boolean; mode: CorePassMode; setMode: (mode: CorePassMode) => void}): React.JSX.Element {
	const [busy, setBusy] = useState(false);
	const [needsPasskey, setNeedsPasskey] = useState(false);
	const [error, setError] = useState<string>();
	const [challenge, setChallenge] = useState<RestoreChallenge>();
	const [selectedGuide, setSelectedGuide] = useState<(typeof PASSKEY_GUIDES)[number] | null>(null);
	const [guideRun, setGuideRun] = useState('');
	const guideDialog = useRef<HTMLDialogElement>(null);
	const guideReplayCount = useRef(0);
	const pollActive = useRef(true);
	const missingRegistrationChecks = useRef(0);
	const anonymousSessionStarted = useRef(pendingRegistration);

	function navigate(next: CorePassMode): void {
		setNeedsPasskey(false);
		setError(undefined);
		setMode(next);
	}

	useEffect(() => {pollActive.current = true; return () => {pollActive.current = false;};}, []);

	useEffect(() => {
		if (!pendingRegistration || !anonymousSessionStarted.current || mode !== 'login') return;
		let active = true;
		void fetch('/api/corepass/status', {credentials: 'same-origin', cache: 'no-store'})
			.then(async (response) => response.ok ? response.json() as Promise<{hasPasskey: boolean; coreId: string | null}> : null)
			.then((status) => {if (active && pollActive.current) setMode(status?.hasPasskey && !status.coreId ? 'waiting' : 'register');})
			.catch(() => {if (active && pollActive.current) setMode('register');});
		return () => {active = false;};
	}, [pendingRegistration, mode, setMode]);

	useEffect(() => {
		if (mode !== 'waiting') return;
		const startedAt = Date.now();
		let running = false;
		let active = true;
		const poll = async () => {
			if (running || !active || !pollActive.current || document.hidden) return;
			running = true;
			try {
				const response = await fetch('/api/corepass/status', {credentials: 'same-origin', cache: 'no-store'});
				if (!response.ok && response.status !== 401) return;
				const data = response.ok ? await response.json() as {registered: boolean; coreId: string | null; hasPasskey: boolean} : null;
				if (active && pollActive.current && data?.registered && data.coreId && data.hasPasskey) window.location.assign('/account');
				else if (active && pollActive.current && !data && ++missingRegistrationChecks.current >= 3) {
					anonymousSessionStarted.current = false;
					setError('We couldn’t finish creating your account. Maybe your account exists already. You can restore it.');
					setMode('register');
				}
			} catch {
				// A brief network interruption should not discard a pending registration.
			} finally {
				running = false;
				if (active && Date.now() - startedAt > 90_000) setError('Registration is still pending. Open CorePass to finish, or go back to sign in.');
			}
		};
		void poll();
		const stop = onPasskeyReturn(() => void poll());
		const timer = window.setInterval(() => void poll(), 2500);
		return () => {active = false; stop(); window.clearInterval(timer);};
	}, [mode]);

	useEffect(() => {
		if (mode !== 'restore-wait' || !challenge) return;
		let running = false;
		let active = true;
		const poll = async () => {
			if (running || !active || !pollActive.current || document.hidden) return;
			if (Date.now() >= challenge.expiresAt * 1000) {
				setError('Your recovery request has expired. Please start a new one.');
				setMode('restore');
				return;
			}
			running = true;
			try {
				const result = await postRestore<{ok: boolean; status: string}>('/complete', {restoreId: challenge.restoreId});
				if (active && pollActive.current && result.ok && result.status === 'completed') setMode('restore-ready');
			} catch (cause) {
				if (active && pollActive.current) {setError(errorMessage(cause, 'We couldn’t check your recovery request. Please start again.')); setMode('restore');}
			} finally {running = false;}
		};
		const stop = onPasskeyReturn(() => void poll());
		const timer = window.setInterval(() => void poll(), 2500);
		return () => {active = false; stop(); window.clearInterval(timer);};
	}, [mode, challenge]);

	async function login(): Promise<void> {
		if (busy) return;
		setNeedsPasskey(false); setError(undefined); setBusy(true);
		try {
			const state = await confirmedLogin(await authClient.signIn.passkey(), '/api/auth');
			if (state === 'ready') window.location.assign('/account');
			else { setMode('waiting'); setBusy(false); }
		} catch (cause) {
			const missing = noPasskeyReturned(cause);
			setNeedsPasskey(missing);
			setError(missing ? 'No passkey was returned. Choose your saved Core ID, or create an account if you’re new here. For an existing account, try the device you registered with or recover access.' : errorMessage(cause, 'We couldn’t confirm your sign-in. Allow cookies for this site and try again.'));
			setBusy(false);
		}
	}

	async function register(): Promise<void> {
		if (busy) return;
		setError(undefined); setBusy(true); missingRegistrationChecks.current = 0;
		try {
			if (!anonymousSessionStarted.current) {
				const started = await authClient.signIn.anonymous();
				if (started.error) throw new Error(started.error.message || 'Could not start registration.');
				anonymousSessionStarted.current = true;
			}
			const added = await authClient.passkey.addPasskey({name: 'CorePass'});
			if (added.error) throw passkeyResultError(added.error, 'Could not add a CorePass passkey.');
			setMode('waiting');
		} catch (cause) {
			setError(errorMessage(cause, 'We couldn’t create your account. Maybe your account exists already. You can restore it.'));
		} finally {setBusy(false);}
	}

	async function beginRestore(): Promise<void> {
		setError(undefined); setBusy(true);
		try {
			const result = await postRestore<{restoreId: string; expiresAt: number; signaturePath: string}>('/init', {});
			const url = `${window.location.origin}/webauthn/restore`;
			const uri = `corepass://passkey-restore?restoreId=${encodeURIComponent(result.restoreId)}&url=${encodeURIComponent(url)}&signaturePath=${encodeURIComponent(result.signaturePath)}`;
			setChallenge({...result, uri});
			setMode('restore-wait');
		} catch (cause) {
			setError(errorMessage(cause, 'We couldn’t start account recovery. Please try again.'));
		} finally {setBusy(false);}
	}

	async function finishRestore(): Promise<void> {
		setError(undefined); setBusy(true);
		try {
			const added = await authClient.passkey.addPasskey({name: 'CorePass'});
			if (added.error) throw passkeyResultError(added.error, 'Could not add your replacement passkey.');
			window.location.assign('/account');
		} catch (cause) {
			setError(errorMessage(cause, 'We couldn’t add your new passkey. Please try again.'));
			setBusy(false);
		}
	}

	async function switchMethod(): Promise<void> {
		await authClient.signOut();
		window.location.assign('/login');
	}

	function backToLogin(): void {
		setError(undefined);
		if (anonymousSessionStarted.current) void switchMethod();
		else setMode('login');
	}

	function openGuide(guide: (typeof PASSKEY_GUIDES)[number]): void {
		// A unique URL gives the GIF a new animation timeline even when the browser cached an earlier play.
		setGuideRun(`${Date.now()}-${++guideReplayCount.current}`);
		setSelectedGuide(guide);
		guideDialog.current?.showModal();
	}

	return <div className={styles.corepassLogin}>
		{error && <p className={styles.error} role="alert">{error}</p>}
		{mode === 'login' && <>
			{needsPasskey && <button className={styles.corepassButton} disabled={busy} type="button" onClick={() => navigate('register')}>Create an account</button>}
			<button className={styles.corepassButton} type="button" onClick={() => void login()} disabled={busy}><img src="/img/corepass.svg" width="24" height="24" alt=""/>{busy ? 'Opening CorePass…' : 'Continue with CorePass'}</button>
			<div className={styles.corepassLinks}>{!needsPasskey && <button type="button" disabled={busy} onClick={() => navigate('register')}>Create an account</button>}<button type="button" disabled={busy} onClick={() => navigate('restore')}>Recover account</button></div>
		</>}
		{mode === 'register' && <div className={styles.corepassPanel}>
			<button className={styles.corepassButton} type="button" onClick={() => void register()} disabled={busy}><img src="/img/corepass.svg" width="24" height="24" alt=""/>{busy ? 'Creating passkey…' : 'Register with CorePass'}</button>
			<button className={styles.textButton} type="button" disabled={busy} onClick={backToLogin}>Back to sign in</button>
			<div className={styles.passkeyGuides} aria-label="Set CorePass as your default passkey provider">
				<p>Set CorePass as your default passkey provider</p>
				<div className={styles.passkeyGuideGrid}>{PASSKEY_GUIDES.map((guide) => <button key={guide.label} className={styles.passkeyGuideButton} type="button" onClick={() => openGuide(guide)} aria-label={`Play ${guide.label} CorePass passkey guide`}><img src={guide.preview} alt="" width="320" height="370"/><span>{guide.label} guide <span aria-hidden="true">↗</span></span></button>)}</div>
			</div>
		</div>}
		{mode === 'waiting' && <div className={styles.corepassPanel} role="status"><h2>Finish in CorePass</h2><p>Your passkey is ready. Approve the Core ID request in CorePass. You’ll be taken to your account when verification is complete.</p><button className={styles.textButton} type="button" onClick={() => void switchMethod()}>Back to sign in</button></div>}
		{mode === 'restore' && <div className={styles.corepassPanel}><p>Use the Core ID linked to your account. Approving recovery replaces this account’s passkeys. CorePass may also remove saved passkeys for other sites using the same Core ID on this phone.</p><button className={styles.corepassButton} type="button" onClick={() => void beginRestore()} disabled={busy}>{busy ? 'Preparing recovery…' : 'Start recovery'}</button><button className={styles.textButton} type="button" disabled={busy} onClick={backToLogin}>Back to sign in</button></div>}
		{mode === 'restore-wait' && challenge && <div className={styles.corepassPanel}><h2>Approve in CorePass</h2><p>Scan this code with CorePass or open the app on this device. Approve the recovery request there.</p><QRCodeSVG value={challenge.uri} size={210} level="M" marginSize={4} title="CorePass account recovery"/><a className={styles.continueButton} href={challenge.uri}>Open CorePass</a><p role="status">Waiting for approval…</p><button className={styles.textButton} type="button" onClick={() => navigate('restore')}>Cancel</button></div>}
		{mode === 'restore-ready' && <div className={styles.corepassPanel}><h2>Identity verified</h2><p>Create a replacement CorePass passkey to regain access to your aliases.</p><button className={styles.corepassButton} type="button" onClick={() => void finishRestore()} disabled={busy}>{busy ? 'Adding passkey…' : 'Add replacement passkey'}</button></div>}
		{(mode === 'login' || mode === 'register' || mode === 'restore-ready') && <div className={styles.corepassHelp}>
			<a href="https://corepass.net/" target="_blank" rel="noopener noreferrer">Get CorePass <span aria-hidden="true">↗</span></a>
			<a className={styles.passkeySetupLink} href="https://corepass.net/passkey/" target="_blank" rel="noopener noreferrer">How to set up a passkey <span aria-hidden="true">↗</span></a>
		</div>}
		<dialog ref={guideDialog} className={styles.passkeyGuideDialog} onClose={() => setSelectedGuide(null)} onClick={(event) => {if (event.target === event.currentTarget) guideDialog.current?.close();}} aria-label={selectedGuide ? `${selectedGuide.label} CorePass passkey guide` : 'CorePass passkey guide'}>
			{selectedGuide && <><div className={styles.passkeyGuideDialogHeader}><strong>{selectedGuide.label}: choose CorePass for passkeys</strong><button type="button" onClick={() => guideDialog.current?.close()} aria-label="Close guide">×</button></div><img key={guideRun} src={`${selectedGuide.animation}?replay=${guideRun}`} alt={`Animated steps to set CorePass as the passkey provider on ${selectedGuide.label}`} width="415" height="480"/></>}
		</dialog>
	</div>;
}
