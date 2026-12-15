---
title: Browser extension for webmail
sidebar_position: 4
---

# Use Onion Email in webmail

The [Onion Email browser extension](https://github.com/OnionOnline/extension) encrypts message bodies in supported webmail pages and offers to decrypt OpenPGP messages found on HTTPS pages. It uses **GnuPG installed on your computer** through a browser native messaging host. The extension does not keep a browser-based private keyring.

The extension currently needs to be built and loaded from its source repository. It is not a one-click store installation. The [supported webmail table](/docs/guide/webmail-providers) lists matched providers and indicates which integrations use shared, unverified page detection.

## Install and connect GnuPG

1. Install GnuPG, Python 3, and Node.js. Confirm that `gpg --version` and `gpg --list-secret-keys` work in Terminal or PowerShell. Create or import your own key pair if you want to decrypt messages and keep a copy of sent ciphertext.
2. Download or clone the [extension source](https://github.com/OnionOnline/extension). In that directory, run `npm install --no-package-lock`, then `npm run build` for Chrome, Chromium, or Edge. For Firefox, run `npm run build:firefox` instead.
3. In a Chromium browser, open its extensions page, enable Developer mode, choose **Load unpacked**, and select `.output/chrome-mv3`. In Firefox 140 or newer, open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select the manifest in `.output/firefox-mv2`. Firefox's temporary add-on must be loaded again after a browser restart.
4. Open the Onion Email extension’s **Settings**. If the GnuPG bridge is unavailable, choose your browser and copy the setup command shown there. Paste it into Terminal or PowerShell. The command downloads the bridge installer, places the host in a stable user directory, and removes the temporary download. Git is not required for this step.
5. Restart the browser and select **Refresh keys** in Settings. Choose your default local key if you have more than one. The popup shows the identity used when encrypting.

The [bridge setup guide](https://github.com/OnionOnline/extension/blob/main/docs/native-host.md) has browser-specific commands and troubleshooting. The setup command contains your Chromium extension ID; use the ID shown in the copy you actually loaded. If your private key is in another PGP client, import it into GnuPG first. The extension runs GnuPG in RFC 4880 compatibility mode when encrypting; it does not run Broadcom PGP Command Line or Sequoia PGP directly.

## Encrypt an email in webmail

1. Open a [supported webmail page](/docs/guide/webmail-providers) and compose a message. Enter the recipient address and write the body.
2. Choose **Encrypt & Send** on a recognized Send button or its dropdown. The extension finds a matching public key, encrypts the body, then activates the webmail provider's Send button. If a key is missing, it asks for a key URL, website, or file. A draft mixing `@onion.email` and other addresses first asks whether to encrypt for all, remove recipients without keys, or cancel.
3. Check the provider's Sent folder. Its page may reject an automated Send click. If the Send control is inaccessible, use **Encrypt Email** in the extension popup, then paste the ciphertext into the draft and send it yourself. Put sensitive information in the encrypted body; the subject, addresses, attachments, and provider metadata are not encrypted by this feature.

Settings controls public-key detection order. The default is **Local lookup → `key=` attribute → Key in attachment → Key servers → Key URL in message body**. Local lookup includes your GnuPG keyring and saved recipient assignments. Key servers include Web Key Directory (WKD), direct key files on the recipient’s domain, and configured HTTPS or HKPS servers. Accessible mail attachments and visible message-body URLs are checked for a matching public key. You can reorder, remove, and restore sources. Confirm a new key’s **full fingerprint** with its owner through another channel before assigning it. Settings also lets you reorder servers and assign a specific key or local identity to a recipient. A changed published fingerprint creates a key rotation alert; encryption pauses until you review it.

When the extension recognizes an unencrypted draft to `@onion.email`, it offers **Encrypt**, **Send anyway**, or Cancel before a detected Send action. **Send anyway** may still be declined by the Onion Email gateway. The warning depends on the webmail page controls and can be bypassed by an unrecognized shortcut or UI change; check the ciphertext yourself before sending.

:::warning Signed messages
The extension does not sign messages. If the recipient’s alias requires a visible signature, use a compatible mail client and verify its output against the [sending requirements](/docs/send#before-you-begin).
:::

## Decrypt a message on a page

On an HTTPS page, the extension looks for an ASCII-armored `PGP MESSAGE` block and offers a **Decrypt** button beside it. The result opens in an extension viewer, not inside the website. You can also paste armored text into **Decrypt** in the popup. When GnuPG needs a passphrase, the extension asks for it; a password manager may offer to fill the password field. The passphrase is not saved by the extension.

## Use a key provided by a website

If a site links a same-origin public key using `<link rel="pgpkey" type="application/pgp-keys">` or `<a type="application/pgp-keys">`, the extension offers **Inspect OpenPGP key**. Review its full fingerprint before assigning it to an address. It also checks WKD and direct files such as `/pgp.asc`, `/key.txt`, and `/.well-known/pgp-key.asc` on the recipient’s domain.

A clicked `mailto:` link can include an HTTPS `key=` URL. The extension loads that public key before opening your configured mail handler. Gmail and Roundcube compose links can also include `key=`. For example:

```text
mailto:contact@example.com?key=https%3A%2F%2Fexample.com%2Fpgp.asc
https://mail.google.com/mail/?view=cm&fs=1&to=contact%40example.com&key=https%3A%2F%2Fexample.com%2Fpgp.asc
https://webmail.example.com/?_task=mail&_action=compose&_to=contact%40example.com&_subject=Hello&_body=Hello%20World&key=https%3A%2F%2Fexample.com%2Fpgp.asc
```

The linked key is available to a matching browser webmail compose session for 15 minutes. A desktop mail client opened by `mailto:` is outside the extension’s control. A linked key that conflicts with a permanently assigned fingerprint stops encryption until you review the difference.

Roundcube may redirect the link to a new draft URL. The extension captures `key=` before that redirect, verifies the resulting Roundcube composer, then loads the key. Microsoft's documented Outlook on the web endpoint, `https://outlook.office.com/mail/deeplink/compose?to=contact%40example.com`, can also carry `key=`. The extension checks the visible recipient before loading the key and removes the parameter from the displayed URL. The Outlook interaction still needs live verification. See the [provider support table](./webmail-providers.md).

## What to check if it does not work

- **GnuPG bridge unavailable:** Run the setup command in Settings for the exact browser and extension ID, restart the browser, then choose **Refresh keys**. Confirm that `gpg` is available to the browser’s native host.
- **No local secret key:** Import or create a key pair in the GnuPG keyring used by the same computer account as the browser.
- **Draft not detected:** Open the popup’s **Encrypt** action and paste the result into the body. Webmail layouts change, and some editors or frames cannot be read.
- **Recipient key not found:** Check the email address, try another configured key server, or ask the recipient for their public key. Verify its fingerprint before assigning it.
- **Cannot decrypt:** Confirm that the message was encrypted to one of your local secret keys and enter the correct passphrase if asked.

The extension handles armored message bodies. It does not encrypt attachments, support PGP/MIME, sign messages, or use provider APIs. Public-key lookups can reveal the searched recipient address to the WKD host, direct-key site, or key server contacted. See the [provider table](/docs/guide/webmail-providers) for host-specific coverage and limits.
