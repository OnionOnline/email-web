import React, {useEffect, useState} from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Link from '@docusaurus/Link';
import Layout from '@theme/Layout';
import {ArrowRight, ArrowUpRight, BookOpen, KeyRound, LockKeyhole, MailCheck, Monitor} from 'lucide-react';
import styles from './extension.module.css';

const CHROME_STORE = 'https://chromewebstore.google.com/detail/onion-email/pbjpjkbpnblpmknhjdejbphnkmfngnfg';
const FIREFOX_ADDONS = 'https://addons.mozilla.org/en-US/firefox/addon/onion-email/';

type BrowserStore = 'chrome' | 'firefox' | null;

function detectBrowserStore(userAgent: string): BrowserStore {
	if (/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent)) return null;
	if (/Firefox\//i.test(userAgent)) return 'firefox';
	if (/(?:Chrome|Chromium|Edg|OPR|Vivaldi)\//i.test(userAgent)) return 'chrome';
	return null;
}

function BrowserActions(): React.JSX.Element {
	const [browser, setBrowser] = useState<BrowserStore | undefined>(undefined);
	useEffect(() => setBrowser(detectBrowserStore(navigator.userAgent)), []);
	if (browser === undefined) return <BrowserActionsPlaceholder/>;
	if (!browser) return <div className={styles.heroActions}><a className={styles.heroAction} href="#choose-browser">All versions <ArrowRight size={19} aria-hidden="true"/></a></div>;
	const firefox = browser === 'firefox';
	return <div className={styles.heroActions}>
		<a className={styles.heroAction} href={firefox ? FIREFOX_ADDONS : CHROME_STORE} target="_blank" rel="noopener noreferrer" aria-label={`Get Onion Email for ${firefox ? 'Firefox' : 'Chrome and Chromium browsers'} (opens in a new tab)`}><img src={firefox ? '/img/browser-firefox.svg' : '/img/browser-google-chrome.svg'} width="23" height="23" alt=""/>Get for {firefox ? 'Firefox' : 'Chrome'} <ArrowUpRight size={18} aria-hidden="true"/></a>
		<a className={styles.heroSecondaryAction} href="#choose-browser">All versions <ArrowRight size={18} aria-hidden="true"/></a>
	</div>;
}

function BrowserActionsPlaceholder(): React.JSX.Element {
	return <div className={styles.heroActions}><span className={`${styles.heroAction} ${styles.heroActionPending}`} aria-label="Detecting your browser">Checking browser…</span><a className={styles.heroSecondaryAction} href="#choose-browser">All versions <ArrowRight size={18} aria-hidden="true"/></a></div>;
}

export default function Extension(): React.JSX.Element {
	return <Layout title="Install the Onion Email extension" description="Install Onion Email for Chrome, Chromium-based browsers, or Firefox. Connect your local OpenPGP application and encrypt email where you write it.">
		<main className={styles.page}>
			<section className={styles.hero}>
				<div className={`container ${styles.heroGrid}`}>
					<div>
						<p className={styles.eyebrow}><span/>Browser extension</p>
						<h1>Private mail, right where you write it.</h1>
						<p className={styles.lead}>Onion Email brings OpenPGP actions into supported webmail pages. Encrypt a draft before sending, sign with your own key, or read an encrypted message with the private keys on your computer.</p>
						<BrowserOnly fallback={<BrowserActionsPlaceholder/>}>{() => <BrowserActions/>}</BrowserOnly>
						<p className={styles.heroFootnote}>For desktop browsers · Uses local OpenPGP keys</p>
					</div>
					<div className={styles.heroPanel} aria-label="How the extension works">
						<div className={styles.panelHeading}><LockKeyhole size={19} aria-hidden="true"/><span>Your message stays under your control</span></div>
						<div className={styles.panelStep}><span className={styles.stepIcon}><Monitor size={19} aria-hidden="true"/></span><div><strong>Write in webmail</strong><small>Keep using a supported mail page.</small></div></div>
						<div className={styles.panelLine}/>
						<div className={styles.panelStep}><span className={styles.stepIcon}><KeyRound size={19} aria-hidden="true"/></span><div><strong>Use your local keys</strong><small>Your OpenPGP application handles encryption locally.</small></div></div>
						<div className={styles.panelLine}/>
						<div className={styles.panelStep}><span className={styles.stepIcon}><MailCheck size={19} aria-hidden="true"/></span><div><strong>Send protected text</strong><small>Review the result before it leaves the draft.</small></div></div>
					</div>
				</div>
			</section>

			<section className={styles.installSection} id="choose-browser">
				<div className="container">
					<div className={styles.sectionHeading}><p className={styles.kicker}>Get the extension</p><h2>Choose your browser.</h2><p>Install from your browser’s add-on store. You will connect it to your local keys after installation.</p></div>
					<div className={styles.storeGrid}>
						<a className={styles.storeCard} href={CHROME_STORE} target="_blank" rel="noopener noreferrer" aria-label="Get Onion Email from the Chrome Web Store (opens in a new tab)"><span className={`${styles.storeIcon} ${styles.chromeIcon}`}><img src="/img/browser-google-chrome.svg" width="29" height="29" alt=""/></span><span className={styles.storeText}><small>Chrome Web Store</small><strong>Chrome &amp; Chromium browsers</strong><span>For Chrome and compatible desktop browsers that use Chrome Web Store extensions.</span></span><span className={styles.storeArrow}><ArrowUpRight size={22} aria-hidden="true"/></span></a>
						<a className={styles.storeCard} href={FIREFOX_ADDONS} target="_blank" rel="noopener noreferrer" aria-label="Get Onion Email from Firefox Add-ons (opens in a new tab)"><span className={`${styles.storeIcon} ${styles.firefoxIcon}`}><img src="/img/browser-firefox.svg" width="29" height="29" alt=""/></span><span className={styles.storeText}><small>Firefox Add-ons</small><strong>Firefox</strong><span>Install the Firefox edition for webmail in your desktop browser.</span></span><span className={styles.storeArrow}><ArrowUpRight size={22} aria-hidden="true"/></span></a>
					</div>
				</div>
			</section>

			<section className={styles.setupSection}>
				<div className="container">
					<div className={styles.sectionHeading}><p className={styles.kicker}>First-time setup</p><h2>Connect your keys, then compose.</h2><p>Your private keys stay on your computer. See the <a href="/docs/guide/openpgp-connector">native connector guide</a> for setup and compatibility.</p></div>
					<div className={styles.steps}>
						<div><span>01</span><h3>Choose an application</h3><p>Use GnuPG or another supported OpenPGP application on this computer. Import or create a key pair if you want to decrypt messages or keep a readable copy of mail you send.</p></div>
						<div><span>02</span><h3>Connect the local bridge</h3><p>Install the connector for detected browsers and restart. In Settings, choose Automatic or select the application that holds your keys.</p></div>
						<div><span>03</span><h3>Encrypt in webmail</h3><p>Compose in a supported webmail page and choose an encryption action near Send. If page controls are unavailable, use the extension’s popup toolkit.</p></div>
					</div>
				</div>
			</section>

			<section className={styles.readMoreSection}>
				<div className={`container ${styles.readMore}`}>
					<div className={styles.readMoreIcon}><BookOpen size={27} aria-hidden="true"/></div>
					<div><p className={styles.kicker}>Read more</p><h2>Want the full setup and sending guide?</h2><p>Find browser-specific connection steps, supported webmail providers, key lookup details, and troubleshooting in the documentation.</p></div>
					<Link to="/docs/guide/browser-extension">Read the extension guide <ArrowRight size={18} aria-hidden="true"/></Link>
				</div>
			</section>
		</main>
	</Layout>;
}
