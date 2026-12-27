import React, {useEffect, useMemo, useState} from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Head from '@docusaurus/Head';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {ArrowRight, BookOpen, CircleAlert, Plus, Puzzle, ShieldCheck} from 'lucide-react';
import {authClient, getAuthUser} from '../lib/auth-client';
import NotificationEmail from '../components/NotificationEmail';
import styles from './dashboard.module.css';

type DashboardAlias = {
	id: string;
	sourceAddress: string;
	destinationAddress: string;
	destinationVerification: 'verified' | 'pending' | 'missing' | 'disabled' | 'unknown';
	unverifiedSubaddressCount: number;
	active: boolean;
	sponsored: boolean;
	expiresAt: string | null;
	whitelistMode: 'default' | 'off' | 'custom';
	requireSignature: boolean;
	subscriptionStatus: string | null;
};
const actions = [
	{to: '/account/whitelist', icon: ShieldCheck, title: 'Sender whitelists', text: 'Create named sender lists and choose one for each alias.'},
	{to: '/extension', icon: Puzzle, title: 'Install extension', text: 'Add OpenPGP actions to supported webmail pages using your local GnuPG keys.'},
];

function aliasStatus(alias: DashboardAlias): string {
	if (alias.sponsored) return 'Sponsored';
	if (alias.active) return 'Active';
	if (alias.subscriptionStatus === 'checkout_pending') return 'Payment pending';
	return 'Inactive';
}

function DashboardContent(): React.JSX.Element {
	const {data, isPending} = authClient.useSession();
	const user = getAuthUser(data);
	const authenticated = Boolean(user && !user.isAnonymous);
	const [aliases, setAliases] = useState<DashboardAlias[]>([]);
	const [paidOrdersNeedingAddress, setPaidOrdersNeedingAddress] = useState(0);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string>();
	useEffect(() => {
		if (!authenticated) return;
		let active = true;
		void fetch('/api/redirections').then(async response => {
			if (!response.ok) throw new Error('Could not load your aliases. Please refresh the page.');
			return response.json() as Promise<{redirections: DashboardAlias[]}>;
		}).then(result => {
			if (active) setAliases(result.redirections);
		}).catch(cause => {
			if (active) setError(cause instanceof Error ? cause.message : 'Could not load your aliases.');
		}).finally(() => {
			if (active) setLoading(false);
		});
		void fetch('/api/alias-purchases').then(async response => {
			if (!response.ok) return {purchases: []};
			return response.json() as Promise<{purchases:{status:string}[]}>;
		}).then(result => {if (active) setPaidOrdersNeedingAddress(result.purchases.filter(purchase=>purchase.status==='address_taken').length);}).catch(()=>undefined);
		return () => { active = false; };
	}, [authenticated]);
	const orderedAliases = useMemo(() => [...aliases].sort((a, b) => {
		return (a.expiresAt ? Date.parse(a.expiresAt) : Infinity) - (b.expiresAt ? Date.parse(b.expiresAt) : Infinity) || a.sourceAddress.localeCompare(b.sourceAddress);
	}), [aliases]);
	if (isPending) return <div className={styles.loading}>Loading your dashboard…</div>;
	if (!user || user.isAnonymous) return <div className={styles.loading}><h1>Sign in required</h1><p>Sign in with CorePass to open your dashboard.</p><Link className={styles.primaryLink} to="/login">Sign in</Link></div>;
	const activeCount = aliases.filter(alias => alias.active).length;
	const customCount = aliases.filter(alias => alias.whitelistMode === 'custom').length;
	const unverifiedCount = aliases.reduce((count,alias) => count + (alias.destinationVerification === 'pending' || alias.destinationVerification === 'missing' ? 1 : 0) + (alias.unverifiedSubaddressCount ?? 0),0);
	return <main className={styles.page}>
		<div className="container">
			<header className={styles.header}><div><p className={styles.kicker}>Your account</p><h1>Dashboard</h1><p>Everything you need to manage your Onion Email addresses.</p></div><Link className={styles.primaryLink} to="/account/order"><Plus size={18} aria-hidden="true"/>Order new alias</Link></header>
			{paidOrdersNeedingAddress>0&&<div className={styles.purchaseNotice} role="status"><CircleAlert size={20} aria-hidden="true"/><span>{paidOrdersNeedingAddress} paid {paidOrdersNeedingAddress===1?'order needs':'orders need'} a different available address.</span><Link to="/account/order">Choose an address <ArrowRight size={16} aria-hidden="true"/></Link></div>}
			{unverifiedCount>0&&<div className={styles.purchaseNotice} role="status"><CircleAlert size={20} aria-hidden="true"/><span>{unverifiedCount} forwarding {unverifiedCount===1?'destination needs':'destinations need'} email verification before delivery can work.</span><Link to="/account/aliases">Verify {unverifiedCount===1?'destination':'destinations'} <ArrowRight size={16} aria-hidden="true"/></Link></div>}
			<NotificationEmail key={user.id} promptOnly/>
			<section className={styles.stats} aria-label="Account overview"><div><span>Total aliases</span><strong>{loading || error ? '—' : aliases.length}</strong></div><div><span>Active</span><strong>{loading || error ? '—' : activeCount}</strong></div><div><span>Using custom whitelist</span><strong>{loading || error ? '—' : customCount}</strong></div></section>
			<section className={styles.actionSection} aria-labelledby="dashboard-actions"><div className={styles.sectionHeading}><div><p className={styles.kicker}>Quick actions</p><h2 id="dashboard-actions">What would you like to do?</h2></div></div><div className={styles.actionGrid}>{actions.map(action => <Link key={action.to} to={action.to} className={styles.actionCard}><span className={styles.actionIcon}><action.icon size={23} aria-hidden="true"/></span><strong>{action.title}</strong><span>{action.text}</span><ArrowRight className={styles.actionArrow} size={19} aria-hidden="true"/></Link>)}</div></section>
			<section className={styles.aliasSection} aria-labelledby="dashboard-aliases"><div className={styles.sectionHeading}><div><p className={styles.kicker}>Your addresses</p><h2 id="dashboard-aliases">Aliases overview</h2></div>{!loading&&!error&&<span className={styles.aliasCount}>{aliases.length} {aliases.length===1?'alias':'aliases'} · ordered by expiration</span>}</div>
				{error && <p className={styles.error} role="alert">{error}</p>}
				{error ? null : loading ? <div className={styles.empty}>Loading aliases…</div> : aliases.length === 0 ? <div className={styles.empty}><h3>No aliases yet</h3><p>Choose an address to put a private layer in front of your inbox.</p><Link className={styles.primaryLink} to="/account/order"><Plus size={17} aria-hidden="true"/>Order your first alias</Link></div> : <div className={styles.aliasGrid}>{orderedAliases.slice(0,11).map(alias => <article className={styles.aliasTile} key={alias.id}><div className={styles.aliasTileTop}><strong>{alias.sourceAddress}</strong><span className={alias.active ? styles.activeBadge : styles.inactiveBadge}>{aliasStatus(alias)}</span></div><p>Forwards to <span>{alias.destinationAddress}</span></p><div className={styles.aliasTileBottom}><span>{alias.sponsored?'No expiry':alias.expiresAt?`Expires ${new Date(alias.expiresAt).toLocaleDateString()}`:'Payment required'}</span><small>{alias.whitelistMode === 'custom' ? 'Custom whitelist' : alias.whitelistMode === 'off' ? 'Whitelist off' : 'Default whitelist'}</small></div></article>)}<Link className={styles.showAllTile} to="/account/aliases"><span>See all {aliases.length} {aliases.length===1?'alias':'aliases'}</span><small>View details, edit, and pay</small><ArrowRight size={20} aria-hidden="true"/></Link></div>}
			</section>
			<div className={styles.learnMore}><BookOpen size={19} aria-hidden="true"/><span>Need help sending encrypted mail?</span><Link to="/docs/send">Read the sending guide <ArrowRight size={16} aria-hidden="true"/></Link></div>
		</div>
	</main>;
}

export default function Dashboard(): React.JSX.Element {
	return <Layout title="Dashboard" description="Manage your Onion Email aliases, sender whitelist, and extension."><Head><meta name="robots" content="noindex, nofollow"/></Head><BrowserOnly fallback={<div className={styles.loading}>Loading your dashboard…</div>}>{() => <DashboardContent/>}</BrowserOnly></Layout>;
}
