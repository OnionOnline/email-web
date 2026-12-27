import React, {useEffect, useState} from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Head from '@docusaurus/Head';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {authClient, getAuthUser, type AuthUser} from '../lib/auth-client';
import styles from './login.module.css';
import CorePassLogin, {type CorePassMode} from '../components/CorePassLogin';

function LoginCard({mode, setMode}: {mode: CorePassMode; setMode: (mode: CorePassMode) => void}): React.JSX.Element {
	// Better Auth re-enters isPending after a passkey response. Replacing the
	// form then loses its verification result, error, and recovery challenge.
	// Only use the initial session to choose which view to open.
	const [user, setUser] = useState<AuthUser | null>();
	useEffect(() => {
		let active = true;
		void authClient.getSession()
			.then(({data}) => {if (active) setUser(getAuthUser(data));})
			.catch(() => {if (active) setUser(null);});
		return () => {active = false;};
	}, []);

	if (user === undefined) return <div className={styles.status}>Checking your session…</div>;
	if (user?.coreId && !user.isAnonymous && mode === 'login') {
		return <div className={styles.signedIn}><p>Your account is ready.</p><Link className={styles.continueButton} to="/account">Continue to your account</Link></div>;
	}

	return <><CorePassLogin pendingRegistration={Boolean(user?.isAnonymous)} mode={mode} setMode={setMode}/><p className={styles.terms}>By continuing, you agree to use Onion Email responsibly and accept the service privacy policy.</p></>;
}

export default function Login(): React.JSX.Element {
	const [mode, setMode] = useState<CorePassMode>('login');
	const recovering = mode === 'restore' || mode === 'restore-wait' || mode === 'restore-ready';
	return <Layout title={recovering ? 'Recover account' : mode === 'login' ? 'Sign in' : 'Register'} description="Access your Onion Email account with CorePass."><Head><meta name="robots" content="noindex, nofollow" /></Head><main className={styles.page}><section className={styles.card}><div className={styles.badge}>Private by design</div><h1>{recovering ? 'Recover account' : mode === 'login' ? <>Sign in to <span className={styles.headingBrand}>Onion Email</span></> : <>Register for <span className={styles.headingBrand}>Onion Email</span></>}</h1>{mode === 'login' && <p className={styles.intro}>Use CorePass to access your Onion Email account.</p>}<BrowserOnly fallback={<div className={styles.status}>Loading sign in…</div>}>{() => <LoginCard mode={mode} setMode={setMode}/>}</BrowserOnly></section></main></Layout>;
}
