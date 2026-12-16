import React, {useCallback, useEffect, useMemo, useState} from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Head from '@docusaurus/Head';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {authClient, getAuthUser} from '../lib/auth-client';
import styles from './account.module.css';

type WhitelistMode = 'default' | 'off' | 'custom';
type WhitelistEntry = {id:string;kind:'email'|'regex';value:string;sampleAddress:string|null};
type Redirection = {id:string;sourceAddress:string;orderable:boolean;destinationAddress:string;preservePlus:boolean;whitelistMode:WhitelistMode;requireSignature:boolean;sponsored:boolean;sponsoredLevel:number|null;expiresAt:string|null;graceUntil:string|null;subscriptionStatus:string|null;paymentProvider:string|null;cancelAtPeriodEnd:boolean;renewsAt:string|null;remainingDays:number|null;active:boolean};
type PaymentMethods = {stripe:boolean;corepay:boolean;coreport:boolean;gatepay:boolean};
type FormState = {sourceAddress:string;destinationAddress:string;preservePlus:boolean;whitelistMode:WhitelistMode;requireSignature:boolean};
const EMPTY_FORM: FormState = {sourceAddress:'',destinationAddress:'',preservePlus:false,whitelistMode:'default',requireSignature:false};

async function api<T>(path:string,init?:RequestInit):Promise<T>{const response=await fetch(path,{headers:{'Content-Type':'application/json'},...init});if(!response.ok){const data=await response.json().catch(()=>({error:'Request failed.'})) as {error?:string};throw new Error(data.error||'Request failed.');}return response.status===204?undefined as T:response.json() as Promise<T>;}

function RedirectionForm({initial,editing,busy,onCancel,onSave}:{initial:FormState;editing:boolean;busy:boolean;onCancel:()=>void;onSave:(form:FormState)=>Promise<void>}):React.JSX.Element{
	const[form,setForm]=useState(initial);
	const localPart=form.sourceAddress.split('@')[0];
	return <form className={styles.form} onSubmit={(event)=>{event.preventDefault();void onSave(form);}}>
		<div className={styles.addressGroup}><label htmlFor="alias-local-part">Onion Email address</label><span className={styles.addressField}><input id="alias-local-part" type="text" required maxLength={64} pattern={'[^@+\\s]+'} title="Enter an address name without @, +, or spaces" autoComplete="off" autoCapitalize="none" spellCheck={false} value={localPart} placeholder="first.last" onChange={(event)=>setForm({...form,sourceAddress:`${event.target.value}@onion.email`})}/><select aria-label="Email domain" value="@onion.email" onChange={()=>{}}><option value="@onion.email">@onion.email</option></select></span><small>Plain addresses only. The + character is not accepted.</small></div>
		<label>Redirect to<input type="email" required value={form.destinationAddress} placeholder="private@example.com" onChange={(event)=>setForm({...form,destinationAddress:event.target.value})}/><small>Your private destination also needs to be a plain address.</small></label>
		<label className={styles.checkbox}><input type="checkbox" checked={form.preservePlus} onChange={(event)=>setForm({...form,preservePlus:event.target.checked})}/><span><strong>Forward + addressing</strong><small>Send name+orders@onion.email to private+orders@example.com.</small></span></label>
		<label className={styles.checkbox}><input type="checkbox" checked={form.requireSignature} onChange={(event)=>setForm({...form,requireSignature:event.target.checked})}/><span><strong>Require an email signature</strong><small>Reject unsigned messages. The worker checks for a signature but does not verify the sender’s key.</small></span></label>
		<label>Sender whitelist<select value={form.whitelistMode} onChange={(event)=>setForm({...form,whitelistMode:event.target.value as WhitelistMode})}><option value="default">Default whitelist (default)</option><option value="off">Off — disable whitelisting</option><option value="custom">Custom — use my whitelist</option></select><small>{form.whitelistMode==='custom'?<>Uses only your saved custom entries. <Link to="/account/whitelist">Manage your whitelist</Link>.</>:form.whitelistMode==='off'?'All senders must pass the normal encryption checks and the signature check if enabled.':'Allow the portal’s default senders for onboarding and provider verification codes.'}</small></label>
		{form.whitelistMode==='default'&&<p><a href="/docs/guide/whitelisted-senders" target="_blank" rel="noopener noreferrer">View whitelisted email addresses ↗</a></p>}
		<div className={styles.formActions}><button type="button" className={styles.secondary} onClick={onCancel}>Cancel</button><button type="submit" className={styles.primary} disabled={busy}>{busy?'Saving…':editing?'Save changes':'Create alias'}</button></div>
	</form>;
}

export function CustomWhitelist():React.JSX.Element {
	const [entries,setEntries]=useState<WhitelistEntry[]>([]);
	const [kind,setKind]=useState<'email'|'regex'>('email');
	const [value,setValue]=useState('');
	const [sampleAddress,setSampleAddress]=useState('');
	const [loading,setLoading]=useState(true);
	const [busy,setBusy]=useState(false);
	const [error,setError]=useState<string>();
	const [status,setStatus]=useState('');
	useEffect(()=>{
		let active=true;
		void api<{entries:WhitelistEntry[]}>('/api/whitelist').then(result=>{if(active)setEntries(result.entries);}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Could not load whitelist.');}).finally(()=>{if(active)setLoading(false);});
		return ()=>{active=false;};
	},[]);
	async function add(event:React.FormEvent):Promise<void> {
		event.preventDefault();setBusy(true);setError(undefined);setStatus('');
		try {
			const result=await api<{entry:WhitelistEntry}>('/api/whitelist',{method:'POST',body:JSON.stringify({kind,value,sampleAddress})});
			setEntries(current=>[...current,result.entry]);setValue('');setSampleAddress('');setStatus('Whitelist entry added.');
		} catch(cause){setError(cause instanceof Error?cause.message:'Could not add entry.');} finally{setBusy(false);}
	}
	async function remove(id:string):Promise<void> {
		setBusy(true);setError(undefined);setStatus('');
		try {
			await api(`/api/whitelist/${id}`,{method:'DELETE'});setEntries(current=>current.filter(entry=>entry.id!==id));setStatus('Whitelist entry removed.');
		} catch(cause){setError(cause instanceof Error?cause.message:'Could not remove entry.');} finally{setBusy(false);}
	}
	return <section className={styles.whitelist} aria-labelledby="custom-whitelist-title">
		<h2 id="custom-whitelist-title">Sender exceptions</h2>
		<p>Your list is shared by your aliases set to <strong>Custom</strong>. Matching senders can send onboarding messages and verification codes without the normal encryption or signature checks. Portal defaults are not included.</p>
		{error&&<p className={styles.error} role="alert">{error}</p>}
		<p role="status">{loading?'Loading whitelist…':`${entries.length} / 100 entries`}{status&&` · ${status}`}</p>
		{!loading&&<>
			<form className={styles.form} onSubmit={event=>void add(event)}>
				<label>Entry type<select value={kind} disabled={busy} onChange={event=>setKind(event.target.value as 'email'|'regex')}><option value="email">Email address</option><option value="regex">Regex pattern</option></select></label>
				<label>{kind==='email'?'Email address':'Email regex pattern'}<input type={kind==='email'?'email':'text'} required maxLength={kind==='email'?254:512} value={value} disabled={busy||entries.length>=100} onChange={event=>setValue(event.target.value)} placeholder={kind==='email'?'codes@example.com':String.raw`noreply\+[a-f0-9]+@am\.atlassian\.com`}/></label>
				{kind==='regex'&&<label>Example email address<input type="email" required maxLength={254} value={sampleAddress} disabled={busy} onChange={event=>setSampleAddress(event.target.value)} placeholder="noreply+abc123@am.atlassian.com"/><small>The pattern must match this entire email. Matching ignores letter case. Use RE2 regex syntax; lookaround and backreferences are not supported.</small></label>}
				<div><button className={styles.primary} type="submit" disabled={busy||entries.length>=100}>{busy?'Saving…':'Add whitelist entry'}</button></div>
			</form>
			{entries.length===100&&<p>Limit reached. Remove an entry to add another.</p>}
			{entries.length>0?<div className={styles.tableScroll}><table className={styles.whitelistTable}><thead><tr><th scope="col">Type</th><th scope="col">Sender or pattern</th><th scope="col"><span className={styles.visuallyHidden}>Actions</span></th></tr></thead><tbody>{entries.map(entry=><tr key={entry.id}><td><span className={styles.entryType}>{entry.kind==='email'?'Email':'Regex'}</span></td><td><code>{entry.value}</code></td><td><button type="button" className={styles.secondary} disabled={busy} aria-label={`Remove ${entry.value}`} onClick={()=>void remove(entry.id)}>Remove</button></td></tr>)}</tbody></table></div>:<p className={styles.emptyWhitelist}>No custom entries yet. Aliases using Custom mode will apply normal checks to every sender until you add entries.</p>}
		</>}
	</section>;
}

function Portal():React.JSX.Element{
	const{data,isPending}=authClient.useSession();const user=getAuthUser(data);const isAuthenticated=Boolean(user&&!user.isAnonymous);
	const[redirections,setRedirections]=useState<Redirection[]>([]);const[loading,setLoading]=useState(true);const[busy,setBusy]=useState(false);const[error,setError]=useState<string>();const[formMode,setFormMode]=useState<'new'|string|null>(null);
	const[methods,setMethods]=useState<PaymentMethods>({stripe:false,corepay:false,coreport:false,gatepay:false});
	const hasPaymentMethods=Object.values(methods).some(Boolean);
	const[monthsByAlias,setMonthsByAlias]=useState<Record<string,number>>({});
	const load=useCallback(async()=>{if(!isAuthenticated)return;setLoading(true);try{const result=await api<{redirections:Redirection[]}>('/api/redirections');setRedirections(result.redirections);}catch(loadError){setError(loadError instanceof Error?loadError.message:'Could not load redirections.');}finally{setLoading(false);}},[isAuthenticated]);
	useEffect(()=>{void load();},[load]);const editing=useMemo(()=>redirections.find((item)=>item.id===formMode),[formMode,redirections]);
	useEffect(()=>{if(!isAuthenticated)return;void api<{methods:PaymentMethods}>('/api/payment-methods').then(result=>setMethods(result.methods)).catch(()=>setError('Payment methods could not be loaded. Please refresh.'));},[isAuthenticated]);
	async function checkout(id:string,provider:'stripe'|'corepay'):Promise<void>{setBusy(true);setError(undefined);try{const suffix=provider==='corepay'?'subscribe-corepay':'subscribe';const result=await api<{checkoutUrl:string}>(`/api/redirections/${id}/${suffix}`,{method:'POST'});window.location.assign(result.checkoutUrl);}catch(checkoutError){setError(checkoutError instanceof Error?checkoutError.message:'Could not start subscription.');setBusy(false);}}
	async function extend(id:string,provider:'coreport'|'gatepay'):Promise<void>{setBusy(true);setError(undefined);try{const suffix=provider==='gatepay'?'extend-gatepay':'extend';const result=await api<{checkoutUrl:string}>(`/api/redirections/${id}/${suffix}`,{method:'POST',body:JSON.stringify({months:monthsByAlias[id]??1})});window.location.assign(result.checkoutUrl);}catch(cause){setError(cause instanceof Error?cause.message:'Could not start the one-time payment.');setBusy(false);}}
	async function manageBilling(id:string):Promise<void>{setBusy(true);setError(undefined);try{const result=await api<{portalUrl:string}>(`/api/redirections/${id}/billing-portal`,{method:'POST'});window.location.assign(result.portalUrl);}catch(billingError){setError(billingError instanceof Error?billingError.message:'Could not open Stripe billing.');setBusy(false);}}
	async function save(form:FormState):Promise<void>{setBusy(true);setError(undefined);try{if(editing){await api(`/api/redirections/${editing.id}`,{method:'PUT',body:JSON.stringify(form)});}else{await api('/api/redirections',{method:'POST',body:JSON.stringify(form)});}setFormMode(null);await load();}catch(saveError){setError(saveError instanceof Error?saveError.message:'Could not save alias.');}finally{setBusy(false);}}
	async function remove(redirection:Redirection):Promise<void>{const warning=redirection.paymentProvider==='corepay'?'Cancel the recurring payment with your provider first; removing this alias cannot cancel it.':redirection.paymentProvider==='stripe'?'Its Stripe subscription will be canceled immediately.':'';if(!window.confirm(`Remove ${redirection.sourceAddress}? This cannot be undone and remaining paid time will be lost. ${warning}`))return;setBusy(true);try{await api(`/api/redirections/${redirection.id}`,{method:'DELETE'});await load();}catch(removeError){setError(removeError instanceof Error?removeError.message:'Could not remove alias.');}finally{setBusy(false);}}
	if(isPending)return <div className={styles.center}>Loading your account…</div>;
	if(!user||user.isAnonymous)return <div className={styles.center}><h1>Sign in required</h1><p>Sign in with CorePass or Connect to manage your redirections.</p><Link className={styles.primaryLink} to="/login">Sign in</Link></div>;
	return <main className={styles.page}><div className="container">
		<header className={styles.header}><div><p className={styles.kicker}>User area</p><h1>Email aliases</h1></div><button className={styles.primary} onClick={()=>setFormMode('new')}>New alias</button></header>
		{error&&<div className={styles.error} role="alert">{error}<button onClick={()=>setError(undefined)} aria-label="Dismiss">×</button></div>}
		<section className={styles.billingBar}><div><strong>US$10 per alias per month</strong><span>{hasPaymentMethods?'Choose an available payment method below. Sponsored aliases remain free.':'New payments are temporarily unavailable. Existing paid time remains on your aliases; sponsored aliases remain free.'}</span></div></section>
		{loading?<div className={styles.empty}>Loading aliases…</div>:redirections.length===0?<div className={styles.empty}><h2>No aliases yet</h2><p>{hasPaymentMethods?'Create a private Onion Email address, then choose an available payment method.':'Create a private Onion Email address. Payment options will appear here when available.'}</p><button className={styles.primary} onClick={()=>setFormMode('new')}>Create an alias</button></div>:<div className={styles.list}>{redirections.map((item)=><article className={styles.row} key={item.id}>
			<div className={styles.route}><strong>{item.sourceAddress}</strong><span>→</span><span>{item.destinationAddress}</span>{item.preservePlus&&<small>+ addressing forwarded</small>}</div>
			<div className={item.active?styles.active:styles.expired}>{item.sponsored?<><strong>{item.sponsoredLevel===1?'Free sponsored':item.sponsoredLevel===2?'Early adopter':'Sponsored'}</strong><span>No payment required</span></>:<><strong>{item.graceUntil?'Payment grace':item.subscriptionStatus==='checkout_pending'?'Checkout pending':item.subscriptionStatus==='active'&&item.active&&!item.cancelAtPeriodEnd?'Subscribed':item.active?`${item.remainingDays} days left`:'Inactive'}</strong><span>{item.graceUntil?`Access until ${new Date(item.graceUntil).toLocaleDateString()}`:item.cancelAtPeriodEnd&&item.expiresAt?`Ends ${new Date(item.expiresAt).toLocaleDateString()}`:item.paymentProvider==='stripe'&&item.renewsAt?`Renews ${new Date(item.renewsAt).toLocaleDateString()}`:item.expiresAt?`Paid until ${new Date(item.expiresAt).toLocaleDateString()}`:hasPaymentMethods?'Payment required':'Payments unavailable'}</span></>}</div>
			<div className={styles.rowActions}>
				<button onClick={()=>setFormMode(item.id)}>Edit</button>
				{!item.sponsored&&<>
					{item.paymentProvider==='stripe'&&item.subscriptionStatus&&!['canceled','incomplete_expired','checkout_pending'].includes(item.subscriptionStatus)?<button disabled={busy} onClick={()=>void manageBilling(item.id)}>Manage Stripe</button>:null}
					{item.paymentProvider==='corepay'&&item.subscriptionStatus==='active'?<span className={styles.providerNote}>Cancel renewals with your payment provider</span>:null}
					{!item.orderable?<span className={styles.providerNote}>Reserved address · new orders unavailable</span>:null}
					{item.orderable&&item.paymentProvider!=='corepay'&&(!item.subscriptionStatus||['canceled','incomplete_expired'].includes(item.subscriptionStatus)||item.subscriptionStatus==='checkout_pending')&&methods.stripe?<button disabled={busy} onClick={()=>void checkout(item.id,'stripe')}>Subscribe with Stripe</button>:null}
					{item.orderable&&(!item.subscriptionStatus||['canceled','incomplete_expired'].includes(item.subscriptionStatus)||item.subscriptionStatus==='checkout_pending'&&item.paymentProvider==='corepay')&&methods.corepay?<button disabled={busy} onClick={()=>void checkout(item.id,'corepay')}>{item.subscriptionStatus==='checkout_pending'?'Continue CorePay':'Subscribe with CorePay'}</button>:null}
					{item.orderable&&(methods.coreport||methods.gatepay)&&(!item.subscriptionStatus||['canceled','incomplete_expired'].includes(item.subscriptionStatus)||item.cancelAtPeriodEnd)?<div className={styles.monthPicker}><label htmlFor={`months-${item.id}`}>Add months</label><select id={`months-${item.id}`} aria-label={`Months to add to ${item.sourceAddress}`} value={monthsByAlias[item.id]??1} onChange={event=>setMonthsByAlias(current=>({...current,[item.id]:Number(event.target.value)}))}>{[1,2,3,6,12,24].map(months=><option key={months} value={months}>{months}</option>)}</select>{methods.coreport?<button disabled={busy} onClick={()=>void extend(item.id,'coreport')}>Pay once with CorePort</button>:null}{methods.gatepay?<button disabled={busy} onClick={()=>void extend(item.id,'gatepay')}>Crypto Payment · {10*(monthsByAlias[item.id]??1)} USDT</button>:null}</div>:null}
				</>}
				<button className={styles.danger} disabled={busy} onClick={()=>void remove(item)}>Remove</button>
			</div>
		</article>)}</div>}
		<div className={styles.accountLinks}><Link to="/account/whitelist">Manage custom whitelist →</Link></div>
		{formMode&&<div className={styles.modalBackdrop} role="presentation" onMouseDown={(event)=>{if(event.currentTarget===event.target)setFormMode(null);}}><section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="redirection-form-title"><h2 id="redirection-form-title">{editing?'Edit alias':'New alias'}</h2><p>{editing?'Changes apply immediately and do not affect your paid expiry.':hasPaymentMethods?'Create the alias, then choose an available payment method.':'Create the alias now. Payment options will appear when available.'}</p><RedirectionForm key={formMode} editing={Boolean(editing)} busy={busy} initial={editing?{sourceAddress:editing.sourceAddress,destinationAddress:editing.destinationAddress,preservePlus:editing.preservePlus,whitelistMode:editing.whitelistMode ?? 'default',requireSignature:editing.requireSignature ?? false}:EMPTY_FORM} onCancel={()=>setFormMode(null)} onSave={save}/></section></div>}
	</div></main>;
}

export default function Account():React.JSX.Element{return <Layout title="Email aliases" description="Manage Onion Email aliases and monthly subscriptions."><Head><meta name="robots" content="noindex, nofollow" /></Head><BrowserOnly fallback={<div className={styles.center}>Loading your account…</div>}>{()=><Portal/>}</BrowserOnly></Layout>;}
