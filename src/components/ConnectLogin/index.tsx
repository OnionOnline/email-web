import React, {useEffect, useRef, useState} from 'react';
import {QRCodeSVG} from 'qrcode.react';
import styles from '../../pages/login.module.css';

type Credentials = {requestId: string; redeemSecret: string};
type Attempt = {controller: AbortController; credentials?: Credentials; timer?: ReturnType<typeof setTimeout>};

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
	if (!response.ok) throw new Error(response.status === 429
		? 'Too many attempts. Please wait a minute and try again.'
		: 'Connect sign-in could not be completed. Please try again.');
	return response.json() as Promise<T>;
}

export default function ConnectLogin({disabled, onBusyChange}: {disabled: boolean; onBusyChange: (busy: boolean) => void}): React.JSX.Element {
	const active = useRef<Attempt | null>(null);
	const button = useRef<HTMLButtonElement>(null);
	const [busy, setBusy] = useState(false);
	const [uri, setUri] = useState<string>();
	const [error, setError] = useState<string>();

	function stop(cancel = true): void {
		const attempt = active.current;
		active.current = null;
		if (!attempt) return;
		clearTimeout(attempt.timer);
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
		button.current?.focus();
	}

	async function start(): Promise<void> {
		if (active.current) return;
		const attempt: Attempt = {controller: new AbortController()};
		active.current = attempt;
		setBusy(true);
		onBusyChange(true);
		setError(undefined);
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

	const available = /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/.test(window.location.origin);
	return <div className={styles.connectLogin}>
		<button ref={button} className={styles.googleButton} type="button" disabled={disabled || busy || !available} onClick={() => void start()} aria-expanded={busy} aria-controls="connect-panel">
			<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="15" cy="9" r="7"/><circle cx="9" cy="15" r="7"/></svg>
			Connect Wallet
		</button>
		{!available && <p className={styles.terms}>Connect is available on the secure live site.</p>}
		{busy && <div id="connect-panel" className={styles.connectPanel}>
			<p role="status">{uri ? 'Scan with your wallet and approve sign-in.' : 'Preparing Connect…'}</p>
			{uri && <><QRCodeSVG value={uri} size={224} level="M" marginSize={4} title="Scan to sign in with Connect"/><a className={styles.continueButton} href={uri}>Open wallet</a></>}
			<button className={styles.cancelButton} type="button" onClick={cancel}>Cancel</button>
		</div>}
		{error && <p className={styles.error} role="alert">{error}</p>}
	</div>;
}
