import React from 'react';
import Link from '@docusaurus/Link';
import Layout from '@theme/Layout';
import SvgLogo from '@site/static/img/logo.svg';
import styles from './index.module.css';

const benefits = [
	['01', 'Plaintext stops here', 'Messages must use OpenPGP-compatible encryption, including GPG, before they can reach your private inbox. Unencrypted mail is declined at the gateway.'],
	['02', 'Your inbox stays private', 'Publish an Onion Email address while keeping the destination mailbox behind it undisclosed.'],
	['03', 'Identity when useful', 'Core ID address headers are checked for format and checksum. Recipients verify identity proofs in their own client.'],
	['04', 'Whitelists for each alias', 'Create up to 10 named sender lists and choose one for each alias. Keep trusted service senders separate across your addresses.'],
];

const flow = [
	['Address', 'Share your alias', 'Use your @onion.email address publicly instead of exposing your everyday mailbox.'],
	['Encrypt', 'Sender uses your public key', 'The message is protected with OpenPGP/GPG before it leaves the sender’s device.'],
	['Verify', 'The gateway checks policy', 'Encrypted messages continue. Plaintext is rejected. Approved service senders may bypass the encryption rule.'],
	['Deliver', 'Only accepted mail is forwarded', 'Your private destination receives the original accepted message through authenticated email routing.'],
];

const Arrow = () => <span aria-hidden="true">↗</span>;

export default function Home(): React.JSX.Element {
	return (
		<Layout title="Private Email Aliases & Encrypted Forwarding" description="Create an @onion.email alias that forwards accepted mail to your private inbox. Require OpenPGP encryption, control sender rules, and keep your destination hidden.">
			<main className={styles.page}>
				<section className={styles.hero}>
					<div className={styles.heroGlow} aria-hidden="true" />
					<div className={`container ${styles.heroGrid}`}>
						<div className={styles.heroCopy}>
							<div className={styles.eyebrow}><span className={styles.statusDot} />Encrypted email gateway</div>
							<h1>Private email should never arrive in plaintext.</h1>
							<p className={styles.heroLead}>Onion Email puts a strict privacy layer in front of your inbox. It accepts OpenPGP/GPG-encrypted mail, declines plaintext, and keeps your real destination address out of public view.</p>
							<div className={styles.actions}>
								<Link className={styles.primaryAction} to="/docs/send">Send encrypted email <Arrow /></Link>
								<Link className={styles.secondaryAction} to="/extension">Install Extension</Link>
							</div>
							<p className={styles.heroNote}>OpenPGP/GPG required · Browser Extension</p>
						</div>
						<div className={styles.gatewayCard} aria-label="Onion Email gateway flow">
							<div className={styles.cardTopline}><span>Gateway policy</span><span className={styles.liveState}>Active</span></div>
							<div className={styles.routeVisual}>
								<div className={styles.routePoint}><span className={styles.routeIcon}>@</span><small>Public alias</small></div>
								<div className={styles.routeLine}><span /></div>
								<div className={styles.onionMark}><SvgLogo role="img" aria-label="Onion Email" /></div>
								<div className={styles.routeLine}><span /></div>
								<div className={styles.routePoint}><span className={styles.routeIcon}>✓</span><small>Private inbox</small></div>
							</div>
							<div className={styles.policyList}>
								<div><span>Encrypted OpenPGP/GPG</span><strong className={styles.accepted}>Accepted</strong></div>
								<div><span>Unencrypted message</span><strong className={styles.declined}>Declined</strong></div>
								<div><span>Core ID address</span><strong>Checksum checked</strong></div>
							</div>
						</div>
					</div>
				</section>

				<section className={styles.benefitsSection}>
					<div className="container">
						<div className={styles.sectionIntro}>
							<p className={styles.kicker}>A quieter, safer inbox</p>
							<h2>Protection before delivery.</h2>
							<p>Privacy policy is enforced at the email gateway—not left as another setting for the recipient to remember.</p>
						</div>
						<div className={styles.benefitGrid}>
							{benefits.map(([number, title, body]) => <article className={styles.benefitCard} key={number}><span>{number}</span><h3>{title}</h3><p>{body}</p></article>)}
						</div>
						<Link to="/docs/guide/whitelisted-senders" className={styles.textLink}>How sender whitelists work <Arrow /></Link>
					</div>
				</section>

				<section className={styles.flowSection}>
					<div className={`container ${styles.flowLayout}`}>
						<div className={styles.flowHeading}>
							<p className={styles.kicker}>How it works</p>
							<h2>Four steps.<br />One private destination.</h2>
							<p>Onion Email is a routing layer, so you can keep using the mailbox you already trust.</p>
							<Link to="/docs/guide/key-servers" className={styles.textLink}>Find a recipient’s public key <Arrow /></Link>
						</div>
						<div className={styles.flowList}>
							{flow.map(([label, title, body], index) => (
								<article className={styles.flowItem} key={label}>
									<div className={styles.flowNumber}>{String(index + 1).padStart(2, '0')}</div>
									<div><span>{label}</span><h3>{title}</h3><p>{body}</p></div>
								</article>
							))}
						</div>
					</div>
				</section>

				<section className={styles.transparencySection}>
					<div className={`container ${styles.transparencyCard}`}>
						<div><p className={styles.kicker}>Clear rules, no mystery</p><h2>Built to reject, not quietly collect.</h2></div>
						<div className={styles.transparencyCopy}>
							<p>Messages that do not meet the recipient’s policy are declined during processing. Approved transactional senders can be allowlisted for account verification and service notices.</p>
							<p>A valid Core ID address can travel with email; recipients must verify any proof themselves.</p>
							<Link to="/docs/guide/error-codes" className={styles.textLink}>Read the rejection codes <Arrow /></Link>
						</div>
					</div>
				</section>

				<section className={styles.ctaSection}>
					<div className={`container ${styles.ctaCard}`}>
						<SvgLogo className={styles.ctaLogo} aria-hidden="true" />
						<div><p className={styles.kicker}>Start a private conversation</p><h2>Send us an encrypted email.</h2><p>Use our public key and see the Onion Email gateway in action.</p></div>
						<Link className={styles.lightAction} to="mailto:contact@onion.email?key=https%3A%2F%2Fkeys.openpgp.org%2Fvks%2Fv1%2Fby-fingerprint%2FF670A2D3626AB878A46D7AA8879FF4E05B438A11">Contact Onion Email <Arrow /></Link>
					</div>
				</section>

				<section className={styles.quoteSection} aria-label="Cypherpunk quotation">
					<div className="container">
						<blockquote className={styles.quote}>
							<p>“We are defending our privacy with cryptography, with anonymous mail forwarding systems, with digital signatures, and with electronic money.”</p>
							<footer>— <strong>Eric Hughes, <cite>A Cypherpunk’s Manifesto</cite></strong></footer>
						</blockquote>
					</div>
				</section>
			</main>
		</Layout>
	);
}
