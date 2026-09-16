import React, {useState} from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {authClient, getAuthUser} from '../lib/auth-client';
import styles from './login.module.css';
import ConnectLogin from '../components/ConnectLogin';

function GoogleIcon(): React.JSX.Element {
	return <svg aria-hidden="true" viewBox="0 0 24 24"><path fill="#4285f4" d="M21.6 12.2c0-.7-.1-1.5-.2-2.2H12v4.3h5.4a4.6 4.6 0 0 1-2 3v2.8h3.5c2-1.9 3.2-4.6 3.2-7.9z"/><path fill="#34a853" d="M12 22c2.9 0 5.3-1 7-2.5l-3.5-2.8c-1 .7-2.1 1-3.5 1a6.1 6.1 0 0 1-5.8-4.2H2.6v2.9A10.6 10.6 0 0 0 12 22z"/><path fill="#fbbc05" d="M6.2 13.5a6.4 6.4 0 0 1 0-4V6.6H2.6a10.7 10.7 0 0 0 0 9.8z"/><path fill="#ea4335" d="M12 5.3c1.6 0 3 .5 4.1 1.6l3.1-3A10.4 10.4 0 0 0 2.6 6.6l3.6 2.9A6.1 6.1 0 0 1 12 5.3z"/></svg>;
}

function LoginCard(): React.JSX.Element {
	const {data, isPending} = authClient.useSession();
	const user = getAuthUser(data);
	const [error, setError] = useState<string>();
	const [isSigningIn, setIsSigningIn] = useState(false);
	const [isConnecting, setIsConnecting] = useState(false);

	async function signIn(): Promise<void> {
		setError(undefined);
		setIsSigningIn(true);
		try {
			const result = await authClient.signIn.social({provider: 'google', callbackURL: '/account', errorCallbackURL: '/login?error=google'});
			if (result?.error) {
				setError(result.error.message || 'Google sign-in could not be started.');
				setIsSigningIn(false);
			}
		} catch {
			setError('Google sign-in could not be started. Please try again.');
			setIsSigningIn(false);
		}
	}

	if (isPending) return <div className={styles.status}>Checking your session…</div>;
	if (user) {
		return <div className={styles.signedIn}>{user.image && <img src={user.image} alt="" referrerPolicy="no-referrer"/>}<p>Signed in as</p><strong>{user.name}</strong><span>{user.email.endsWith('@connect.invalid') ? 'Connect wallet' : user.email}</span><Link className={styles.continueButton} to="/account">Continue to your account</Link></div>;
	}

	return <><button className={styles.googleButton} type="button" onClick={signIn} disabled={isSigningIn || isConnecting}><GoogleIcon/>{isSigningIn ? 'Opening Google…' : 'Continue with Google'}</button><ConnectLogin disabled={isSigningIn} onBusyChange={setIsConnecting}/>{error && <p className={styles.error} role="alert">{error}</p>}<p className={styles.terms}>By continuing, you agree to use Onion Email responsibly and accept the service privacy policy.</p></>;
}

export default function Login(): React.JSX.Element {
	return <Layout title="Sign in" description="Sign in to Onion Email with Google or Connect."><main className={styles.page}><section className={styles.card}><div className={styles.badge}>Private by design</div><h1>Sign in to Onion Email</h1><p className={styles.intro}>Use Google or your Connect wallet to securely create or access your Onion Email account.</p><BrowserOnly fallback={<div className={styles.status}>Loading sign in…</div>}>{() => <LoginCard/>}</BrowserOnly><div className={styles.securityNote}><span aria-hidden="true">✓</span><p>Sign in securely with Google or approve a request in your wallet. Your password and private keys stay with you.</p></div></section></main></Layout>;
}
