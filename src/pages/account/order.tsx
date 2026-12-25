import React, {useEffect, useState} from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Head from '@docusaurus/Head';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import {ArrowLeft, CreditCard, ExternalLink, X} from 'lucide-react';
import {authClient, getAuthUser} from '../../lib/auth-client';
import {oneTimePriceCents, PRICE_PER_PERIOD_CENTS} from '../../lib/payment-pricing';
import {parsePendingReferrals, REFERRAL_STORAGE_KEY} from '../../lib/referrals';
import DestinationVerificationDialog from '../../components/DestinationVerificationDialog';
import {api, ApiError, checkDestination, EMPTY_FORM, RedirectionForm, type FormState} from './aliases';
import styles from '../account.module.css';

type Purchase = {id:string;sourceAddress:string;destinationAddress:string;provider:string;periods:number;status:'pending'|'address_taken';checkoutUrl:string;createdAt:number;paidAt:number|null};
type Method = 'coreport'|'corepay_once'|'corepay_recurring';

function OrderContent(): React.JSX.Element {
	const {data, isPending} = authClient.useSession();
	const user = getAuthUser(data);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const [orderForm, setOrderForm] = useState<FormState|null>(null);
	const [paymentOpen, setPaymentOpen] = useState(false);
	const [verification, setVerification] = useState<{email:string;status:'missing'|'pending'|'sent'}|null>(null);
	const [verificationError, setVerificationError] = useState<string>();
	const [method, setMethod] = useState<Method>('coreport');
	const [periods, setPeriods] = useState(12);
	const [methods, setMethods] = useState({coreport:false,corepay:false});
	const [whitelists, setWhitelists] = useState<{id:string;name:string}[]>([]);
	const [purchases, setPurchases] = useState<Purchase[]>([]);
	const [loadingPurchases, setLoadingPurchases] = useState(true);
	const [replacement, setReplacement] = useState<Record<string,string>>({});
	useEffect(()=>{
		if(!user||user.isAnonymous)return;
		void api<{lists:{id:string;name:string}[]}>('/api/whitelists').then(result=>setWhitelists(result.lists)).catch(()=>setError('Whitelists could not be loaded.'));
		void api<{purchases:Purchase[]}>('/api/alias-purchases').then(result=>setPurchases(result.purchases)).catch(()=>setError('Could not load your payment orders.')).finally(()=>setLoadingPurchases(false));
		void api<{methods:typeof methods}>('/api/payment-methods').then(result=>{setMethods(result.methods);setMethod(result.methods.coreport?'coreport':'corepay_once');}).catch(()=>setError('Payment methods could not be loaded.'));
	},[user?.id]);
	if (isPending) return <div className={styles.center}>Loading your account…</div>;
	if (!user || user.isAnonymous) return <div className={styles.center}><h1>Sign in required</h1><Link className={styles.primaryLink} to="/login">Sign in</Link></div>;
	async function prepare(form:FormState):Promise<void>{setBusy(true);setError(undefined);setOrderForm(form);try{const result=await checkDestination(form.destinationAddress,'request');if(result.status==='verified'||result.status==='disabled')setPaymentOpen(true);else{setVerification({email:result.email,status:result.status});setVerificationError(undefined);}}catch(cause){setError(cause instanceof Error?cause.message:'Could not check the forwarding address.');}finally{setBusy(false);}}
	async function continueVerification(action:'check'|'request'|'resend'):Promise<void>{if(!verification)return;setBusy(true);setVerificationError(undefined);try{const result=await checkDestination(verification.email,action);if(result.status==='verified'||result.status==='disabled'){setVerification(null);setPaymentOpen(true);}else{setVerification({email:result.email,status:result.status});if(action==='check')setVerificationError('This address is still awaiting verification. Open the link in your inbox, then try again.');}}catch(cause){setVerificationError(cause instanceof Error?cause.message:'Could not check verification.');}finally{setBusy(false);}}
	async function checkout():Promise<void>{
		if(!orderForm)return;
		setBusy(true);setError(undefined);
		try{
			let referrals:string[]|undefined;
			if(method==='coreport'){try{const stored=sessionStorage.getItem(REFERRAL_STORAGE_KEY);const parsed=stored?parsePendingReferrals(JSON.parse(stored)):null;referrals=parsed?.referrals;}catch{/* Storage is optional. */}}
			const result=await api<{checkoutUrl:string}>('/api/alias-purchases',{method:'POST',body:JSON.stringify({form:orderForm,provider:method,periods,...(referrals?{referrals}:{})})});
			window.location.assign(result.checkoutUrl);
		}catch(cause){if(cause instanceof ApiError&&cause.code==='DESTINATION_VERIFICATION_REQUIRED'){setPaymentOpen(false);setVerification({email:cause.email??orderForm.destinationAddress,status:cause.verificationStatus??'pending'});setVerificationError(undefined);}else setError(cause instanceof Error?cause.message:'Could not open checkout.');setBusy(false);}
	}
	async function claim(purchase:Purchase):Promise<void>{
		setBusy(true);setError(undefined);
		try{
			await api(`/api/alias-purchases/${purchase.id}/claim`,{method:'POST',body:JSON.stringify({sourceAddress:replacement[purchase.id]})});
			window.location.assign('/account/aliases');
		}catch(cause){setError(cause instanceof Error?cause.message:'Could not activate this address.');setBusy(false);}
	}
	const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
	const subtotal=PRICE_PER_PERIOD_CENTS*(method==='corepay_recurring'?1:periods);
	const total=method==='corepay_recurring'?PRICE_PER_PERIOD_CENTS:oneTimePriceCents(periods);
	return <main className={styles.page}><div className="container"><div className={styles.orderContent}>
		<header className={styles.header}><div><p className={styles.kicker}>Your account</p><h1>Order new alias</h1><Link className={styles.iconLink} to="/account"><ArrowLeft size={17} aria-hidden="true"/>Dashboard</Link></div></header>
		{error&&<p className={styles.error} role="alert">{error}</p>}
		{loadingPurchases?<p>Loading payment orders…</p>:purchases.map(purchase=><section className={styles.pendingOrder} key={purchase.id}>
			<strong>{purchase.status==='address_taken'?'Choose another address for your paid order':'Payment in progress'}</strong>
			<span>{purchase.sourceAddress} → {purchase.destinationAddress}</span>
			{purchase.status==='pending'?<><p>This address is not held. The first verified payment to complete gets it. If you have already paid, wait for confirmation before trying checkout again.</p><div className={styles.paymentActions}><a className={styles.primaryLink} href={purchase.checkoutUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true"/>Continue checkout</a></div></>:<><p>Another payment secured this address first. Your payment is recorded. Choose a different address to activate it without paying again, or <a href="mailto:contact@onion.email">contact us</a>.</p><form className={styles.claimForm} onSubmit={event=>{event.preventDefault();void claim(purchase);}}><label>New Onion Email address<input type="email" required placeholder="another-name@onion.email" value={replacement[purchase.id]??''} onChange={event=>setReplacement(current=>({...current,[purchase.id]:event.target.value}))}/></label><button className={styles.primary} type="submit" disabled={busy}>Activate address</button></form></>}
		</section>)}
		<section className={styles.orderCard}><h2>Choose your address</h2><p>Choose an address, forwarding destination, and sender rules. The address stays available to others until your payment is verified.</p><RedirectionForm initial={EMPTY_FORM} editing={false} busy={busy||!(methods.coreport||methods.corepay)} whitelists={whitelists} onCancel={()=>window.location.assign('/account')} onSave={prepare}/></section>
		{paymentOpen&&orderForm&&<div className={styles.modalBackdrop} role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget&&!busy)setPaymentOpen(false);}} onKeyDown={event=>{if(event.key==='Escape'&&!busy)setPaymentOpen(false);}}><section className={`${styles.modal} ${styles.paymentModal}`} role="dialog" aria-modal="true" aria-labelledby="order-payment-title"><div className={styles.paymentHeader}><div><p className={styles.kicker}>Alias payment</p><h2 id="order-payment-title">Pay for your alias</h2><p>{orderForm.sourceAddress}</p></div><button type="button" className={styles.paymentClose} aria-label="Close payment dialog" autoFocus disabled={busy} onClick={()=>setPaymentOpen(false)}><X size={20} aria-hidden="true"/></button></div>
			<fieldset className={styles.paymentChoices}><legend>Payment method</legend>{methods.coreport&&<label className={method==='coreport'?styles.paymentChoiceSelected:styles.paymentChoice}><input type="radio" name="order-method" checked={method==='coreport'} onChange={()=>setMethod('coreport')}/><span><strong>CorePort</strong><small>Card, Crypto, PayTo Payments</small></span></label>}{methods.corepay&&<label className={method==='corepay_once'?styles.paymentChoiceSelected:styles.paymentChoice}><input type="radio" name="order-method" checked={method==='corepay_once'} onChange={()=>setMethod('corepay_once')}/><span><strong>CorePay</strong><small>Ping Exchange payment · one-time</small></span></label>}{methods.corepay&&<label className={method==='corepay_recurring'?styles.paymentChoiceSelected:styles.paymentChoice}><input type="radio" name="order-method" checked={method==='corepay_recurring'} onChange={()=>setMethod('corepay_recurring')}/><span><strong>CorePay subscription</strong><small>Ping Exchange payment · renews every 30 days</small></span></label>}</fieldset>
			{method!=='corepay_recurring'&&<label className={styles.paymentDuration}>Duration<select value={periods} onChange={event=>setPeriods(Number(event.target.value))}>{[1,2,3,6,12,24].map(count=><option key={count} value={count}>{count} × 30 days</option>)}</select></label>}
			<div className={styles.paymentSummary}><div><span>Price per 30 days</span><strong>{money(PRICE_PER_PERIOD_CENTS)}</strong></div>{method!=='corepay_recurring'&&<div><span>Duration</span><strong>{periods} × 30 days</strong></div>}<div><span>Subtotal</span><strong>{money(subtotal)}</strong></div>{subtotal>total&&<div><span>Discount</span><strong>−{money(subtotal-total)}</strong></div>}<div className={styles.paymentTotal}><span>{method==='corepay_recurring'?'Total due every 30 days':'Total'}</span><strong>{money(total)}</strong></div></div>
			<p className={styles.paymentHint}>The address is assigned when payment is verified. If another payment gets it first, you can choose a different address without paying again.</p>
			{error&&<p className={styles.paymentError} role="alert">{error}</p>}<div className={styles.paymentActions}><button type="button" className={styles.secondary} disabled={busy} onClick={()=>setPaymentOpen(false)}>Cancel</button><button type="button" className={styles.primary} disabled={busy} onClick={()=>void checkout()}><CreditCard size={17} aria-hidden="true"/>{busy?'Opening checkout…':'Continue to checkout'}</button></div>
		</section></div>}
		{verification&&<DestinationVerificationDialog email={verification.email} status={verification.status} busy={busy} error={verificationError} onCancel={()=>{setVerification(null);setVerificationError(undefined);}} onCheck={()=>void continueVerification('check')} onRequest={()=>void continueVerification('request')} onResend={()=>void continueVerification('resend')}/>}
	</div></div></main>;
}

export default function Order(): React.JSX.Element {
	return <Layout title="Order new alias" description="Create an Onion Email address with forwarding and sender rules."><Head><meta name="robots" content="noindex, nofollow"/></Head><BrowserOnly fallback={<div className={styles.center}>Loading your account…</div>}>{()=><OrderContent/>}</BrowserOnly></Layout>;
}
