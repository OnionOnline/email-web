import React, {useEffect, useRef} from 'react';
import {MailCheck, RefreshCw, Send} from 'lucide-react';
import styles from './styles.module.css';

type Props = {
	email: string;
	status: 'missing' | 'pending' | 'sent';
	busy: boolean;
	error?: string;
	onCancel: () => void;
	onCheck: () => void;
	onRequest: () => void;
	onResend: () => void;
};

export default function DestinationVerificationDialog({email, status, busy, error, onCancel, onCheck, onRequest, onResend}: Props): React.JSX.Element {
	const dialogRef = useRef<HTMLElement>(null);
	const cancelRef = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		cancelRef.current?.focus();
		return () => previous?.focus();
	}, []);
	function handleKeyDown(event: React.KeyboardEvent<HTMLElement>): void {
		if (event.key === 'Escape' && !busy) {event.preventDefault(); onCancel();}
		if (event.key !== 'Tab') return;
		const buttons = dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
		if (!buttons?.length) return;
		if (event.shiftKey && document.activeElement === buttons[0]) {event.preventDefault(); buttons[buttons.length - 1].focus();}
		else if (!event.shiftKey && document.activeElement === buttons[buttons.length - 1]) {event.preventDefault(); buttons[0].focus();}
	}
	return <div className={styles.backdrop} role="presentation" onMouseDown={event => {if (event.target === event.currentTarget && !busy) onCancel();}}>
		<section ref={dialogRef} className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="destination-verification-title" aria-describedby="destination-verification-description" onKeyDown={handleKeyDown}>
			<span className={styles.icon}><MailCheck size={23} aria-hidden="true"/></span>
			<p className={styles.eyebrow}>Forwarding destination</p>
			<h2 id="destination-verification-title">Verify your email address</h2>
			<p id="destination-verification-description">{status === 'missing' ? 'This address needs verification before it can receive forwarded mail.' : 'Cloudflare has sent a verification link to this address. Open the link, then check the status here.'}</p>
			<strong className={styles.address}>{email}</strong>
			{status !== 'missing' && <p className={styles.hint}>Check your inbox and spam folder. An address verified earlier in this account is accepted automatically.</p>}
			{error && <p className={styles.error} role="alert">{error}</p>}
			<div className={styles.actions}><button ref={cancelRef} className={styles.secondary} type="button" disabled={busy} onClick={onCancel}>Back</button>{status !== 'missing'&&<button className={styles.secondary} type="button" disabled={busy} onClick={onResend}><Send size={17} aria-hidden="true"/>Resend email</button>}<button className={styles.primary} type="button" disabled={busy} onClick={status === 'missing' ? onRequest : onCheck}>{status === 'missing' ? <Send size={17} aria-hidden="true"/> : <RefreshCw size={17} aria-hidden="true"/>}{busy ? 'Please wait…' : status === 'missing' ? 'Send verification email' : 'I verified it — check again'}</button></div>
		</section>
	</div>;
}
