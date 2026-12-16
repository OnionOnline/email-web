import React, {useEffect, useState} from 'react';
import Link from '@docusaurus/Link';
import {Bell, Trash2} from 'lucide-react';
import styles from './styles.module.css';

type NotificationState = {email:string|null;prompted:boolean};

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
	useEffect(()=>{let active=true;void request('/api/notification-email').then(result=>{if(active){setState(result);setEmail(result.email??'');}}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Could not load notification settings.');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[]);
	async function save(event:React.FormEvent):Promise<void>{
		event.preventDefault();setBusy(true);setError('');setStatus('');
		try{const result=await request('/api/notification-email',{method:'PUT',body:JSON.stringify({email})});setState(result);setEmail(result.email??'');setStatus('Notification email saved.');}
		catch(cause){setError(cause instanceof Error?cause.message:'Could not save notification email.');}finally{setBusy(false);}
	}
	async function skip():Promise<void>{
		if(!window.confirm('Without a notification email, you may miss payment reminders and permanently lose unpaid aliases and their sender lists. Continue without one?'))return;
		setBusy(true);setError('');
		try{setState(await request('/api/notification-email',{method:'PUT',body:JSON.stringify({skip:true})}));setStatus('You can add a notification email later in settings.');}
		catch(cause){setError(cause instanceof Error?cause.message:'Could not save your choice.');}finally{setBusy(false);}
	}
	async function remove():Promise<void>{
		if(!window.confirm('Delete your notification email? You may miss payment reminders and important account notices, which can lead to permanent deletion of unpaid aliases.'))return;
		setBusy(true);setError('');
		try{setState(await request('/api/notification-email',{method:'DELETE'}));setEmail('');setStatus('Notification email removed.');}
		catch(cause){setError(cause instanceof Error?cause.message:'Could not remove notification email.');}finally{setBusy(false);}
	}
	if(promptOnly&&(loading||state.prompted&&!error))return null;
	return <section className={styles.card} aria-labelledby="notification-email-title"><div className={styles.heading}><span className={styles.icon}><Bell size={20} aria-hidden="true"/></span><div><h2 id="notification-email-title">{promptOnly?'Stay informed about your account':'Notification email'}</h2><p>{promptOnly?'Add an email address after registration so you receive payment reminders and important account notices.':'Use an address you check regularly for payment and account notices.'}</p></div></div>
		{loading?<p>Loading notification settings…</p>:<><form onSubmit={event=>void save(event)} className={styles.form}><label htmlFor="notification-email-address">Email address</label><div className={styles.controls}><input id="notification-email-address" type="email" required maxLength={254} autoComplete="email" value={email} onChange={event=>setEmail(event.target.value)} placeholder="you@example.com"/><button type="submit" disabled={busy||!email.trim()}>{busy?'Saving…':'Save email'}</button></div><small>{email.length} / 254 characters</small></form><p className={styles.warning}>Without this address, you may miss payment reminders. Unpaid aliases and their unused sender lists can be permanently deleted after the grace period.</p><div className={styles.actions}>{promptOnly?<button type="button" className={styles.textButton} disabled={busy} onClick={()=>void skip()}>Skip for now</button>:<>{state.email&&<button type="button" className={styles.danger} disabled={busy} onClick={()=>void remove()}><Trash2 size={16} aria-hidden="true"/>Remove email</button>}<Link to="/account">Back to dashboard</Link></>}</div></>}
		{error&&<p className={styles.error} role="alert">{error}</p>}{status&&!promptOnly&&<p className={styles.status} role="status">{status}</p>}
	</section>;
}
