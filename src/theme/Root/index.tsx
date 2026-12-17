import React, {useEffect} from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import {authClient, getAuthUser} from '../../lib/auth-client';
import {mergeReferrals, normalizeReferrals, parsePendingReferrals, REFERRAL_PENDING_MS, REFERRAL_STORAGE_KEY} from '../../lib/referrals';

function ReferralCapture(): null {
	const {data, isPending} = authClient.useSession();
	const user = getAuthUser(data);

	useEffect(() => {
		const url = new URL(window.location.href);
		const values = url.searchParams.getAll('ref');
		if (values.length === 0) return;
		const referrals = normalizeReferrals(values);
		if (referrals) {
			try {
				const now = Date.now();
				const stored = sessionStorage.getItem(REFERRAL_STORAGE_KEY);
				let existing = null;
				try {if (stored) existing = parsePendingReferrals(JSON.parse(stored), now);} catch { /* Replace invalid pending data. */ }
				const merged = mergeReferrals(existing?.referrals ?? [], referrals);
				if (merged) sessionStorage.setItem(REFERRAL_STORAGE_KEY, JSON.stringify({referrals: merged, expiresAt: existing?.expiresAt ?? now + REFERRAL_PENDING_MS}));
			} catch { /* Storage can be unavailable in private browsing. */ }
		}
		url.searchParams.delete('ref');
		window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
	}, []);

	useEffect(() => {
		if (isPending || !user || user.isAnonymous) return;
		let stored: string | null;
		try {stored = sessionStorage.getItem(REFERRAL_STORAGE_KEY);} catch {return;}
		if (!stored) return;
		let pending = null;
		try {pending = parsePendingReferrals(JSON.parse(stored));} catch { /* Invalid stored value is discarded below. */ }
		if (!pending) {sessionStorage.removeItem(REFERRAL_STORAGE_KEY);return;}
		void fetch('/api/referral', {
			method: 'POST',
			headers: {'Content-Type': 'application/json'},
			body: JSON.stringify({referrals: pending.referrals}),
		}).then(response => {
			if ((response.ok || response.status === 400) && sessionStorage.getItem(REFERRAL_STORAGE_KEY) === stored) sessionStorage.removeItem(REFERRAL_STORAGE_KEY);
		}).catch(() => { /* Keep the referral for the next page load. */ });
	}, [isPending, user?.id, user?.isAnonymous]);
	return null;
}

export default function Root({children}: {children: React.ReactNode}): React.JSX.Element {
	return <><BrowserOnly fallback={null}>{() => <ReferralCapture/>}</BrowserOnly>{children}</>;
}
