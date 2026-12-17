import React from 'react';
import Link from '@docusaurus/Link';
import {ArrowUpRight} from 'lucide-react';
import SvgLogo from '@site/static/img/logo.svg';
import styles from './styles.module.css';

type FooterItem = {label: string; to?: string; href?: string; external?: boolean};

const footerGroups: {title: string; items: FooterItem[]}[] = [
	{title: 'Your account', items: [
		{label: 'Dashboard', to: '/account'},
		{label: 'Order an alias', to: '/account/order'},
		{label: 'Manage aliases', to: '/account/aliases'},
		{label: 'Sender whitelist', to: '/account/whitelist'},
		{label: 'Pricing', to: '/pricing'},
	]},
	{title: 'Browser extension', items: [
		{label: 'Install extension', to: '/extension'},
		{label: 'Setup guide', to: '/docs/guide/browser-extension'},
		{label: 'Supported webmail', to: '/docs/guide/webmail-providers'},
		{label: 'Find public keys', to: '/docs/guide/key-servers'},
	]},
	{title: 'Learn', items: [
		{label: 'How Onion Email works', to: '/docs/intro'},
		{label: 'Send encrypted email', to: '/docs/send'},
		{label: 'Core ID verification', to: '/docs/guide/coreid-email-verification'},
		{label: 'Whitelist rules', to: '/docs/guide/whitelisted-senders'},
		{label: 'Error codes', to: '/docs/guide/error-codes'},
	]},
	{title: 'Contact', items: [
		{label: 'Contact us', href: 'mailto:contact@onion.email?key=https%3A%2F%2Fkeys.openpgp.org%2Fvks%2Fv1%2Fby-fingerprint%2FF670A2D3626AB878A46D7AA8879FF4E05B438A11'},
		{label: 'Sales', href: 'mailto:sales@onion.email?key=https%3A%2F%2Fkeys.openpgp.org%2Fvks%2Fv1%2Fby-fingerprint%2FF670A2D3626AB878A46D7AA8879FF4E05B438A11'},
		{label: 'Referral links', to: '/referrals'},
		{label: 'Our public GPG key', to: '/docs/gpg-key'},
		{label: 'GitHub', href: 'https://github.com/OnionOnline', external: true},
	]},
];

export default function Footer(): React.JSX.Element {
	return <footer id="site-footer" className={styles.footer}>
		<div className={`container ${styles.content}`}>
			<div className={styles.brand}>
				<Link to="/" className={styles.brandLink} aria-label="Onion Email home"><SvgLogo aria-hidden="true"/><span>Onion Email</span></Link>
				<p>A public address for the mailbox you already use. Keep your destination private and choose which messages can reach it.</p>
				<span className={styles.brandNote}>Private by design</span>
			</div>
			{footerGroups.map(group => <nav key={group.title} className={styles.group} aria-label={group.title}><h2>{group.title}</h2><ul>{group.items.map(item => <li key={item.label}>{item.to ? <Link to={item.to}>{item.label}</Link> : <a href={item.href} target={item.external ? '_blank' : undefined} rel={item.external ? 'noopener noreferrer' : undefined}>{item.label}{item.external && <ArrowUpRight size={14} aria-hidden="true"/>}</a>}</li>)}</ul></nav>)}
		</div>
		<div className={`container ${styles.bottom}`}><span>© 2023–{new Date().getFullYear()} Onion Email</span><span>Private aliases · OpenPGP gateway rules</span></div>
	</footer>;
}
