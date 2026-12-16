import React, {useEffect, useRef} from 'react';
import {AlertTriangle, Trash2} from 'lucide-react';
import styles from './styles.module.css';

type Props = {
	title: string;
	description: React.ReactNode;
	confirmLabel: string;
	onCancel: () => void;
	onConfirm: () => void;
	busy?: boolean;
	destructive?: boolean;
};

export default function ConfirmDialog({title, description, confirmLabel, onCancel, onConfirm, busy = false, destructive = false}: Props): React.JSX.Element {
	const dialogRef = useRef<HTMLElement>(null);
	const cancelRef = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		cancelRef.current?.focus();
		return () => previousFocus?.focus();
	}, []);
	function handleKeyDown(event: React.KeyboardEvent<HTMLElement>): void {
		if (event.key === 'Escape' && !busy) {
			event.preventDefault();
			onCancel();
		}
		if (event.key !== 'Tab') return;
		const controls = dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
		if (!controls?.length) return;
		const first = controls[0];
		const last = controls[controls.length - 1];
		if (event.shiftKey && document.activeElement === first) {event.preventDefault(); last.focus();}
		else if (!event.shiftKey && document.activeElement === last) {event.preventDefault(); first.focus();}
	}
	return <div className={styles.backdrop} role="presentation" onMouseDown={event => {if (event.target === event.currentTarget && !busy) onCancel();}}>
		<section ref={dialogRef} className={styles.dialog} role="dialog" aria-modal="true" aria-label={title} onKeyDown={handleKeyDown}>
			<span className={styles.icon}>{destructive ? <Trash2 size={21} aria-hidden="true"/> : <AlertTriangle size={21} aria-hidden="true"/>}</span>
			<h2>{title}</h2>
			<p>{description}</p>
			<div className={styles.actions}><button ref={cancelRef} className={styles.cancel} type="button" disabled={busy} onClick={onCancel}>Cancel</button><button className={destructive ? styles.destructive : styles.confirm} type="button" disabled={busy} onClick={onConfirm}>{busy ? 'Please wait…' : confirmLabel}</button></div>
		</section>
	</div>;
}
