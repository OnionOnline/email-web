import React, {useEffect, useState} from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Head from '@docusaurus/Head';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {ArrowLeft} from 'lucide-react';
import {authClient, getAuthUser} from '../../lib/auth-client';
import {api, EMPTY_FORM, RedirectionForm, type FormState} from './aliases';
import styles from '../account.module.css';

function OrderContent(): React.JSX.Element {
	const {data, isPending} = authClient.useSession();
	const user = getAuthUser(data);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const [whitelists, setWhitelists] = useState<{id:string;name:string}[]>([]);
	useEffect(()=>{if(user&&!user.isAnonymous)void api<{lists:{id:string;name:string}[]}>('/api/whitelists').then(result=>setWhitelists(result.lists)).catch(()=>setError('Whitelists could not be loaded.'));},[user?.id]);
	if (isPending) return <div className={styles.center}>Loading your account…</div>;
	if (!user || user.isAnonymous) return <div className={styles.center}><h1>Sign in required</h1><Link className={styles.primaryLink} to="/login">Sign in</Link></div>;
	async function create(form: FormState): Promise<void> {
		setBusy(true);
		setError(undefined);
		try {
			await api('/api/redirections', {method: 'POST', body: JSON.stringify(form)});
			window.location.assign('/account/aliases');
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : 'Could not create your alias.');
			setBusy(false);
		}
	}
	return <main className={styles.page}><div className="container"><div className={styles.orderContent}>
		<header className={styles.header}><div><p className={styles.kicker}>Your account</p><h1>Order new alias</h1><Link className={styles.iconLink} to="/account"><ArrowLeft size={17} aria-hidden="true"/>Dashboard</Link></div></header>
		<section className={styles.orderCard}><h2>Choose your address</h2><p>Enter the Onion Email address you want to use, where accepted messages should arrive, and the sender rules for this alias. Payment options are shown in alias management when available.</p>
			{error && <p className={styles.error} role="alert">{error}</p>}
			<RedirectionForm initial={EMPTY_FORM} editing={false} busy={busy} whitelists={whitelists} onCancel={() => window.location.assign('/account')} onSave={create}/>
		</section>
	</div></div></main>;
}

export default function Order(): React.JSX.Element {
	return <Layout title="Order new alias" description="Create an Onion Email address with forwarding and sender rules."><Head><meta name="robots" content="noindex, nofollow"/></Head><BrowserOnly fallback={<div className={styles.center}>Loading your account…</div>}>{() => <OrderContent/>}</BrowserOnly></Layout>;
}
