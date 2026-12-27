---
sidebar_position: 2
title: Send Encrypted Email
sidebar_label: Send Email
description: Learn how to send OpenPGP-encrypted email to an Onion Email address using the browser extension, Thunderbird, MailMate, or manual encryption.
hide_title: true
---

<div className="howto-hero">
	<span className="howto-eyebrow">Send privately</span>
	<h1>Encrypt an email to Onion Email</h1>
	<p>Choose how you want to encrypt. Each option opens its own setup guide.</p>
</div>

<div className="howto-choices" aria-label="Choose an encryption method">
	<a className="howto-choice" href="/docs/guide/manual-encryption">
		<span className="howto-generic-icon" aria-hidden="true">✉</span>
		<span className="howto-choice-body"><small>Copy &amp; paste</small><strong>Manual encryption</strong><span>Encrypt text first, then paste it into an email body.</span></span>
		<span className="howto-choice-arrow" aria-hidden="true">↗</span>
	</a>
	<a className="howto-choice" href="/docs/guide/browser-extension">
		<img src="/img/logo.svg" alt="Onion Email logo" width="72" height="72" />
		<span className="howto-choice-body"><small>Webmail</small><strong>Onion Email extension</strong><span>Encrypt a draft in your browser with local OpenPGP keys.</span></span>
		<span className="howto-choice-arrow" aria-hidden="true">↗</span>
	</a>
	<a className="howto-choice" href="/docs/guide/thunderbird">
		<img src="/img/thunderbird-logo.png" alt="Thunderbird logo" width="72" height="72" />
		<span className="howto-choice-body"><small>Desktop app</small><strong>Thunderbird</strong><span>Configure OpenPGP and send from your mail client.</span></span>
		<span className="howto-choice-arrow" aria-hidden="true">↗</span>
	</a>
	<a className="howto-choice" href="/docs/guide/mailmate-encryption">
		<img src="/img/mailmate-logo.png" alt="MailMate logo" width="72" height="72" />
		<span className="howto-choice-body"><small>Mac app</small><strong>MailMate</strong><span>Use GnuPG to encrypt mail from MailMate.</span></span>
		<span className="howto-choice-arrow" aria-hidden="true">↗</span>
	</a>
</div>

<div className="howto-policy">
	<div><strong>Encryption is required</strong><span>Use the recipient's OpenPGP public key. Plain text is normally rejected.</span></div>
	<div><strong>Signing is optional by default</strong><span>Each alias owner can require a signature in their redirection settings. Whitelisted senders may bypass these checks.</span></div>
</div>

For hybrid v6 encryption in a desktop text editor, follow [Install and use GpgFrontend](/docs/guide/gpgfrontend).

## Before you begin

1. Get the recipient's **OpenPGP public key** from a [key server](/docs/guide/key-servers) or directly from them. Check the fingerprint with the recipient if you can.
2. Find out whether their alias requires a signature. You need **your own OpenPGP key pair** to sign; encryption alone only needs the recipient's public key.

The gateway detects supported signature structure but does not verify the sender's key. The recipient should verify signed messages in their mail app. Email addresses and subject lines remain visible, so keep private details in the encrypted body.

If an alias requires a signature, signing in your app may still be insufficient: with encryption enforcement on, the gateway looks for a visible `.asc` signature part or attachment. A signature hidden inside the encrypted content is not detectable by this check. If you receive `E:406.1.3`, ask the alias owner about a format their gateway accepts.

Prefer Mailvelope in webmail? See the separate [Mailvelope guide](/docs/guide/mailvelope).

For post-quantum OpenPGP keys, GnuPG commands, and compatibility limits, see [Post-Quantum Email Encryption](/docs/post-quantum).

## Core ID email headers

The gateway checks the format and checksum of `X-Coreid`, then forwards valid Core ID headers unchanged. It does not verify `X-Coreid-Proof`; the recipient client must do that. An invalid Core ID address is rejected. Core IDs in sender addresses, names, and plus tags are not interpreted as identity claims. See [Core ID Email Verification](/docs/guide/coreid-email-verification) for the headers and client-side process.

The recipient may use a plus-address variation such as `first.last+something@onion.email`. It routes through `first.last@onion.email`; no separate registration is needed. See [Plus addressing](/docs/guide/create-an-alias#plus-addressing).
