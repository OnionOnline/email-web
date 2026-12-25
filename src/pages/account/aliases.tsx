import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Head from '@docusaurus/Head';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpDown, Check, ChevronDown, ChevronLeft, ChevronRight, CreditCard, ExternalLink, Mail, Pencil, Plus, Trash2, X} from 'lucide-react';
import ConfirmDialog from '../../components/ConfirmDialog';
import DestinationVerificationDialog from '../../components/DestinationVerificationDialog';
import {authClient, getAuthUser} from '../../lib/auth-client';
import {parsePendingReferrals, REFERRAL_STORAGE_KEY} from '../../lib/referrals';
import {validateWhitelistRegex} from '../../lib/whitelist-regex';
import {oneTimePriceCents} from '../../lib/payment-pricing';
import styles from '../account.module.css';

type WhitelistMode = 'default' | 'off' | 'custom';
type WhitelistList = {id:string;name:string};
type WhitelistEntry = {id:string;kind:'email'|'regex';value:string};
type WhitelistSortKey = 'kind' | 'value';
type Redirection = {id:string;sourceAddress:string;orderable:boolean;destinationAddress:string;destinationVerification:'verified'|'pending'|'missing'|'disabled'|'unknown';subaddressCount:number;unverifiedSubaddressCount:number;preservePlus:boolean;whitelistMode:WhitelistMode;whitelistId:string|null;requireSignature:boolean;sponsored:boolean;sponsoredLevel:number|null;expiresAt:string|null;graceUntil:string|null;subscriptionStatus:string|null;subscriptionPeriodDays:number|null;paymentProvider:string|null;cancelAtPeriodEnd:boolean;renewsAt:string|null;remainingDays:number|null;active:boolean};
type PaymentMethods = {corepay:boolean;coreport:boolean;gatepay:boolean};
type PaymentChoice = 'corepay-once' | 'coreport' | 'gatepay' | 'corepay-recurring';
export type FormState = {sourceAddress:string;destinationAddress:string;preservePlus:boolean;whitelistMode:WhitelistMode;whitelistId:string|null;requireSignature:boolean};
export const EMPTY_FORM: FormState = {sourceAddress:'',destinationAddress:'',preservePlus:true,whitelistMode:'default',whitelistId:null,requireSignature:false};
const ALIAS_PAGE_SIZES = [10, 25, 50, 100];

function aliasInitial(address:string):string {
	const initial=address.charAt(0).toUpperCase();
	return /^[A-Z0-9]$/.test(initial)?initial:'Other';
}

export class ApiError extends Error {
	constructor(message:string,readonly code?:string,readonly email?:string,readonly verificationStatus?:'missing'|'pending') {super(message);}
}
export type DestinationVerificationStatus = 'disabled'|'verified'|'pending'|'missing'|'sent';
export async function api<T>(path:string,init?:RequestInit):Promise<T>{const response=await fetch(path,{headers:{'Content-Type':'application/json'},...init});if(!response.ok){const data=await response.json().catch(()=>({error:'Request failed.'})) as {error?:string;code?:string;email?:string;status?:'missing'|'pending'};throw new ApiError(data.error||'Request failed.',data.code,data.email,data.status);}return response.status===204?undefined as T:response.json() as Promise<T>;}
export function checkDestination(email:string,action:'request'|'check'|'resend'):Promise<{email:string;status:DestinationVerificationStatus}>{return api('/api/destination-verification',{method:'POST',body:JSON.stringify({email,action})});}

export function RedirectionForm({initial,editing,busy,whitelists,onCancel,onSave}:{initial:FormState;editing:boolean;busy:boolean;whitelists:WhitelistList[];onCancel:()=>void;onSave:(form:FormState)=>Promise<void>}):React.JSX.Element{
	const[form,setForm]=useState(initial);
	const localPart=form.sourceAddress.split('@')[0];
	return <form className={styles.form} onSubmit={(event)=>{event.preventDefault();if(form.whitelistMode==='custom'&&!form.whitelistId)return;void onSave(form);}}>
		<div className={styles.addressGroup}><label htmlFor="alias-local-part">Onion Email address</label><span className={styles.addressField}><input id="alias-local-part" type="text" required maxLength={64} pattern={'[^@+\\s]+'} title="Enter an address name without @, +, or spaces" autoComplete="off" autoCapitalize="none" spellCheck={false} value={localPart} placeholder="first.last" onChange={(event)=>setForm({...form,sourceAddress:`${event.target.value}@onion.email`})}/><select aria-label="Email domain" value="@onion.email" onChange={()=>{}}><option value="@onion.email">@onion.email</option></select></span><small>Plain addresses only. The + character is not accepted.</small></div>
		<label>Redirect to<input type="email" required maxLength={90} value={form.destinationAddress} placeholder="private@example.com" onChange={(event)=>setForm({...form,destinationAddress:event.target.value})}/><small>Your private destination must be a plain address. You may need to verify it before payment or a change.</small></label>
		<label className={styles.checkbox}><input type="checkbox" checked={form.preservePlus} onChange={(event)=>setForm({...form,preservePlus:event.target.checked})}/><span><strong>Keep + tag in forwarding header</strong><small>Tagged mail uses your base destination unless you add a specific subaddress route. Keep the full incoming address in X-Forwarded-To.</small></span></label>
		<label className={styles.checkbox}><input type="checkbox" checked={form.requireSignature} onChange={(event)=>setForm({...form,requireSignature:event.target.checked})}/><span><strong>Require an email signature</strong><small>Reject unsigned messages. The worker checks for a signature but does not verify the sender’s key.</small></span></label>
		<label>Sender whitelist<select value={form.whitelistMode} onChange={(event)=>{const mode=event.target.value as WhitelistMode;setForm({...form,whitelistMode:mode,whitelistId:mode==='custom'?form.whitelistId??whitelists[0]?.id??null:null});}}><option value="default">Default whitelist (default)</option><option value="off">Off — disable whitelisting</option><option value="custom">Custom — choose a whitelist</option></select><small>{form.whitelistMode==='custom'?<>Only senders in your selected list bypass normal checks. <Link to="/account/whitelist">Manage whitelists</Link>.</>:form.whitelistMode==='off'?'All senders must pass the normal encryption checks and the signature check if enabled.':'Allow the portal’s default senders for onboarding and provider verification codes.'}</small></label>
		{form.whitelistMode==='custom'&&<label>Choose whitelist<select required value={form.whitelistId??''} onChange={event=>setForm({...form,whitelistId:event.target.value})}><option value="" disabled>Select a whitelist</option>{whitelists.map(list=><option key={list.id} value={list.id}>{list.name}</option>)}</select>{whitelists.length===0&&<small>Create a list on the <Link to="/account/whitelist">whitelist page</Link> first.</small>}</label>}
		{form.whitelistMode==='default'&&<p><a className={styles.iconLink} href="/docs/guide/whitelisted-senders" target="_blank" rel="noopener noreferrer">View whitelisted email addresses <ExternalLink size={16} aria-hidden="true"/></a></p>}
		<div className={styles.formActions}><button type="button" className={styles.secondary} onClick={onCancel}><X size={16} aria-hidden="true"/>Cancel</button><button type="submit" className={styles.primary} disabled={busy||(form.whitelistMode==='custom'&&!form.whitelistId)}>{editing?<Check size={17} aria-hidden="true"/>:<CreditCard size={17} aria-hidden="true"/>}{busy?'Saving…':editing?'Save changes':'Continue to payment'}</button></div>
	</form>;
}

type Subaddress = {id:string;tag:string;sourceAddress:string;destinationAddress:string;destinationVerification:'verified'|'pending'|'missing'|'disabled'|'unknown'};
type SubaddressForm = {tag:string;destinationAddress:string;id?:string};

function SubaddressDialog({alias,onClose}:{alias:Redirection;onClose:()=>void}):React.JSX.Element {
	const [items,setItems]=useState<Subaddress[]>([]);
	const [form,setForm]=useState<SubaddressForm>({tag:'',destinationAddress:alias.destinationAddress});
	const [loading,setLoading]=useState(true);
	const [busy,setBusy]=useState(false);
	const [error,setError]=useState<string>();
	const [verification,setVerification]=useState<{email:string;status:'missing'|'pending'|'sent';form?:SubaddressForm}|null>(null);
	const [verificationError,setVerificationError]=useState<string>();
	const [deleting,setDeleting]=useState<Subaddress|null>(null);
	const localPart=alias.sourceAddress.slice(0,alias.sourceAddress.indexOf('@'));
	const maxTagLength=Math.max(0,64-localPart.length-1);
	const endpoint=`/api/redirections/${alias.id}/subaddresses`;
	const load=useCallback(async()=>{
		setLoading(true);
		try {const result=await api<{subaddresses:Subaddress[]}>(endpoint);setItems(result.subaddresses);setError(undefined);}
		catch(cause){setError(cause instanceof Error?cause.message:'Could not load subaddresses.');}
		finally{setLoading(false);}
	},[endpoint]);
	useEffect(()=>{void load();},[load]);
	async function save(next:SubaddressForm,verifiedInDialog=false):Promise<void>{
		setBusy(true);setError(undefined);
		try{
			if(!verifiedInDialog){const status=await checkDestination(next.destinationAddress,'request');if(status.status!=='verified'&&status.status!=='disabled'){setVerification({email:status.email,status:status.status,form:next});setVerificationError(undefined);return;}}
			const path=next.id?`${endpoint}/${next.id}`:endpoint;
			const result=await api<{subaddresses:Subaddress[]}>(path,{method:next.id?'PUT':'POST',body:JSON.stringify({tag:next.tag,destinationAddress:next.destinationAddress})});
			setItems(result.subaddresses);setForm({tag:'',destinationAddress:alias.destinationAddress});setVerification(null);
		}catch(cause){
			if(cause instanceof ApiError&&cause.code==='DESTINATION_VERIFICATION_REQUIRED'){setVerification({email:cause.email??next.destinationAddress,status:cause.verificationStatus??'pending',form:next});setVerificationError(undefined);}
			else setError(cause instanceof Error?cause.message:'Could not save subaddress.');
		}finally{setBusy(false);}
	}
	async function continueVerification(action:'check'|'request'|'resend'):Promise<void>{
		if(!verification)return;
		setBusy(true);setVerificationError(undefined);
		try{const result=await checkDestination(verification.email,action);if(result.status==='verified'||result.status==='disabled'){const pending=verification.form;setVerification(null);if(pending)await save(pending,true);else await load();}else{setVerification({...verification,status:result.status});if(action==='check')setVerificationError('This address is still awaiting verification. Open the link in your inbox, then try again.');}}
		catch(cause){setVerificationError(cause instanceof Error?cause.message:'Could not check verification.');}
		finally{setBusy(false);}
	}
	async function remove(item:Subaddress):Promise<void>{
		setBusy(true);setError(undefined);
		try{await api(`${endpoint}/${item.id}`,{method:'DELETE'});setItems(current=>current.filter(route=>route.id!==item.id));if(form.id===item.id)setForm({tag:'',destinationAddress:alias.destinationAddress});setDeleting(null);}
		catch(cause){setError(cause instanceof Error?cause.message:'Could not remove subaddress.');}
		finally{setBusy(false);}
	}
	return <div className={styles.modalBackdrop} role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget&&!busy)onClose();}}>
		<section className={`${styles.modal} ${styles.subaddressModal}`} role="dialog" aria-modal="true" aria-labelledby="subaddress-title">
			<div className={styles.subaddressHeader}><div><p className={styles.kicker}>Incoming mail routes</p><h2 id="subaddress-title">Subaddresses</h2><p>{alias.sourceAddress}</p></div><button type="button" className={styles.paymentClose} aria-label="Close subaddresses" disabled={busy} onClick={onClose}><X size={20} aria-hidden="true"/></button></div>
			<p>Mail to an unlisted tag goes to the base destination. Add a tag here to send it to the same or another verified mailbox. These routes are included with your base alias and inherit its sender rules.</p>
			{error&&<p className={styles.paymentError} role="alert">{error}</p>}
			{loading?<p>Loading subaddresses…</p>:items.length>0?<div className={styles.subaddressList}>{items.map(item=><div key={item.id} className={styles.subaddressRow}><div><strong>{item.sourceAddress}</strong><span>→ {item.destinationAddress}</span><small>{item.destinationVerification==='verified'?'Verified destination':item.destinationVerification==='missing'||item.destinationVerification==='pending'?'Verification required':item.destinationVerification==='unknown'?'Verification status unavailable':'Destination check disabled'}</small></div><div className={styles.subaddressActions}>{(item.destinationVerification==='missing'||item.destinationVerification==='pending')&&<button type="button" disabled={busy} onClick={()=>{setVerification({email:item.destinationAddress,status:item.destinationVerification==='missing'?'missing':'pending'});setVerificationError(undefined);}}>Verify</button>}<button type="button" disabled={busy} onClick={()=>setForm({id:item.id,tag:item.tag,destinationAddress:item.destinationAddress})}><Pencil size={15} aria-hidden="true"/>Edit</button><button type="button" disabled={busy} onClick={()=>setDeleting(item)}><Trash2 size={15} aria-hidden="true"/>Remove</button></div></div>)}</div>:<p className={styles.subaddressEmpty}>No custom tags yet. All tagged mail uses {alias.destinationAddress}.</p>}
			{maxTagLength>0?<form className={styles.form} onSubmit={event=>{event.preventDefault();void save(form);}}><h3>{form.id?'Edit tag':'Add a tag'}</h3><label>Tag<span className={styles.subaddressPreview}>{localPart}+<input type="text" required pattern="[A-Za-z0-9][A-Za-z0-9._-]*" maxLength={maxTagLength} value={form.tag} onChange={event=>setForm({...form,tag:event.target.value})} placeholder="orders"/>@onion.email</span><small>Letters, numbers, dots, underscores and hyphens. No extra payment for tags.</small></label><label>Forward to<input type="email" required maxLength={90} value={form.destinationAddress} onChange={event=>setForm({...form,destinationAddress:event.target.value})}/><small>Every destination, including one shared with the base alias, must be verified.</small></label><div className={styles.formActions}>{form.id&&<button type="button" className={styles.secondary} disabled={busy} onClick={()=>setForm({tag:'',destinationAddress:alias.destinationAddress})}>Cancel edit</button>}<button className={styles.primary} type="submit" disabled={busy}><Plus size={16} aria-hidden="true"/>{busy?'Saving…':form.id?'Save tag':'Add tag'}</button></div></form>:<p>This base address is too long to add a tag within the 64-character email local-part limit.</p>}
		</section>
		{verification&&<DestinationVerificationDialog email={verification.email} status={verification.status} busy={busy} error={verificationError} onCancel={()=>{setVerification(null);setVerificationError(undefined);}} onCheck={()=>void continueVerification('check')} onRequest={()=>void continueVerification('request')} onResend={()=>void continueVerification('resend')}/>}
		{deleting&&<ConfirmDialog title="Remove subaddress?" description={<>Mail to <strong>{deleting.sourceAddress}</strong> will use the base destination <strong>{alias.destinationAddress}</strong> after removal.</>} confirmLabel="Remove tag" destructive busy={busy} onCancel={()=>setDeleting(null)} onConfirm={()=>void remove(deleting)}/>}
	</div>;
}

export function CustomWhitelist():React.JSX.Element {
	const [lists,setLists]=useState<WhitelistList[]>([]);
	const [selectedListId,setSelectedListId]=useState('');
	const selectedListRef=useRef('');
	const [listName,setListName]=useState('');
	const [renameName,setRenameName]=useState('');
	const [renaming,setRenaming]=useState(false);
	const [confirmingDelete,setConfirmingDelete]=useState<string|null>(null);
	const [entries,setEntries]=useState<WhitelistEntry[]>([]);
	const [kind,setKind]=useState<'email'|'regex'>('email');
	const [value,setValue]=useState('');
	const [loading,setLoading]=useState(true);
	const [busy,setBusy]=useState(false);
	const [error,setError]=useState<string>();
	const [status,setStatus]=useState('');
	const [sortKey,setSortKey]=useState<WhitelistSortKey>('value');
	const [sortDirection,setSortDirection]=useState<'asc'|'desc'>('asc');
	const [page,setPage]=useState(1);
	const [pageSize,setPageSize]=useState(10);
	const regexCount=entries.filter(entry=>entry.kind==='regex').length;
	const regexFull=kind==='regex'&&regexCount>=10;
	const regexValidation=useMemo(()=>kind==='regex'&&value.trim()?validateWhitelistRegex(value):null,[kind,value]);
	const sortedEntries=useMemo(()=>[...entries].sort((a,b)=>{
		const comparison=a[sortKey].localeCompare(b[sortKey],undefined,{sensitivity:'base'});
		return (sortDirection==='asc'?comparison:-comparison)||a.id.localeCompare(b.id);
	}),[entries,sortKey,sortDirection]);
	const pageCount=Math.max(1,Math.ceil(entries.length/pageSize));
	const currentPage=Math.min(page,pageCount);
	const pageEntries=sortedEntries.slice((currentPage-1)*pageSize,currentPage*pageSize);
	function sortBy(key:WhitelistSortKey):void {
		if(sortKey===key)setSortDirection(current=>current==='asc'?'desc':'asc');
		else{setSortKey(key);setSortDirection('asc');}
		setPage(1);
	}
	async function selectList(id:string):Promise<void>{
		selectedListRef.current=id;setSelectedListId(id);setEntries([]);setPage(1);setLoading(true);setError(undefined);
		try{const result=await api<{entries:WhitelistEntry[]}>(`/api/whitelists/${id}/entries`);if(selectedListRef.current===id)setEntries(result.entries);}catch(cause){if(selectedListRef.current===id)setError(cause instanceof Error?cause.message:'Could not load whitelist.');}finally{if(selectedListRef.current===id)setLoading(false);}
	}
	useEffect(()=>{void api<{lists:WhitelistList[]}>('/api/whitelists').then(result=>{setLists(result.lists);if(result.lists[0]){setRenameName(result.lists[0].name);void selectList(result.lists[0].id);}else setLoading(false);}).catch(cause=>{setError(cause instanceof Error?cause.message:'Could not load whitelists.');setLoading(false);});},[]);
	async function createList(event:React.FormEvent):Promise<void>{
		event.preventDefault();setBusy(true);setError(undefined);
		try{const result=await api<{list:WhitelistList}>('/api/whitelists',{method:'POST',body:JSON.stringify({name:listName})});setLists(current=>[...current,result.list].sort((a,b)=>a.name.localeCompare(b.name)));setListName('');setRenameName(result.list.name);setRenaming(false);selectedListRef.current=result.list.id;setSelectedListId(result.list.id);setEntries([]);setStatus('');}
		catch(cause){setError(cause instanceof Error?cause.message:'Could not create whitelist.');}finally{setBusy(false);}
	}
	async function renameList(event:React.FormEvent):Promise<void>{
		event.preventDefault();setBusy(true);setError(undefined);
		try{const result=await api<{list:WhitelistList}>(`/api/whitelists/${selectedListId}`,{method:'PUT',body:JSON.stringify({name:renameName})});setLists(current=>current.map(list=>list.id===selectedListId?result.list:list).sort((a,b)=>a.name.localeCompare(b.name)));setRenaming(false);setStatus('Whitelist renamed.');}
		catch(cause){setError(cause instanceof Error?cause.message:'Could not rename whitelist.');}finally{setBusy(false);}
	}
	async function removeList(id:string):Promise<void>{
		setBusy(true);setError(undefined);
		try{await api(`/api/whitelists/${id}`,{method:'DELETE'});selectedListRef.current='';setConfirmingDelete(null);setRenaming(false);setError(undefined);const remaining=lists.filter(list=>list.id!==id);setLists(remaining);setStatus('Whitelist deleted.');if(remaining[0]){setRenameName(remaining[0].name);await selectList(remaining[0].id);}else{setSelectedListId('');setRenameName('');setEntries([]);setLoading(false);}}
		catch(cause){setError(cause instanceof Error?cause.message:'Could not delete whitelist.');}finally{setBusy(false);}
	}
	async function add(event:React.FormEvent):Promise<void> {
		event.preventDefault();setBusy(true);setError(undefined);setStatus('');
		if(regexValidation?.error){setError(regexValidation.error);setBusy(false);return;}
		try {
			const result=await api<{entry:WhitelistEntry}>(`/api/whitelists/${selectedListId}/entries`,{method:'POST',body:JSON.stringify({kind,value})});
			setEntries(current=>[...current,result.entry]);setValue('');setStatus('Whitelist entry added.');
		} catch(cause){setError(cause instanceof Error?cause.message:'Could not add entry.');} finally{setBusy(false);}
	}
	async function remove(id:string):Promise<void> {
		setBusy(true);setError(undefined);setStatus('');
		try {
			await api(`/api/whitelists/${selectedListId}/entries/${id}`,{method:'DELETE'});setEntries(current=>current.filter(entry=>entry.id!==id));setStatus('Whitelist entry removed.');
		} catch(cause){setError(cause instanceof Error?cause.message:'Could not remove entry.');} finally{setBusy(false);}
	}
	return <section className={styles.whitelist} aria-labelledby="custom-whitelist-title">
		<h2 id="custom-whitelist-title">Sender exceptions</h2>
		<p>Each alias can use one of your saved lists. Matching senders can bypass the normal encryption or signature checks. Portal defaults are not included.</p>
		{error&&<p className={styles.error} role="alert">{error}</p>}
		<form className={styles.listForm} onSubmit={event=>void createList(event)}><label>New whitelist name<input required maxLength={16} pattern="[a-z_-]{1,16}" title="Use lowercase letters, underscores, or hyphens; no spaces" value={listName} onChange={event=>setListName(event.target.value)} placeholder="work_senders"/><small>1–16 characters: a–z, _ or -</small></label><button className={styles.primary} type="submit" disabled={busy||lists.length>=10||!/^[a-z_-]{1,16}$/.test(listName)}><Plus size={17} aria-hidden="true"/>Create whitelist</button><span className={styles.listCount}>{lists.length} / 10 whitelists</span></form>
		{lists.length>0&&<><div className={styles.listToolbar}><label>Selected whitelist<select value={selectedListId} disabled={busy} onChange={event=>{const list=lists.find(item=>item.id===event.target.value);setRenameName(list?.name??'');setRenaming(false);setStatus('');void selectList(event.target.value);}}>{lists.map(list=><option key={list.id} value={list.id}>{list.name}</option>)}</select></label><div className={styles.listActions}><button className={styles.secondary} type="button" disabled={busy} onClick={()=>{setRenameName(lists.find(list=>list.id===selectedListId)?.name??'');setRenaming(true);}}>Rename</button><button className={styles.danger} type="button" disabled={busy} onClick={()=>setConfirmingDelete(selectedListId)}><Trash2 size={16} aria-hidden="true"/>Delete list</button></div></div>{renaming&&<form className={styles.renameForm} onSubmit={event=>void renameList(event)}><label>New name<input autoFocus required maxLength={16} pattern="[a-z_-]{1,16}" title="Use lowercase letters, underscores, or hyphens; no spaces" value={renameName} onChange={event=>setRenameName(event.target.value)}/></label><button className={styles.primary} type="submit" disabled={busy||!/^[a-z_-]{1,16}$/.test(renameName)}>Save name</button><button className={styles.secondary} type="button" onClick={()=>setRenaming(false)}>Cancel</button></form>}
		<p role="status">{loading?'Loading whitelist…':`${entries.length} / 100 entries · ${regexCount} / 10 regex patterns`}{status&&` · ${status}`}</p>
		{!loading&&<>
			<form className={styles.form} onSubmit={event=>void add(event)}>
				<label>Entry type<select value={kind} disabled={busy} onChange={event=>setKind(event.target.value as 'email'|'regex')}><option value="email">Email address</option><option value="regex">Regex pattern</option></select></label>
				<label>{kind==='email'?'Email address':'Email regex pattern'}<input type={kind==='email'?'email':'text'} required maxLength={kind==='email'?254:512} value={value} disabled={busy||entries.length>=100||regexFull} aria-invalid={Boolean(regexValidation?.error)} aria-describedby={regexValidation?.error?'whitelist-regex-error':undefined} onChange={event=>{setValue(event.target.value);setError(undefined);}} placeholder={kind==='email'?'codes@example.com':String.raw`noreply\+[a-f0-9]+@am\.atlassian\.com`}/>{kind==='email'&&<small>{value.length} / 254 characters</small>}{regexValidation?.error&&<small id="whitelist-regex-error" className={styles.regexError}>{regexValidation.error}</small>}</label>
				{kind==='regex'&&<div className={styles.regexHelp}><p>The pattern must match the entire sender address. Matching ignores letter case. Lookaround and backreferences are not supported.</p><div><a className={styles.iconLink} href="https://regex101.com/?flavor=golang" target="_blank" rel="noopener noreferrer">Test on regex101 (Golang flavor) <ExternalLink size={15} aria-hidden="true"/></a><a className={styles.iconLink} href="/docs/guide/whitelist-regex" target="_blank" rel="noopener noreferrer">Accepted regex syntax <ExternalLink size={15} aria-hidden="true"/></a></div></div>}
				<div><button className={styles.primary} type="submit" disabled={busy||entries.length>=100||regexFull||Boolean(regexValidation?.error)}><Plus size={17} aria-hidden="true"/>{busy?'Saving…':'Add whitelist entry'}</button></div>
			</form>
			{entries.length===100&&<p>Limit reached. Remove an entry to add another.</p>}
			{regexFull&&<p>Regex limit reached. Remove a pattern to add another.</p>}
			{entries.length>0?<div className={styles.tableCard}>
				<div className={styles.tableScroll}><table className={styles.whitelistTable}>
					<thead><tr>
						<th scope="col" aria-sort={sortKey==='kind'?(sortDirection==='asc'?'ascending':'descending'):'none'}><button className={styles.sortButton} type="button" onClick={()=>sortBy('kind')}>Type {sortKey==='kind'?(sortDirection==='asc'?<ArrowUp size={15} aria-hidden="true"/>:<ArrowDown size={15} aria-hidden="true"/>):<ArrowUpDown size={15} aria-hidden="true"/>}</button></th>
						<th scope="col" aria-sort={sortKey==='value'?(sortDirection==='asc'?'ascending':'descending'):'none'}><button className={styles.sortButton} type="button" onClick={()=>sortBy('value')}>Sender or pattern {sortKey==='value'?(sortDirection==='asc'?<ArrowUp size={15} aria-hidden="true"/>:<ArrowDown size={15} aria-hidden="true"/>):<ArrowUpDown size={15} aria-hidden="true"/>}</button></th>
						<th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>
					</tr></thead>
					<tbody>{pageEntries.map(entry=><tr key={entry.id}><td><span className={styles.entryType}>{entry.kind==='email'?'Email':'Regex'}</span></td><td><code>{entry.value}</code></td><td><button type="button" className={styles.secondary} disabled={busy} aria-label={`Remove ${entry.value}`} onClick={()=>void remove(entry.id)}><Trash2 size={16} aria-hidden="true"/>Remove</button></td></tr>)}</tbody>
				</table></div>
				<div className={styles.tablePagination}><span>{(currentPage-1)*pageSize+1}–{Math.min(currentPage*pageSize,entries.length)} of {entries.length}</span><label>Rows per page <select value={pageSize} onChange={event=>{setPageSize(Number(event.target.value));setPage(1);}}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option><option value={100}>100</option></select></label><div className={styles.pageControls}><button type="button" aria-label="Previous page" disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}><ChevronLeft size={18} aria-hidden="true"/></button><span>Page {currentPage} of {pageCount}</span><button type="button" aria-label="Next page" disabled={currentPage===pageCount} onClick={()=>setPage(currentPage+1)}><ChevronRight size={18} aria-hidden="true"/></button></div></div>
			</div>:<p className={styles.emptyWhitelist}>No custom entries yet. Aliases using Custom mode will apply normal checks to every sender until you add entries.</p>}
		</>}</>}
		{confirmingDelete&&<ConfirmDialog title="Delete whitelist?" description={<>Permanently delete <strong>{lists.find(list=>list.id===confirmingDelete)?.name}</strong> and all {entries.length} sender {entries.length===1?'entry':'entries'} inside it. This cannot be undone. Aliases using this list must be switched first.</>} confirmLabel="Delete whitelist" destructive busy={busy} onCancel={()=>setConfirmingDelete(null)} onConfirm={()=>void removeList(confirmingDelete)}/>}
	</section>;
}

function Portal():React.JSX.Element{
	const{data,isPending}=authClient.useSession();const user=getAuthUser(data);const isAuthenticated=Boolean(user&&!user.isAnonymous);
	const[redirections,setRedirections]=useState<Redirection[]>([]);const[loading,setLoading]=useState(true);const[busy,setBusy]=useState(false);const[error,setError]=useState<string>();const[formMode,setFormMode]=useState<string|null>(null);const[confirmingAlias,setConfirmingAlias]=useState<Redirection|null>(null);
	const[formError,setFormError]=useState<string>();
	const[subaddressAlias,setSubaddressAlias]=useState<Redirection|null>(null);
	const[verification,setVerification]=useState<{email:string;status:'missing'|'pending'|'sent';form?:FormState}|null>(null);
	const[verificationError,setVerificationError]=useState<string>();
	const[whitelists,setWhitelists]=useState<WhitelistList[]>([]);
	const[methods,setMethods]=useState<PaymentMethods>({corepay:false,coreport:false,gatepay:false});
	const[pricePerPeriodCents,setPricePerPeriodCents]=useState(1000);
	const hasPaymentMethods=Object.values(methods).some(Boolean);
	const[paymentAlias,setPaymentAlias]=useState<Redirection|null>(null);
	const[paymentChoice,setPaymentChoice]=useState<PaymentChoice>('corepay-once');
	const[paymentPeriods,setPaymentPeriods]=useState(12);
	const[paymentError,setPaymentError]=useState<string>();
	const[openActionsId,setOpenActionsId]=useState<string|null>(null);
	const[aliasSort,setAliasSort]=useState<'expiry'|'address-asc'|'address-desc'>('expiry');
	const[aliasFilter,setAliasFilter]=useState<string|null>(null);
	const[aliasPage,setAliasPage]=useState(1);
	const[aliasPageSize,setAliasPageSize]=useState(10);
	const aliasInitials=useMemo(()=>Array.from(new Set(redirections.map(item=>aliasInitial(item.sourceAddress)))).sort((a,b)=>a==='Other'?1:b==='Other'?-1:a.localeCompare(b,'en',{numeric:true})),[redirections]);
	useEffect(()=>{if(aliasFilter!==null&&!aliasInitials.includes(aliasFilter)){setAliasFilter(null);setAliasPage(1);}},[aliasFilter,aliasInitials]);
	const sortedRedirections=useMemo(()=>[...redirections].sort((a,b)=>aliasSort==='expiry'?((a.expiresAt?Date.parse(a.expiresAt):Infinity)-(b.expiresAt?Date.parse(b.expiresAt):Infinity)||a.sourceAddress.localeCompare(b.sourceAddress)):aliasSort==='address-asc'?a.sourceAddress.localeCompare(b.sourceAddress):b.sourceAddress.localeCompare(a.sourceAddress)),[redirections,aliasSort]);
	const activeAliasFilter=aliasFilter!==null&&aliasInitials.includes(aliasFilter)?aliasFilter:null;
	const filteredRedirections=useMemo(()=>activeAliasFilter===null?sortedRedirections:sortedRedirections.filter(item=>aliasInitial(item.sourceAddress)===activeAliasFilter),[sortedRedirections,activeAliasFilter]);
	const aliasPageCount=Math.max(1,Math.ceil(filteredRedirections.length/aliasPageSize));
	useEffect(()=>{setAliasPage(page=>Math.min(page,aliasPageCount));},[aliasPageCount]);
	useEffect(()=>{setOpenActionsId(null);},[aliasFilter,aliasPage,aliasPageSize,aliasSort]);
	const currentAliasPage=Math.min(aliasPage,aliasPageCount);
	const pageRedirections=filteredRedirections.slice((currentAliasPage-1)*aliasPageSize,currentAliasPage*aliasPageSize);
	const canSubscribe=(item:Redirection)=>methods.corepay&&item.orderable&&(item.subscriptionStatus==='checkout_pending'&&item.paymentProvider==='corepay'||item.paymentProvider!=='corepay'&&(!item.subscriptionStatus||['canceled','incomplete_expired'].includes(item.subscriptionStatus)));
	const canPayOnce=(item:Redirection)=>item.orderable&&(methods.corepay||methods.coreport||methods.gatepay)&&(!item.subscriptionStatus||['canceled','incomplete_expired'].includes(item.subscriptionStatus)||item.cancelAtPeriodEnd);
	const legacyRecurringPayment=paymentChoice==='corepay-recurring'&&paymentAlias?.subscriptionStatus==='checkout_pending'&&paymentAlias.subscriptionPeriodDays!==30;
	const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
	function openPayment(item:Redirection):void{
		setPaymentAlias(item);setPaymentPeriods(12);setPaymentError(undefined);
		setPaymentChoice(canPayOnce(item)?methods.coreport?'coreport':methods.corepay?'corepay-once':'gatepay':'corepay-recurring');
	}
	const load=useCallback(async()=>{if(!isAuthenticated)return;setLoading(true);try{const result=await api<{redirections:Redirection[]}>('/api/redirections');setRedirections(result.redirections);}catch(loadError){setError(loadError instanceof Error?loadError.message:'Could not load redirections.');}finally{setLoading(false);}},[isAuthenticated]);
	useEffect(()=>{void load();},[load]);const editing=useMemo(()=>redirections.find((item)=>item.id===formMode),[formMode,redirections]);
	useEffect(()=>{if(isAuthenticated)void api<{lists:WhitelistList[]}>('/api/whitelists').then(result=>setWhitelists(result.lists)).catch(()=>setError('Whitelists could not be loaded.'));},[isAuthenticated]);
	useEffect(()=>{if(!isAuthenticated)return;void api<{methods:PaymentMethods;pricePerPeriodCents:number}>('/api/payment-methods').then(result=>{setMethods(result.methods);if(Number.isFinite(result.pricePerPeriodCents)&&result.pricePerPeriodCents>0)setPricePerPeriodCents(result.pricePerPeriodCents);}).catch(()=>setError('Payment methods could not be loaded. Please refresh.'));},[isAuthenticated]);
	async function checkout(id:string):Promise<void>{setBusy(true);setPaymentError(undefined);try{const result=await api<{checkoutUrl:string}>(`/api/redirections/${id}/subscribe-corepay`,{method:'POST'});window.location.assign(result.checkoutUrl);}catch(checkoutError){setPaymentError(checkoutError instanceof Error?checkoutError.message:'Could not start subscription.');setBusy(false);}}
	async function extend(id:string,provider:'corepay'|'coreport'|'gatepay'):Promise<void>{setBusy(true);setPaymentError(undefined);try{const suffix=provider==='gatepay'?'extend-gatepay':provider==='corepay'?'extend-corepay':'extend';let referrals:string[]|null=null;if(provider==='coreport'){try{const stored=sessionStorage.getItem(REFERRAL_STORAGE_KEY);if(stored){const pending=parsePendingReferrals(JSON.parse(stored));if(pending)referrals=pending.referrals;else sessionStorage.removeItem(REFERRAL_STORAGE_KEY);}}catch{/* Ignore unavailable browser storage. */}}const result=await api<{checkoutUrl:string}>(`/api/redirections/${id}/${suffix}`,{method:'POST',body:JSON.stringify({months:paymentPeriods,...(referrals?{referrals}:{})})});window.location.assign(result.checkoutUrl);}catch(cause){setPaymentError(cause instanceof Error?cause.message:'Could not start the one-time payment.');setBusy(false);}}
	async function save(form:FormState,verifiedInDialog=false):Promise<void>{if(!editing)return;setBusy(true);setFormError(undefined);try{
		if(form.destinationAddress.trim().toLowerCase()!==editing.destinationAddress && !verifiedInDialog){const result=await checkDestination(form.destinationAddress,'request');if(result.status!=='verified'&&result.status!=='disabled'){setVerification({email:result.email,status:result.status,form});setVerificationError(undefined);return;}}
		await api(`/api/redirections/${editing.id}`,{method:'PUT',body:JSON.stringify(form)});setVerification(null);setFormMode(null);await load();
	}catch(saveError){if(saveError instanceof ApiError&&saveError.code==='DESTINATION_VERIFICATION_REQUIRED'){setVerification({email:saveError.email??form.destinationAddress,status:saveError.verificationStatus??'pending',form});setVerificationError(undefined);}else setFormError(saveError instanceof Error?saveError.message:'Could not save alias.');}finally{setBusy(false);}}
	async function continueVerification(action:'check'|'request'|'resend'):Promise<void>{if(!verification)return;setBusy(true);setVerificationError(undefined);try{const result=await checkDestination(verification.email,action);if(result.status==='verified'||result.status==='disabled'){const form=verification.form;setVerification(null);if(form)await save(form,true);else await load();}else{setVerification({...verification,status:result.status});if(action==='check')setVerificationError('This address is still awaiting verification. Open the link in your inbox, then try again.');}}catch(cause){setVerificationError(cause instanceof Error?cause.message:'Could not check verification.');}finally{setBusy(false);}}
	async function remove(redirection:Redirection):Promise<void>{setBusy(true);setError(undefined);try{await api(`/api/redirections/${redirection.id}`,{method:'DELETE'});setConfirmingAlias(null);await load();}catch(removeError){setError(removeError instanceof Error?removeError.message:'Could not remove alias.');}finally{setBusy(false);}}
	if(isPending)return <div className={styles.center}>Loading your account…</div>;
	if(!user||user.isAnonymous)return <div className={styles.center}><h1>Sign in required</h1><p>Sign in with CorePass to manage your aliases.</p><Link className={styles.primaryLink} to="/login">Sign in</Link></div>;
	return <main className={styles.page}><div className="container">
		<header className={styles.header}><div><p className={styles.kicker}>User area</p><h1>Email aliases</h1><Link className={styles.iconLink} to="/account"><ArrowLeft size={17} aria-hidden="true"/>Dashboard</Link></div><Link className={styles.primaryLink} to="/account/order"><Plus size={18} aria-hidden="true"/>Order new alias</Link></header>
		{error&&<div className={styles.error} role="alert">{error}<button onClick={()=>setError(undefined)} aria-label="Dismiss"><X size={18} aria-hidden="true"/></button></div>}
			<section className={styles.billingBar}><div><strong>{money(pricePerPeriodCents)} per alias per 30 days</strong><span>{hasPaymentMethods?'Use Payment on an alias to extend it. One-time payments cost $100 for 12 periods or $190 for 24 periods. Sponsored aliases remain free.':'New payments are temporarily unavailable. Existing paid time remains on your aliases; sponsored aliases remain free.'}</span></div></section>
		{loading?<div className={styles.empty}>Loading aliases…</div>:redirections.length===0?<div className={styles.empty}><h2>No aliases yet</h2><p>Choose an address and complete payment to add your first alias.</p><Link className={styles.primaryLink} to="/account/order"><Plus size={18} aria-hidden="true"/>Order new alias</Link></div>:<>
			<nav className={styles.aliasAlphabet} aria-label="Filter aliases by starting character">
				<button type="button" aria-label="Show all aliases" aria-pressed={activeAliasFilter===null} onClick={()=>{setAliasFilter(null);setAliasPage(1);}}>#</button>
				{aliasInitials.map(initial=><button key={initial} type="button" aria-label={initial==='Other'?'Show aliases with other starting characters':`Show aliases starting with ${initial}`} aria-pressed={activeAliasFilter===initial} onClick={()=>{setAliasFilter(initial);setAliasPage(1);}}>{initial}</button>)}
			</nav>
			<div className={styles.aliasTableToolbar}><span role="status">{activeAliasFilter===null?`${redirections.length} ${redirections.length===1?'alias':'aliases'}`:`${filteredRedirections.length} of ${redirections.length} aliases`}</span><label>Order by <select value={aliasSort} onChange={event=>{setAliasSort(event.target.value as typeof aliasSort);setAliasPage(1);}}><option value="expiry">Expiration date</option><option value="address-asc">Address A–Z</option><option value="address-desc">Address Z–A</option></select></label></div>
			<div className={styles.aliasTableCard}><div className={styles.aliasTableScroll}><table className={styles.aliasTable}><thead><tr><th scope="col">Alias</th><th scope="col">Forwards to</th><th scope="col">Status and expiration</th><th scope="col">Actions</th></tr></thead><tbody>{pageRedirections.map((item)=><tr key={item.id}>
			<td data-label="Alias"><div className={styles.aliasTableCell}><strong>{item.sourceAddress}</strong>{item.subaddressCount>0&&<small>{item.subaddressCount} custom {item.subaddressCount===1?'tag':'tags'}{item.unverifiedSubaddressCount>0?` · ${item.unverifiedSubaddressCount} need verification`:''}</small>}{item.preservePlus&&<small>+ tag kept in forwarding header</small>}{item.whitelistMode==='custom'&&<small>Whitelist: {whitelists.find(list=>list.id===item.whitelistId)?.name??'Unavailable'}</small>}</div></td>
			<td data-label="Forwards to"><div className={styles.aliasTableCell}><span>{item.destinationAddress}</span>{item.destinationVerification==='verified'&&<small>Verified for forwarding</small>}{(item.destinationVerification==='missing'||item.destinationVerification==='pending')&&<small>Verification required before forwarding</small>}{item.destinationVerification==='unknown'&&<small>Verification status unavailable</small>}</div></td>
			<td data-label="Status and expiration"><div className={`${styles.aliasTableCell} ${item.active?styles.active:styles.expired}`}>{item.sponsored?<><strong>{item.sponsoredLevel===1?'Free sponsored':item.sponsoredLevel===2?'Early adopter':'Sponsored'}</strong><span>No payment required</span></>:<><strong>{!item.active?'Delivery paused':item.subscriptionStatus==='checkout_pending'?'Checkout pending':item.subscriptionStatus==='active'&&item.active&&!item.cancelAtPeriodEnd?'Subscribed':item.active?`${item.remainingDays} days left`:'Inactive'}</strong><span>{item.graceUntil?`Access until ${new Date(item.graceUntil).toLocaleDateString()}`:item.cancelAtPeriodEnd&&item.expiresAt?`Ends ${new Date(item.expiresAt).toLocaleDateString()}`:item.expiresAt?`Expires ${new Date(item.expiresAt).toLocaleDateString()}`:hasPaymentMethods?'Payment required':'Payments unavailable'}</span></>}</div></td>
			<td data-label="Actions"><div className={styles.aliasActions} onKeyDown={event=>{if(event.key==='Escape')setOpenActionsId(null);}}>
				{(item.destinationVerification==='missing'||item.destinationVerification==='pending')&&<button type="button" className={styles.aliasVerifyButton} disabled={busy} onClick={()=>{setOpenActionsId(null);setVerification({email:item.destinationAddress,status:item.destinationVerification==='missing'?'missing':'pending'});setVerificationError(undefined);}}><Mail size={16} aria-hidden="true"/>Verify destination</button>}
				<div className={styles.aliasActionMain}>
					{!item.sponsored&&item.orderable&&(canPayOnce(item)||canSubscribe(item))?<button type="button" className={styles.aliasPayButton} disabled={busy} onClick={()=>{setOpenActionsId(null);openPayment(item);}}><CreditCard size={16} aria-hidden="true"/>Payment</button>:null}
					<button type="button" className={styles.aliasEditButton} disabled={busy} onClick={()=>{setOpenActionsId(null);setFormError(undefined);setFormMode(item.id);}}><Pencil size={16} aria-hidden="true"/>Edit</button>
					<button type="button" className={styles.aliasMoreButton} disabled={busy} aria-label={`More actions for ${item.sourceAddress}`} aria-expanded={openActionsId===item.id} aria-controls={openActionsId===item.id?`alias-actions-${item.id}`:undefined} onClick={()=>setOpenActionsId(current=>current===item.id?null:item.id)}>More <ChevronDown size={16} aria-hidden="true"/></button>
				</div>
				{!item.sponsored&&!item.orderable&&<small className={styles.providerNote}>Reserved address · new orders unavailable</small>}
				{openActionsId===item.id&&<div id={`alias-actions-${item.id}`} className={styles.aliasActionPanel} role="group" aria-label={`More actions for ${item.sourceAddress}`}>
					<button type="button" disabled={busy} onClick={()=>{setOpenActionsId(null);setSubaddressAlias(item);}}><Mail size={16} aria-hidden="true"/>Subaddresses</button>
					<button type="button" className={styles.aliasRemoveButton} disabled={busy} onClick={()=>{setOpenActionsId(null);setConfirmingAlias(item);}}><Trash2 size={16} aria-hidden="true"/>Remove alias</button>
				</div>}
			</div></td>
		</tr>)}</tbody></table></div>
				<div className={styles.tablePagination}><span>{(currentAliasPage-1)*aliasPageSize+1}–{Math.min(currentAliasPage*aliasPageSize,filteredRedirections.length)} of {filteredRedirections.length}</span><label>Rows per page <select value={aliasPageSize} onChange={event=>{setAliasPageSize(Number(event.target.value));setAliasPage(1);}}>{ALIAS_PAGE_SIZES.map(size=><option key={size} value={size}>{size}</option>)}</select></label><div className={styles.pageControls}><button type="button" aria-label="Previous aliases page" disabled={currentAliasPage===1} onClick={()=>setAliasPage(currentAliasPage-1)}><ChevronLeft size={18} aria-hidden="true"/></button><span>Page {currentAliasPage} of {aliasPageCount}</span><button type="button" aria-label="Next aliases page" disabled={currentAliasPage===aliasPageCount} onClick={()=>setAliasPage(currentAliasPage+1)}><ChevronRight size={18} aria-hidden="true"/></button></div></div>
			</div>
		</>}
		<div className={styles.accountLinks}><Link className={styles.iconLink} to="/account/whitelist">Manage sender whitelists <ArrowRight size={17} aria-hidden="true"/></Link></div>
			{paymentAlias&&<div className={styles.modalBackdrop} role="presentation" onMouseDown={event=>{if(event.currentTarget===event.target&&!busy)setPaymentAlias(null);}} onKeyDown={event=>{if(event.key==='Escape'&&!busy)setPaymentAlias(null);}}><section className={`${styles.modal} ${styles.paymentModal}`} role="dialog" aria-modal="true" aria-labelledby="payment-title" aria-describedby="payment-description">
				<div className={styles.paymentHeader}><div><p className={styles.kicker}>Alias payment</p><h2 id="payment-title">Extend your alias</h2><p id="payment-description">{paymentAlias.sourceAddress}</p></div><button type="button" className={styles.paymentClose} aria-label="Close payment dialog" autoFocus disabled={busy} onClick={()=>setPaymentAlias(null)}><X size={20} aria-hidden="true"/></button></div>
				<fieldset className={styles.paymentChoices}><legend>Payment method</legend>
					{canPayOnce(paymentAlias)&&methods.coreport&&<label className={paymentChoice==='coreport'?styles.paymentChoiceSelected:styles.paymentChoice}><input type="radio" name="payment-method" value="coreport" checked={paymentChoice==='coreport'} onChange={()=>setPaymentChoice('coreport')}/><span><strong>CorePort</strong><small>Card, Crypto, PayTo Payments</small></span></label>}
					{canPayOnce(paymentAlias)&&methods.corepay&&<label className={paymentChoice==='corepay-once'?styles.paymentChoiceSelected:styles.paymentChoice}><input type="radio" name="payment-method" value="corepay-once" checked={paymentChoice==='corepay-once'} onChange={()=>setPaymentChoice('corepay-once')}/><span><strong>CorePay</strong><small>Ping Exchange payment · one-time</small></span></label>}
					{canPayOnce(paymentAlias)&&methods.gatepay&&<label className={paymentChoice==='gatepay'?styles.paymentChoiceSelected:styles.paymentChoice}><input type="radio" name="payment-method" value="gatepay" checked={paymentChoice==='gatepay'} onChange={()=>setPaymentChoice('gatepay')}/><span><strong>Crypto payment</strong><small>One-time payment · USDT</small></span></label>}
					{canSubscribe(paymentAlias)&&<label className={paymentChoice==='corepay-recurring'?styles.paymentChoiceSelected:styles.paymentChoice}><input type="radio" name="payment-method" value="corepay-recurring" checked={paymentChoice==='corepay-recurring'} onChange={()=>setPaymentChoice('corepay-recurring')}/><span><strong>CorePay subscription</strong><small>Ping Exchange payment · {legacyRecurringPayment?'renews monthly':'renews every 30 days'}</small></span></label>}
				</fieldset>
				{paymentChoice!=='corepay-recurring'&&<label className={styles.paymentDuration}>Duration<select value={paymentPeriods} onChange={event=>setPaymentPeriods(Number(event.target.value))}>{[1,2,3,6,12,24].map(months=><option key={months} value={months}>{months} × 30 days</option>)}</select></label>}
				<div className={styles.paymentSummary}><div><span>{legacyRecurringPayment?'Price per calendar month':'Price per 30 days'}</span><strong>{money(pricePerPeriodCents)}</strong></div>{paymentChoice!=='corepay-recurring'&&<div><span>Duration</span><strong>{paymentPeriods} × 30 days</strong></div>}<div><span>Subtotal</span><strong>{money(pricePerPeriodCents*(paymentChoice==='corepay-recurring'?1:paymentPeriods))}</strong></div>{paymentChoice!=='corepay-recurring'&&paymentPeriods>=12&&<div><span>Discount</span><strong>−{money(pricePerPeriodCents*paymentPeriods-oneTimePriceCents(paymentPeriods))}</strong></div>}<div className={styles.paymentTotal}><span>{paymentChoice==='corepay-recurring'?legacyRecurringPayment?'Total due each month':'Total due every 30 days':'Total'}</span><strong>{money(paymentChoice==='corepay-recurring'?pricePerPeriodCents:oneTimePriceCents(paymentPeriods))}</strong></div></div>
				{paymentChoice==='corepay-recurring'&&<p className={styles.paymentHint}>{legacyRecurringPayment?'This checkout was created under the earlier monthly terms.':'CorePay charges every 30 days.'} The default 12-period duration applies only to one-time payments.</p>}
				{paymentError&&<p className={styles.paymentError} role="alert">{paymentError}</p>}
				<div className={styles.paymentActions}><button type="button" className={styles.secondary} disabled={busy} onClick={()=>setPaymentAlias(null)}>Cancel</button><button type="button" className={styles.primary} disabled={busy} onClick={()=>void(paymentChoice==='corepay-recurring'?checkout(paymentAlias.id):extend(paymentAlias.id,paymentChoice==='corepay-once'?'corepay':paymentChoice))}><CreditCard size={17} aria-hidden="true"/>{busy?'Opening checkout…':'Continue to checkout'}</button></div>
			</section></div>}
		{formMode&&<div className={styles.modalBackdrop} role="presentation" onMouseDown={(event)=>{if(event.currentTarget===event.target)setFormMode(null);}}><section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="redirection-form-title"><h2 id="redirection-form-title">Edit alias</h2><p>Changes apply immediately and do not affect your paid expiry.</p>{formError&&<p className={styles.paymentError} role="alert">{formError}</p>}<RedirectionForm key={formMode} editing busy={busy} whitelists={whitelists} initial={editing?{sourceAddress:editing.sourceAddress,destinationAddress:editing.destinationAddress,preservePlus:editing.preservePlus,whitelistMode:editing.whitelistMode ?? 'default',whitelistId:editing.whitelistId,requireSignature:editing.requireSignature ?? false}:EMPTY_FORM} onCancel={()=>setFormMode(null)} onSave={save}/></section></div>}
		{subaddressAlias&&<SubaddressDialog alias={subaddressAlias} onClose={()=>{setSubaddressAlias(null);void load();}}/>}
		{verification&&<DestinationVerificationDialog email={verification.email} status={verification.status} busy={busy} error={verificationError} onCancel={()=>{setVerification(null);setVerificationError(undefined);}} onCheck={()=>void continueVerification('check')} onRequest={()=>void continueVerification('request')} onResend={()=>void continueVerification('resend')}/>}
		{confirmingAlias&&<ConfirmDialog title="Remove alias?" description={<>Remove <strong>{confirmingAlias.sourceAddress}</strong>? This cannot be undone, and remaining paid time will be lost. {confirmingAlias.paymentProvider==='corepay'?'Cancel the recurring payment with your provider first; removing this alias cannot cancel it.':''}</>} confirmLabel="Remove alias" destructive busy={busy} onCancel={()=>setConfirmingAlias(null)} onConfirm={()=>void remove(confirmingAlias)}/>}
	</div></main>;
}

export default function Aliases():React.JSX.Element{return <Layout title="Email aliases" description="Manage Onion Email aliases and 30-day subscriptions."><Head><meta name="robots" content="noindex, nofollow" /></Head><BrowserOnly fallback={<div className={styles.center}>Loading your account…</div>}>{()=><Portal/>}</BrowserOnly></Layout>;}
