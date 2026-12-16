import React, {useEffect, useRef, useState} from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Link from '@docusaurus/Link';
import {blo} from '@blockchainhub/blo';
import ICAN from '@blockchainhub/ican';
import {Check, ChevronDown, Copy, LayoutDashboard, LogOut, Mail, Plus, Settings, ShieldCheck} from 'lucide-react';
import {authClient, getAuthUser} from '../../../lib/auth-client';
import styles from './styles.module.css';

function AccountMenu(): React.JSX.Element {
	const {data, isPending} = authClient.useSession();
	const user = getAuthUser(data);
	const menu = useRef<HTMLDetailsElement>(null);
	const copyResetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const [copyState, setCopyState] = useState<'copied' | 'failed' | null>(null);
	useEffect(() => {
		function closeOutside(event: PointerEvent): void {
			if (menu.current && !menu.current.contains(event.target as Node)) menu.current.open = false;
		}
		function closeOnEscape(event: KeyboardEvent): void {
			if (event.key === 'Escape' && menu.current?.open) {
				menu.current.open = false;
				menu.current.querySelector('summary')?.focus();
			}
		}
		document.addEventListener('pointerdown', closeOutside);
		document.addEventListener('keydown', closeOnEscape);
		return () => {
			document.removeEventListener('pointerdown', closeOutside);
			document.removeEventListener('keydown', closeOnEscape);
			if (copyResetTimer.current) clearTimeout(copyResetTimer.current);
		};
	}, []);
	if (isPending) return <span className={styles.placeholder} aria-label="Checking session"/>;
	if (!user || user.isAnonymous) return <Link className="navbar__link navbar-sign-in-button" to="/login">Sign in</Link>;
	const identity = (user.coreId ?? user.id).toLowerCase();
	const electronicId = user.coreId ? ICAN.electronicFormat(user.coreId) : null;
	const shortId = electronicId ? ICAN.shortFormat(electronicId, '…', 4, 4, 2) : 'Account';
	const longerId = electronicId ? ICAN.shortFormat(electronicId, '…', 4, 4, 3) : null;
	async function copyCoreId(): Promise<void> {
		if (!electronicId) return;
		if (copyResetTimer.current) clearTimeout(copyResetTimer.current);
		try {
			await navigator.clipboard.writeText(electronicId);
			setCopyState('copied');
		} catch {
			setCopyState('failed');
		}
		copyResetTimer.current = setTimeout(() => {setCopyState(null); copyResetTimer.current = null;}, 2000);
	}
	return <details className={styles.menu} ref={menu} onToggle={(event)=>{if(!event.currentTarget.open){if(copyResetTimer.current)clearTimeout(copyResetTimer.current);copyResetTimer.current=null;setCopyState(null);}}}>
		<summary aria-label={`Account menu, ${shortId}`}><img src={blo(identity, {size: 40})} alt="" width="32" height="32"/><span className={styles.shortId}>{shortId}</span><ChevronDown className={styles.chevron} size={16} aria-hidden="true"/></summary>
		<div className={styles.dropdown}>
			{longerId && <div className={styles.coreIdBlock}><span className={styles.coreIdLabel}>Core ID</span><div className={styles.coreIdRow}><code title={electronicId ?? undefined}>{longerId}</code><button type="button" className={styles.copyButton} onClick={() => void copyCoreId()} aria-label={copyState==='copied'?'Core ID copied':'Copy full Core ID in electronic format'} title={copyState==='copied'?'Copied':'Copy full Core ID'}>{copyState==='copied'?<Check size={17} aria-hidden="true"/>:<Copy size={17} aria-hidden="true"/>}</button></div>{copyState==='failed'&&<span className={styles.copyError} role="status">Could not copy Core ID.</span>}</div>}
			<Link to="/account" onClick={() => {if (menu.current) menu.current.open = false;}}><LayoutDashboard size={17} aria-hidden="true"/>Dashboard</Link>
			<Link to="/account/aliases" onClick={() => {if (menu.current) menu.current.open = false;}}><Mail size={17} aria-hidden="true"/>Email aliases</Link>
			<Link to="/account/order" onClick={() => {if (menu.current) menu.current.open = false;}}><Plus size={17} aria-hidden="true"/>Order new alias</Link>
			<Link to="/account/whitelist" onClick={() => {if (menu.current) menu.current.open = false;}}><ShieldCheck size={17} aria-hidden="true"/>Sender whitelists</Link>
			<Link to="/account/settings" onClick={() => {if (menu.current) menu.current.open = false;}}><Settings size={17} aria-hidden="true"/>Settings</Link>
			<button type="button" onClick={() => void authClient.signOut({fetchOptions: {onSuccess: () => window.location.assign('/')}})}><LogOut size={17} aria-hidden="true"/>Sign out</button>
		</div>
	</details>;
}

export default function AccountNavbarItem(): React.JSX.Element {
	return <BrowserOnly fallback={<span className={styles.placeholder} aria-label="Checking session"/>}>{() => <AccountMenu/>}</BrowserOnly>;
}
