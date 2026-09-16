import React from 'react';
import Link from '@docusaurus/Link';
import Layout from '@theme/Layout';
import styles from './pricing.module.css';

const examples = [
	{aliases: '1 alias', duration: '30 days', total: '$1'},
	{aliases: '1 alias', duration: '90 days', total: '$3'},
	{aliases: '3 aliases', duration: '60 days', total: '$6'},
];

export default function Pricing(): React.JSX.Element {
	return (
		<Layout title="Pricing" description="Onion Email costs US$1 per alias for every 30 days of service.">
			<main className={styles.page}>
				<section className={styles.hero}>
					<div className={`container ${styles.heroInner}`}>
						<div className={styles.intro}>
							<p className={styles.kicker}>Simple pricing</p>
							<h1>One alias.<br />One dollar.<br />Thirty days.</h1>
							<p>Pay only for the aliases and time you choose. Every Onion Email alias is priced independently in 30-day periods.</p>
						</div>
						<article className={styles.priceCard}>
							<p>Per email alias</p>
							<div className={styles.price}><span>US$</span><strong>1</strong></div>
							<p className={styles.period}>for 30 days</p>
							<ul>
								<li>Minimum purchase: 30 days</li>
								<li>Extend in additional 30-day blocks</li>
								<li>Extend one, several, or all aliases together</li>
							</ul>
							<Link className={styles.action} to="/login">Create an alias <span aria-hidden="true">↗</span></Link>
						</article>
					</div>
				</section>

				<section className={styles.examplesSection}>
					<div className="container">
						<div className={styles.sectionHeading}>
							<p className={styles.kicker}>Examples</p>
							<h2>The calculation stays simple.</h2>
						</div>
						<div className={styles.examples}>
							{examples.map((example) => (
								<article key={`${example.aliases}-${example.duration}`}>
									<div><strong>{example.aliases}</strong><span>×</span><strong>{example.duration}</strong></div>
									<p>{example.total}</p>
								</article>
							))}
						</div>
						<p className={styles.formula}>aliases × number of 30-day periods × US$1</p>
					</div>
				</section>
			</main>
		</Layout>
	);
}
