import React, {useEffect, useState} from 'react';
import Link from '@docusaurus/Link';
import {ArrowLeft, Bell, CheckCircle2, Trash2, X} from 'lucide-react';
import ConfirmDialog from '../ConfirmDialog';
import styles from './styles.module.css';

type NotificationState = {email: string | null; prompted: boolean; suggestedEmail?: string};

async function request(path:string, init?:RequestInit):Promise<NotificationState> {
	const response=await fetch(path,{headers:{'Content-Type':'application/json'},...init});
	if(response.status===204)return {email:null,prompted:true};
	const data=await response.json() as NotificationState&{error?:string};
	if(!response.ok)throw new Error(data.error||'Could not update notification email.');
	return data;
}

export default function NotificationEmail({promptOnly=false}:{promptOnly?:boolean}):React.JSX.Element|null {
	const [loading,setLoading]=useState(true);
	const [state,setState]=useState<NotificationState>({email:null,prompted:false});
	const [email,setEmail]=useState('');
	const [busy,setBusy]=useState(false);
	const [error,setError]=useState('');
	const [status,setStatus]=useState('');
	const [confirmation,setConfirmation]=useState<'skip'|'remove'|null>(null);
	useEffect(() => {
		let active = true;
		void request(promptOnly ? '/api/notification-email?prompt=1' : '/api/notification-email').then(result => {
			if (!active) return;
			const {suggestedEmail, ...choice} = result;
			setState(choice);
			setEmail(choice.email ?? (promptOnly && !choice.prompted ? suggestedEmail : undefined) ?? '');
		}).catch(cause => {
			if (active) setError(cause instanceof Error ? cause.message : 'Could not load notification settings.');
		}).finally(() => {if (active) setLoading(false);});
		return () => {active = false;};
	}, [promptOnly]);
	useEffect(()=>{if(!status)return;const timeout=window.setTimeout(()=>setStatus(''),5000);return()=>window.clearTimeout(timeout);},[status]);
	async function save(event:React.FormEvent):Promise<void>{
		event.preventDefault();if(state.email)return;setBusy(true);setError('');setStatus('');
		try{const result=await request('/api/notification-email',{method:'PUT',body:JSON.stringify({email})});setState(result);setEmail(result.email??'');setStatus('Notification email saved.');}
		catch(cause){setError(cause instanceof Error?cause.message:'Could not save notification email.');}finally{setBusy(false);}
	}
	async function skip():Promise<void>{
		setBusy(true);setError('');
		try{setState(await request('/api/notification-email',{method:'PUT',body:JSON.stringify({skip:true})}));setEmail('');setConfirmation(null);setStatus('You can add a notification email later in settings.');}
		catch(cause){setError(cause instanceof Error?cause.message:'Could not save your choice.');}finally{setBusy(false);}
	}
	async function remove():Promise<void>{
		setBusy(true);setError('');
		try{setState(await request('/api/notification-email',{method:'DELETE'}));setConfirmation(null);setEmail('');setStatus('Notification email removed.');}
		catch(cause){setError(cause instanceof Error?cause.message:'Could not remove notification email.');}finally{setBusy(false);}
	}
	if(promptOnly&&(loading||state.prompted&&!error))return null;
	return <section className={styles.card} aria-labelledby="notification-email-title"><div className={styles.heading}><span className={styles.icon}><Bell size={20} aria-hidden="true"/></span><div><h2 id="notification-email-title">{promptOnly?'Stay informed about your account':'Notification email'}</h2><p>{promptOnly?'Add an email address after registration so you receive payment reminders and important account notices.':'Use an address you check regularly for payment and account notices.'}</p></div></div>
		{error&&<p className={styles.error} role="alert">{error}</p>}{status&&!promptOnly&&<div className={styles.status} role="status"><CheckCircle2 size={18} aria-hidden="true"/><span>{status}</span><button type="button" aria-label="Dismiss message" onClick={()=>setStatus('')}><X size={16} aria-hidden="true"/></button></div>}
		{loading?<p className={styles.loading}>Loading notification settings…</p>:<>{state.email?<div className={styles.savedAddress}><span>Email address</span><strong>{state.email}</strong><small>To use another address, remove this one first.</small></div>:<><form onSubmit={event=>void save(event)} className={styles.form}><label htmlFor="notification-email-address">Email address</label><div className={styles.controls}><input id="notification-email-address" type="email" required maxLength={254} autoComplete="email" value={email} onChange={event=>{setEmail(event.target.value);setStatus('');}} placeholder="you@example.com"/><button type="submit" disabled={busy||!email.trim()}>{busy?'Saving…':'Save email'}</button></div><small>{email.length} / 254 characters</small></form><p className={styles.warning}>Without a notification email, you may miss payment reminders. Unpaid aliases and their unused sender lists can be permanently deleted after the grace period.</p></>}<div className={styles.actions}>{promptOnly?<button type="button" className={styles.skipButton} disabled={busy} onClick={()=>setConfirmation('skip')}>Skip for now</button>:<>{state.email&&<button type="button" className={styles.removeButton} disabled={busy} onClick={()=>setConfirmation('remove')}><Trash2 size={16} aria-hidden="true"/>Remove email</button>}<Link className={styles.backLink} to="/account"><ArrowLeft size={17} aria-hidden="true"/>Back to dashboard</Link></>}</div></>}
		{confirmation==='skip'&&<ConfirmDialog title="Continue without notifications?" description="Without a notification email, you may miss payment reminders and important account notices. Unpaid aliases and their sender lists can be permanently deleted." confirmLabel="Skip email" busy={busy} onCancel={()=>setConfirmation(null)} onConfirm={()=>void skip()}/>}
		{confirmation==='remove'&&<ConfirmDialog title="Remove notification email?" description="You may miss payment reminders and important account notices. Missing a payment can lead to permanent deletion of unpaid aliases and their sender lists." confirmLabel="Remove email" destructive busy={busy} onCancel={()=>setConfirmation(null)} onConfirm={()=>void remove()}/>}
	</section>;
}
