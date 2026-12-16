import React, {useEffect, useRef} from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Link from '@docusaurus/Link';
import {blo} from '@blockchainhub/blo';
import {authClient, getAuthUser} from '../../../lib/auth-client';
import styles from './styles.module.css';

function AccountMenu(): React.JSX.Element {
	const {data, isPending} = authClient.useSession();
	const user = getAuthUser(data);
	const menu = useRef<HTMLDetailsElement>(null);
	useEffect(() => {
		function closeOutside(event: PointerEvent): void {
			if (menu.current && !menu.current.contains(event.target as Node)) menu.current.open = false;
		}
		document.addEventListener('pointerdown', closeOutside);
		return () => document.removeEventListener('pointerdown', closeOutside);
	}, []);
	if (isPending) return <span className={styles.placeholder} aria-label="Checking session"/>;
	if (!user || user.isAnonymous) return <Link className="navbar__link navbar-sign-in-button" to="/login">Sign in</Link>;
	const identity = (user.coreId ?? user.id).toLowerCase();
	const shortId = user.coreId ? `${user.coreId.slice(0, 6)}…${user.coreId.slice(-4)}` : 'Account';
	return <details className={styles.menu} ref={menu}>
		<summary aria-label={`Account menu, ${shortId}`}><img src={blo(identity, {size: 40})} alt="" width="32" height="32"/><span>{shortId}</span><span className={styles.chevron} aria-hidden="true">⌄</span></summary>
		<div className={styles.dropdown}>
			{user.coreId && <span className={styles.fullId} title={user.coreId}>{user.coreId}</span>}
			<Link to="/account" onClick={() => {if (menu.current) menu.current.open = false;}}>Email aliases</Link>
			<Link to="/account/whitelist" onClick={() => {if (menu.current) menu.current.open = false;}}>Custom whitelist</Link>
			<button type="button" onClick={() => void authClient.signOut({fetchOptions: {onSuccess: () => window.location.assign('/')}})}>Sign out</button>
		</div>
	</details>;
}

export default function AccountNavbarItem(): React.JSX.Element {
	return <BrowserOnly fallback={<Link className="navbar__link navbar-sign-in-button" to="/login">Sign in</Link>}>{() => <AccountMenu/>}</BrowserOnly>;
}
