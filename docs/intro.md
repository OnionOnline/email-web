---
sidebar_position: 1
title: Onion Email
description: Learn how Onion Email aliases forward accepted mail to your private inbox while enforcing OpenPGP encryption and sender rules at the gateway.
hide_title: true
---

<div className="intro-hero">
	<div className="intro-hero-copy">
		<span className="intro-eyebrow">An email gateway for your existing inbox</span>
		<h1>One public address.<br />Your private inbox stays private.</h1>
		<p>Onion Email gives you an <strong>@onion.email</strong> alias to share publicly. It checks incoming messages against your alias settings and forwards accepted mail to the address you already use.</p>
		<div className="intro-actions">
			<a className="intro-action-primary" href="/account/order">Create an alias <span aria-hidden="true">↗</span></a>
			<a className="intro-action-secondary" href="/docs/send">How to send encrypted mail <span aria-hidden="true">↗</span></a>
		</div>
	</div>
	<div className="intro-route" aria-label="Message route from sender through Onion Email to your private inbox">
		<div className="intro-route-label">Message route</div>
		<div className="intro-route-node"><span className="intro-route-icon" aria-hidden="true">✉</span><div><small>Sender</small><strong>Writes to your public alias</strong><code>alex@onion.email</code></div></div>
		<div className="intro-route-line" aria-hidden="true" />
		<div className="intro-route-node intro-route-gateway"><img src="/img/logo.svg" alt="" width="52" height="52" /><div><small>Onion Email</small><strong>Checks your mail policy</strong><span>Encryption · signature setting · whitelist</span></div></div>
		<div className="intro-route-line" aria-hidden="true" />
		<div className="intro-route-node"><span className="intro-route-icon intro-route-inbox" aria-hidden="true">✓</span><div><small>Destination</small><strong>Accepted mail is forwarded</strong><span>Your existing private inbox</span></div></div>
	</div>
</div>

<div className="intro-facts">
	<div><strong>Public alias</strong><span>Share your Onion Email address instead of your destination address.</span></div>
	<div><strong>Policy at the gateway</strong><span>Messages are checked before forwarding.</span></div>
	<div><strong>Your own mailbox</strong><span>Keep using the email provider and inbox you already have.</span></div>
</div>

## How it works

<div className="intro-steps">
	<div><span>01</span><h3>Create an alias</h3><p>Sign in, choose an available <code>@onion.email</code> alias, and enter the mailbox that should receive accepted mail. A paid alias becomes active after Stripe confirms its $10 monthly subscription; sponsored aliases are already active.</p></div>
	<div><span>02</span><h3>Share your public key</h3><p>Create an OpenPGP key pair with a tool you trust. Give senders your <strong>public key</strong> so they can encrypt mail to you. Keep your private key to yourself.</p></div>
	<div><span>03</span><h3>Receive accepted mail</h3><p>Senders address your alias. Onion Email checks the message, then forwards accepted mail to a verified destination. Messages that fail the configured checks are rejected during delivery.</p></div>
</div>

<div className="intro-inline-links"><a href="/docs/send">See sending instructions →</a><a href="/pricing">See alias pricing →</a></div>

## What happens to a message?

<div className="intro-policy-grid">
	<div className="intro-policy-card"><span className="intro-policy-state intro-state-accept">Accepted</span><h3>Encrypted mail</h3><p>When encryption enforcement is on, the gateway accepts recognized OpenPGP/GPG-encrypted messages that also pass any other enabled checks.</p></div>
	<div className="intro-policy-card"><span className="intro-policy-state intro-state-reject">Rejected</span><h3>Unencrypted mail</h3><p>Messages that do not meet the encryption requirement are declined. A sender can use a mail app or copy encrypted text into the message body.</p></div>
	<div className="intro-policy-card"><span className="intro-policy-state intro-state-exception">Exception</span><h3>Whitelisted senders</h3><p>Your alias can allow selected service senders through without the usual encryption or signature checks. These messages are <strong>not encrypted by the exception</strong>.</p></div>
</div>

The [whitelist guide](/docs/guide/whitelisted-senders) explains Default, Off, and Custom modes. Each alias also has an optional **require signature** setting, off by default. The gateway detects signature structure when enabled; it does not cryptographically verify a sender's key. Read the [error codes](/docs/guide/error-codes) if a message is rejected.

## Small details that help

<div className="intro-detail-grid">
	<div><strong>Core ID is optional</strong><p>The gateway checks a supplied Core ID address and checksum. Recipients must verify its identity proof themselves.</p></div>
	<div><strong>Plus addressing works</strong><p>Use addresses such as <code>name+shopping@onion.email</code>. They use the base alias's destination and settings.</p></div>
</div>

<div className="intro-endcap"><img src="/img/logo.svg" alt="" width="56" height="56" /><div><strong>Ready to use Onion Email?</strong><p>Create an alias for your existing inbox, then share your public key with people who will write to you.</p></div><a href="/account">Open your account <span aria-hidden="true">↗</span></a></div>
