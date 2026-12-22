import React from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Link from '@docusaurus/Link';
import Layout from '@theme/Layout';
import {authClient, getAuthUser} from '../lib/auth-client';
import styles from './pricing.module.css';

const examples = [
	{aliases: '1 alias', total: '$10 / 30 days'},
	{aliases: '3 aliases', total: '$30 / 30 days'},
	{aliases: '5 aliases', total: '$50 / 30 days'},
];

function PricingAction(): React.JSX.Element {
	const {data, isPending} = authClient.useSession();
	const user = getAuthUser(data);
	if (isPending) return <span className={`${styles.action} ${styles.actionPending}`} aria-label="Checking account">Create an alias <span aria-hidden="true">↗</span></span>;
	return <Link className={styles.action} to={user && !user.isAnonymous ? '/account/order' : '/login'}>Create an alias <span aria-hidden="true">↗</span></Link>;
}

export default function Pricing(): React.JSX.Element {
	return (
		<Layout title="Email Alias Pricing" description="Onion Email aliases cost US$10 per 30 days each. Keep your destination address private, choose sender rules, and require OpenPGP encryption for incoming mail.">
			<main className={styles.page}>
				<section className={styles.hero}>
					<div className={`container ${styles.heroInner}`}>
						<div className={styles.intro}>
							<p className={styles.kicker}>Simple pricing</p>
							<h1>One alias.<br />Ten dollars.<br />Every 30 days.</h1>
							<p>Create an address that forwards to your private inbox. Set sender whitelist rules, use + address tags, and choose whether incoming messages need a signature.</p>
						</div>
						<article className={styles.priceCard}>
							<p>Per email alias</p>
							<div className={styles.price}><span>US$</span><strong>10</strong></div>
							<p className={styles.period}>per 30 days</p>
							<ul>
								<li>Default, custom, or no sender whitelist</li>
								<li>Optional + tags, such as name+shopping@onion.email</li>
								<li>Choose whether to require an email signature</li>
							</ul>
							<BrowserOnly fallback={<span className={`${styles.action} ${styles.actionPending}`} aria-label="Checking account">Create an alias <span aria-hidden="true">↗</span></span>}>{() => <PricingAction/>}</BrowserOnly>
						</article>
					</div>
				</section>

				<section className={styles.examplesSection}>
					<div className="container">
						<div className={styles.sectionHeading}>
							<p className={styles.kicker}>Examples</p>
							<h2>Know the 30-day total.</h2>
						</div>
						<div className={styles.examples}>
							{examples.map((example) => (
								<article key={example.aliases}>
									<div><strong>{example.aliases}</strong><span>×</span><strong>$10 per 30 days</strong></div>
									<p>{example.total}</p>
								</article>
							))}
						</div>
						<p className={styles.formula}>Paid aliases × US$10 per 30 days. Pay once for 12 periods (360 days) at US$100, or 24 periods (720 days) at US$190. Complete payment before a new alias becomes active.</p>
					</div>
				</section>
			</main>
		</Layout>
	);
}
