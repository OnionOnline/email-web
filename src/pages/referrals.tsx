import React, {useEffect, useState} from 'react';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {ArrowRight, Check, CheckCircle2, Copy, Plus, Share2, Trash2} from 'lucide-react';
import {MAX_REFERRALS, normalizeReferrals} from '../lib/referrals';
import styles from './referrals.module.css';

function ReferralGenerator(): React.JSX.Element {
	const [inputs, setInputs] = useState(['']);
	const [status, setStatus] = useState('');
	const [copied, setCopied] = useState(false);
	const [shareAvailable, setShareAvailable] = useState(false);
	const values = inputs.map(value => value.trim());
	const normalized = values.map(value => {
		const result = /^CB[0-9A-Z]{42}$/.test(value) ? normalizeReferrals([value]) : null;
		return result?.length === 1 ? result[0] : null;
	});
	const referrals = normalized.every(Boolean) ? normalizeReferrals(values) : null;
	const link = referrals ? `https://onion.email/?ref=${referrals.join(',')}` : '';

	useEffect(() => {
		if (!copied) return;
		const timer = window.setTimeout(() => setCopied(false), 2500);
		return () => window.clearTimeout(timer);
	}, [copied]);
	useEffect(() => setShareAvailable(typeof navigator.share === 'function'), []);

	function update(index: number, value: string): void {
		setInputs(current => current.map((entry, position) => position === index ? value.toUpperCase().slice(0, 44) : entry));
		setStatus('');
		setCopied(false);
	}

	async function copyLink(): Promise<boolean> {
		if (!link) return false;
		try {
			let success = false;
			if (navigator.clipboard?.writeText) {
				try {await navigator.clipboard.writeText(link); success = true;} catch { /* Try the selection fallback. */ }
			}
			if (!success) {
				const field = document.createElement('textarea');
				field.value = link;
				field.style.position = 'fixed';
				field.style.opacity = '0';
				document.body.appendChild(field);
				try {field.select(); success = document.execCommand('copy');} finally {field.remove();}
				if (!success) throw new Error('Copy unavailable');
			}
			setCopied(true);
			setStatus('Referral link copied.');
			return true;
		} catch {
			setStatus('Could not copy the link. Select the link above and copy it manually.');
			return false;
		}
	}

	async function shareLink(): Promise<void> {
		if (!link) return;
		if (!navigator.share) {
			setStatus('The share menu is unavailable in this browser. Use Copy link instead.');
			return;
		}
		try {
			await navigator.share({title: 'Onion Email referral', url: link});
			setStatus('Referral link shared.');
		} catch (error) {
			if (error instanceof Error && error.name !== 'AbortError') setStatus('Could not open sharing. Try copying the link.');
		}
	}

	return <div className={styles.generator}>
		<div className={styles.generatorIntro}><div><p className={styles.kicker}>Referral link generator</p><h2>Make a link to share.</h2><p>Add one to five different 44-character mainnet Core IDs. We check each ID’s format and checksum before creating the link.</p></div><span className={styles.count}>{inputs.length} / {MAX_REFERRALS} IDs</span></div>
		<div className={styles.inputList}>{inputs.map((value, index) => {
			const duplicate = normalized[index] !== null && normalized.some((other, position) => position !== index && other === normalized[index]);
			const invalid = values[index].length > 0 && (!normalized[index] || duplicate);
			return <div className={styles.inputRow} key={index}><div className={styles.field}><label htmlFor={`referral-core-id-${index}`}>Core ID {index + 1}</label><input id={`referral-core-id-${index}`} value={value} onChange={event => update(index, event.target.value)} placeholder="CB…" minLength={44} maxLength={44} pattern="CB[0-9A-Z]{42}" autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-invalid={invalid} aria-describedby={invalid ? `referral-error-${index}` : undefined}/>{invalid && <small id={`referral-error-${index}`} className={styles.fieldError}>{duplicate ? 'This Core ID is already in the list.' : 'Enter a valid 44-character mainnet Core ID with a correct checksum.'}</small>}</div>{inputs.length > 1 && <button className={styles.removeButton} type="button" aria-label={`Remove Core ID ${index + 1}`} onClick={() => {setInputs(current => current.filter((_, position) => position !== index)); setStatus(''); setCopied(false);}}><Trash2 size={18} aria-hidden="true"/></button>}</div>;
		})}</div>
		{inputs.length < MAX_REFERRALS && <button className={styles.addButton} type="button" onClick={() => {setInputs(current => [...current, '']); setStatus(''); setCopied(false);}}><Plus size={18} aria-hidden="true"/>Add another Core ID</button>}
		<div className={styles.generated}><div><span>Referral link</span><code>{link || 'Enter valid Core IDs to generate a link'}</code></div><div className={styles.generatorActions}><button type="button" disabled={!link} onClick={() => void copyLink()}>{copied ? <Check size={18} aria-hidden="true"/> : <Copy size={18} aria-hidden="true"/>}{copied ? 'Copied' : 'Copy link'}</button>{shareAvailable && <button type="button" disabled={!link} title="Open the system share menu" onClick={() => void shareLink()}><Share2 size={18} aria-hidden="true"/>Share</button>}</div></div>
		<p className={styles.generatorNote}>IDs are included in the order shown. When someone opens this link, the IDs stay pending in their browser tab for 15 minutes while they sign in or register.</p>
		{status && <p className={styles.generatorStatus} role="status">{status}</p>}
	</div>;
}

export default function Referrals(): React.JSX.Element {
	return <Layout title="Referral links" description="Learn how to share an Onion Email referral link using one or more valid Core IDs.">
		<main className={styles.page}>
			<section className={styles.hero}><div className="container">
				<p className={styles.kicker}>Referral links</p>
				<h1>Pass your Core ID along.</h1>
				<p className={styles.lead}>Add your full Core ID to an Onion Email link. When someone follows it and later pays for an alias with CorePort, your referral ID is passed to CorePort with that purchase.</p>
				<a className={styles.heroLink} href="#make-link">How to make a link <ArrowRight size={18} aria-hidden="true"/></a>
			</div></section>

			<section className={styles.section} id="make-link"><div className="container">
				<div className={styles.sectionHeading}><p className={styles.kicker}>The format</p><h2>Use <code>ref</code> in the URL.</h2><p>Start with any Onion Email page, add <code>?ref=</code>, then append a full Core ID in electronic format.</p></div>
				<div className={styles.example}><span>One Core ID</span><code>https://onion.email/?ref=YOUR_FULL_CORE_ID</code></div>
				<div className={styles.example}><span>Several Core IDs</span><code>https://onion.email/?ref=FIRST_CORE_ID,SECOND_CORE_ID</code></div>
				<p className={styles.hint}>Use a comma between IDs. If the page URL already has a query string, add <code>&amp;ref=</code> instead of <code>?ref=</code>.</p>
			</div></section>

			<section className={styles.generatorSection}><div className="container"><ReferralGenerator/></div></section>

			<section className={styles.finishSection}><div className={`container ${styles.finish}`}><CheckCircle2 size={25} aria-hidden="true"/><div><h2>Share the link before registration or purchase.</h2><p>The visitor can sign in or register after opening it. The referral stays pending in that browser tab for 15 minutes; sign in or register in time for it to be saved to the account.</p></div><Link to="/pricing">View pricing <ArrowRight size={17} aria-hidden="true"/></Link></div></section>
		</main>
	</Layout>;
}
