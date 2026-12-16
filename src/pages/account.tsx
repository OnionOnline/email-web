import React, {useEffect, useMemo, useState} from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Head from '@docusaurus/Head';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {ArrowRight, AtSign, BookOpen, Plus, Puzzle, ShieldCheck} from 'lucide-react';
import {authClient, getAuthUser} from '../lib/auth-client';
import NotificationEmail from '../components/NotificationEmail';
import styles from './dashboard.module.css';

type DashboardAlias = {
	id: string;
	sourceAddress: string;
	destinationAddress: string;
	active: boolean;
	sponsored: boolean;
	expiresAt: string | null;
	whitelistMode: 'default' | 'off' | 'custom';
	requireSignature: boolean;
	subscriptionStatus: string | null;
};
type AliasOrder = 'address-asc' | 'address-desc' | 'active-first' | 'expiry-soon';

const actions = [
	{to: '/account/order', icon: Plus, title: 'Order new alias', text: 'Choose an @onion.email address and the private inbox where accepted mail should arrive.', className: 'featured'},
	{to: '/account/aliases', icon: AtSign, title: 'Manage aliases', text: 'Edit forwarding, whitelist and signature rules, review status, and manage payments.', className: ''},
	{to: '/account/whitelist', icon: ShieldCheck, title: 'Sender whitelists', text: 'Create named sender lists and choose one for each alias.', className: ''},
	{to: '/extension', icon: Puzzle, title: 'Install extension', text: 'Add OpenPGP actions to supported webmail pages using your local GnuPG keys.', className: ''},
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
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string>();
	const [order, setOrder] = useState<AliasOrder>('address-asc');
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
		return () => { active = false; };
	}, [authenticated]);
	const orderedAliases = useMemo(() => [...aliases].sort((a, b) => {
		if (order === 'active-first') return Number(b.active) - Number(a.active) || a.sourceAddress.localeCompare(b.sourceAddress);
		if (order === 'expiry-soon') return (a.expiresAt ? Date.parse(a.expiresAt) : Infinity) - (b.expiresAt ? Date.parse(b.expiresAt) : Infinity) || a.sourceAddress.localeCompare(b.sourceAddress);
		const comparison = a.sourceAddress.localeCompare(b.sourceAddress);
		return order === 'address-desc' ? -comparison : comparison;
	}), [aliases, order]);
	if (isPending) return <div className={styles.loading}>Loading your dashboard…</div>;
	if (!user || user.isAnonymous) return <div className={styles.loading}><h1>Sign in required</h1><p>Sign in with CorePass to open your dashboard.</p><Link className={styles.primaryLink} to="/login">Sign in</Link></div>;
	const activeCount = aliases.filter(alias => alias.active).length;
	const customCount = aliases.filter(alias => alias.whitelistMode === 'custom').length;
	return <main className={styles.page}>
		<div className="container">
			<header className={styles.header}><div><p className={styles.kicker}>Your account</p><h1>Dashboard</h1><p>Everything you need to manage your Onion Email addresses.</p></div><Link className={styles.primaryLink} to="/account/order"><Plus size={18} aria-hidden="true"/>Order new alias</Link></header>
			<NotificationEmail promptOnly/>
			<section className={styles.stats} aria-label="Account overview"><div><span>Total aliases</span><strong>{loading || error ? '—' : aliases.length}</strong></div><div><span>Active</span><strong>{loading || error ? '—' : activeCount}</strong></div><div><span>Using custom whitelist</span><strong>{loading || error ? '—' : customCount}</strong></div></section>
			<section className={styles.actionSection} aria-labelledby="dashboard-actions"><div className={styles.sectionHeading}><div><p className={styles.kicker}>Quick actions</p><h2 id="dashboard-actions">What would you like to do?</h2></div></div><div className={styles.actionGrid}>{actions.map(action => <Link key={action.to} to={action.to} className={`${styles.actionCard} ${action.className ? styles.featured : ''}`}><span className={styles.actionIcon}><action.icon size={23} aria-hidden="true"/></span><strong>{action.title}</strong><span>{action.text}</span><ArrowRight className={styles.actionArrow} size={19} aria-hidden="true"/></Link>)}</div></section>
			<section className={styles.aliasSection} aria-labelledby="dashboard-aliases"><div className={styles.sectionHeading}><div><p className={styles.kicker}>Your addresses</p><h2 id="dashboard-aliases">All aliases</h2></div><Link className={styles.textLink} to="/account/aliases">Full alias controls <ArrowRight size={17} aria-hidden="true"/></Link></div>
				{error && <p className={styles.error} role="alert">{error}</p>}
				{error ? null : loading ? <div className={styles.empty}>Loading aliases…</div> : aliases.length === 0 ? <div className={styles.empty}><h3>No aliases yet</h3><p>Choose an address to put a private layer in front of your inbox.</p><Link className={styles.primaryLink} to="/account/order"><Plus size={17} aria-hidden="true"/>Order your first alias</Link></div> : <><div className={styles.listToolbar}><span>{aliases.length} {aliases.length === 1 ? 'alias' : 'aliases'}</span><label>Order by <select value={order} onChange={event => setOrder(event.target.value as AliasOrder)}><option value="address-asc">Address A–Z</option><option value="address-desc">Address Z–A</option><option value="active-first">Active first</option><option value="expiry-soon">Expiry soonest</option></select></label></div><div className={styles.aliasList}>{orderedAliases.map(alias => <article className={styles.aliasRow} key={alias.id}><div className={styles.aliasAddress}><strong>{alias.sourceAddress}</strong><span>Forwards to {alias.destinationAddress}</span></div><div className={styles.aliasRules}><span className={alias.active ? styles.activeBadge : styles.inactiveBadge}>{aliasStatus(alias)}</span><small>{alias.whitelistMode === 'custom' ? 'Custom whitelist' : alias.whitelistMode === 'off' ? 'Whitelist off' : 'Default whitelist'}{alias.requireSignature ? ' · Signature required' : ''}</small></div><Link className={styles.manageLink} to="/account/aliases">Manage <ArrowRight size={16} aria-hidden="true"/></Link></article>)}</div></>}
			</section>
			<div className={styles.learnMore}><BookOpen size={19} aria-hidden="true"/><span>Need help sending encrypted mail?</span><Link to="/docs/send">Read the sending guide <ArrowRight size={16} aria-hidden="true"/></Link></div>
		</div>
	</main>;
}

export default function Dashboard(): React.JSX.Element {
	return <Layout title="Dashboard" description="Manage your Onion Email aliases, sender whitelist, and extension."><Head><meta name="robots" content="noindex, nofollow"/></Head><BrowserOnly fallback={<div className={styles.loading}>Loading your dashboard…</div>}>{() => <DashboardContent/>}</BrowserOnly></Layout>;
}
