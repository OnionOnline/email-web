import React, {useState} from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Head from '@docusaurus/Head';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {authClient, getAuthUser} from '../lib/auth-client';
import styles from './login.module.css';
import ConnectLogin from '../components/ConnectLogin';
import CorePassLogin, {type CorePassMode} from '../components/CorePassLogin';

function LoginCard({mode, setMode}: {mode: CorePassMode; setMode: (mode: CorePassMode) => void}): React.JSX.Element {
	const {data, isPending} = authClient.useSession();
	const user = getAuthUser(data);
	const [isConnecting, setIsConnecting] = useState(false);
	const [isUsingCorePass, setIsUsingCorePass] = useState(false);

	if (isPending) return <div className={styles.status}>Checking your session…</div>;
	if (user && !user.isAnonymous) {
		return <div className={styles.signedIn}>{user.image && <img src={user.image} alt="" referrerPolicy="no-referrer"/>}<p>Signed in as</p><strong>{user.name}</strong><span>{user.email.endsWith('@connect.invalid') ? 'Connect wallet' : user.email.endsWith('@corepass.onion.email') ? `CorePass ${user.coreId ?? ''}` : user.email}</span><Link className={styles.continueButton} to="/account">Continue to your account</Link></div>;
	}

	return <><CorePassLogin disabled={isConnecting} pendingRegistration={Boolean(user?.isAnonymous)} mode={mode} setMode={setMode} onBusyChange={setIsUsingCorePass}/>{mode === 'login' && !user?.isAnonymous && <><div className={styles.loginDivider}>Other ways to continue</div><ConnectLogin disabled={isUsingCorePass} comingSoon onBusyChange={setIsConnecting}/></>}<p className={styles.terms}>By continuing, you agree to use Onion Email responsibly and accept the service privacy policy.</p></>;
}

export default function Login(): React.JSX.Element {
	const [mode, setMode] = useState<CorePassMode>('login');
	const recovering = mode === 'restore' || mode === 'restore-wait' || mode === 'restore-ready';
	return <Layout title={recovering ? 'Recover account' : mode === 'login' ? 'Sign in' : 'Register'} description="Access your Onion Email account with CorePass."><Head><meta name="robots" content="noindex, nofollow" /></Head><main className={styles.page}><section className={styles.card}><div className={styles.badge}>Private by design</div><h1>{recovering ? 'Recover account' : mode === 'login' ? <>Sign in to <span className={styles.headingBrand}>Onion Email</span></> : <>Register for <span className={styles.headingBrand}>Onion Email</span></>}</h1>{mode === 'login' && <p className={styles.intro}>Use CorePass to access your Onion Email account.</p>}<BrowserOnly fallback={<div className={styles.status}>Loading sign in…</div>}>{() => <LoginCard mode={mode} setMode={setMode}/>}</BrowserOnly></section></main></Layout>;
}
