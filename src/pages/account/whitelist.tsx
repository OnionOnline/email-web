import React from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Head from '@docusaurus/Head';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {ArrowLeft} from 'lucide-react';
import {authClient, getAuthUser} from '../../lib/auth-client';
import {CustomWhitelist} from './aliases';
import styles from '../account.module.css';

function WhitelistPage(): React.JSX.Element {
	const {data, isPending} = authClient.useSession();
	const user = getAuthUser(data);
	if (isPending) return <div className={styles.center}>Loading your whitelist…</div>;
	if (!user || user.isAnonymous) return <div className={styles.center}><h1>Sign in required</h1><Link className={styles.primaryLink} to="/login">Sign in</Link></div>;
	return <main className={styles.page}><div className="container">
		<header className={styles.header}><div><p className={styles.kicker}>User area</p><h1>Sender whitelists</h1><Link className={styles.iconLink} to="/account"><ArrowLeft size={17} aria-hidden="true"/>Dashboard</Link></div></header>
		<CustomWhitelist/>
	</div></main>;
}

export default function Whitelist(): React.JSX.Element {
	return <Layout title="Sender whitelists" description="Manage sender exceptions for your Onion Email aliases."><Head><meta name="robots" content="noindex, nofollow" /></Head><BrowserOnly fallback={<div className={styles.center}>Loading your whitelist…</div>}>{() => <WhitelistPage/>}</BrowserOnly></Layout>;
}
