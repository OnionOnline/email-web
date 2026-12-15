import React, {useEffect, useRef, useState} from 'react';
import {QRCodeSVG} from 'qrcode.react';
import styles from '../../pages/login.module.css';

type Credentials = {requestId: string; redeemSecret: string};
type Attempt = {controller: AbortController; credentials?: Credentials; timer?: ReturnType<typeof setTimeout>; stopLaunchCheck?: () => void};

async function request<T>(path: string, body?: object, signal?: AbortSignal): Promise<T> {
	const response = await fetch(`/api/auth/wallet-connect/${path}`, {
		method: body === undefined ? 'GET' : 'POST',
		credentials: 'same-origin',
		cache: 'no-store',
		headers: body === undefined ? undefined : {'Content-Type': 'application/json'},
		body: body === undefined ? undefined : JSON.stringify(body),
		signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
		keepalive: path === 'deny',
	});
	if (path === 'create' && (response.status === 404 || response.status === 405 || (response.ok && !response.headers.get('content-type')?.includes('application/json')))) {
		throw new Error('Connect is not available on this site. Open https://onion.email/login to sign in with your wallet.');
	}
	if (!response.ok) throw new Error(response.status === 429
		? 'Too many attempts. Please wait a minute and try again.'
		: 'Connect sign-in could not be completed. Please try again.');
	return response.json() as Promise<T>;
}

export default function ConnectLogin({disabled, comingSoon = false, onBusyChange}: {disabled: boolean; comingSoon?: boolean; onBusyChange: (busy: boolean) => void}): React.JSX.Element {
	const active = useRef<Attempt | null>(null);
	const button = useRef<HTMLButtonElement>(null);
	const [busy, setBusy] = useState(false);
	const [uri, setUri] = useState<string>();
	const [error, setError] = useState<string>();
	const [launchError, setLaunchError] = useState<string>();

	function stop(cancel = true): void {
		const attempt = active.current;
		active.current = null;
		if (!attempt) return;
		clearTimeout(attempt.timer);
		attempt.stopLaunchCheck?.();
		attempt.controller.abort();
		if (cancel && attempt.credentials) void request('deny', attempt.credentials).catch(() => {});
		attempt.credentials = undefined;
	}

	useEffect(() => {
		const cleanup = () => stop();
		window.addEventListener('pagehide', cleanup);
		return () => {window.removeEventListener('pagehide', cleanup); cleanup();};
	}, []);

	function cancel(): void {
		stop();
		setBusy(false);
		onBusyChange(false);
		setUri(undefined);
		setLaunchError(undefined);
		button.current?.focus();
	}

	function openWallet(event: React.MouseEvent<HTMLAnchorElement>): void {
		event.preventDefault();
		const attempt = active.current;
		if (!attempt || !uri) return;
		attempt.stopLaunchCheck?.();
		setLaunchError(undefined);
		const message = 'Could not confirm that your wallet opened. Make sure a wallet that supports connect:// is installed, allow the browser to open it, and try again, or scan the QR code with your wallet.';
		// Browsers provide no reliable result for external protocol launches.
		// Leaving the page is only a hint; authentication still requires approval.
		function cleanup(): void {
			clearTimeout(timer);
			window.removeEventListener('blur', leavePage);
			document.removeEventListener('visibilitychange', visibilityChanged);
			if (attempt) attempt.stopLaunchCheck = undefined;
		}
		function leavePage(): void {
			cleanup();
			if (active.current === attempt) setLaunchError(undefined);
		}
		function visibilityChanged(): void {
			if (document.hidden) leavePage();
		}
		const timer = setTimeout(() => {
			// Keep listening in case a browser prompt delays the handoff.
			if (active.current === attempt && !document.hidden && document.hasFocus()) setLaunchError(message);
		}, 4000);
		attempt.stopLaunchCheck = cleanup;
		window.addEventListener('blur', leavePage);
		document.addEventListener('visibilitychange', visibilityChanged);
		try {
			window.location.assign(uri);
		} catch {
			cleanup();
			setLaunchError(message);
		}
	}

	async function start(): Promise<void> {
		if (comingSoon || disabled || active.current) return;
		const attempt: Attempt = {controller: new AbortController()};
		active.current = attempt;
		setBusy(true);
		onBusyChange(true);
		setError(undefined);
		setLaunchError(undefined);
		function fail(cause: unknown): void {
			if (active.current !== attempt) return;
			cancel();
			setError(cause instanceof Error ? cause.message : 'Connect sign-in failed. Please try again.');
		}
		try {
			const created = await request<Credentials & {connectUri: string; expiresAt: string}>('create', {}, attempt.controller.signal);
			if (active.current !== attempt) return;
			attempt.credentials = {requestId: created.requestId, redeemSecret: created.redeemSecret};
			const expiresAt = Date.parse(created.expiresAt);
			if (!created.connectUri.startsWith('connect://') || !Number.isFinite(expiresAt)) throw new Error('Could not prepare Connect. Please try again.');
			// Only the public URI enters the QR; the redemption secret stays in memory.
			setUri(created.connectUri);
			async function poll(): Promise<void> {
				if (active.current !== attempt) return;
				try {
					if (Date.now() >= expiresAt) throw new Error('This request expired. Please connect again.');
					const result = await request<{status: string}>(`status?requestId=${encodeURIComponent(created.requestId)}`, undefined, attempt.controller.signal);
					if (active.current !== attempt) return;
					if (result.status === 'APPROVED') {
						await request('redeem', attempt.credentials, attempt.controller.signal);
						if (active.current !== attempt) return;
						stop(false);
						window.location.assign('/account');
						return;
					}
					if (result.status !== 'PENDING') throw new Error('This request is no longer active. Please connect again.');
					attempt.timer = setTimeout(() => void poll(), 2500);
				} catch (cause) {fail(cause);}
			}
			attempt.timer = setTimeout(() => void poll(), 2500);
		} catch (cause) {fail(cause);}
	}

	return <div className={styles.connectLogin}>
		<button ref={button} className={styles.walletButton} type="button" disabled={comingSoon || disabled || busy} onClick={() => void start()} aria-busy={busy} aria-expanded={busy} aria-controls="connect-panel">
			<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><path d="M10.4 21.9a10 10 0 0 0 9.9-15"/><path d="M13.6 2.1a10 10 0 0 0-9.9 15"/></svg>
			{busy ? (uri ? 'Waiting for wallet…' : 'Preparing Connect…') : 'Connect Wallet'}
			{comingSoon && <span className={styles.comingSoonBadge}>Comming soon</span>}
		</button>
		{busy && <div id="connect-panel" className={styles.connectPanel}>
			<p role="status">{uri ? 'Scan with your wallet and approve sign-in.' : 'Preparing Connect…'}</p>
			{uri && <><QRCodeSVG value={uri} size={224} level="M" marginSize={4} title="Scan to sign in with Connect"/><a className={styles.continueButton} href={uri} onClick={openWallet}>Open wallet</a></>}
			{launchError && <p className={styles.error} role="alert">{launchError}</p>}
			<button className={styles.cancelButton} type="button" onClick={cancel}>Cancel</button>
		</div>}
		{error && <p className={styles.error} role="alert">{error}</p>}
	</div>;
}
