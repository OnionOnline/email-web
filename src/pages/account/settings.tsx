import React from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Head from '@docusaurus/Head';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {ArrowLeft} from 'lucide-react';
import NotificationEmail from '../../components/NotificationEmail';
import {authClient,getAuthUser} from '../../lib/auth-client';
import styles from '../account.module.css';

function SettingsContent():React.JSX.Element {
	const {data,isPending}=authClient.useSession();
	const user=getAuthUser(data);
	if(isPending)return <div className={styles.center}>Loading your settings…</div>;
	if(!user||user.isAnonymous)return <div className={styles.center}><h1>Sign in required</h1><Link className={styles.primaryLink} to="/login">Sign in</Link></div>;
	return <main className={styles.page}><div className="container"><header className={styles.header}><div><p className={styles.kicker}>Your account</p><h1>Settings</h1><Link className={styles.iconLink} to="/account"><ArrowLeft size={17} aria-hidden="true"/>Dashboard</Link></div></header><NotificationEmail/></div></main>;
}

export default function Settings():React.JSX.Element {
	return <Layout title="Account settings" description="Manage your Onion Email notification address."><Head><meta name="robots" content="noindex, nofollow"/></Head><BrowserOnly fallback={<div className={styles.center}>Loading your settings…</div>}>{()=><SettingsContent/>}</BrowserOnly></Layout>;
}
