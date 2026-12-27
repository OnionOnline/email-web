---
title: Browser extension for webmail
sidebar_position: 4
---

# Use Onion Email in webmail

The [Onion Email browser extension](https://github.com/OnionOnline/extension) encrypts message bodies in supported webmail pages and offers to decrypt OpenPGP messages found on HTTPS pages. It uses a **local OpenPGP application** through a browser native messaging host. The extension does not keep a browser-based private keyring.

Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/onion-email/pbjpjkbpnblpmknhjdejbphnkmfngnfg) or [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/onion-email/). The [installation page](/extension) explains the first steps. The [supported webmail table](/docs/guide/webmail-providers) lists matched providers and their available actions.

## Connect a local application

1. Install the desktop extension and an OpenPGP application such as [GpgFrontend](/docs/guide/gpgfrontend). If you already have keys, start with the application that holds them.
2. Follow the [native connector guide](/docs/guide/openpgp-connector) to install and verify the bridge. The multi-application controls require both the updated extension and connector.
3. Open **Settings → OpenPGP applications**. Leave **Automatic** selected or choose your preferred application. Save changes and check the full fingerprint under **Your identity**.

Older builds use GnuPG in RFC 4880 compatibility mode. If the application chooser is missing, update the extension and the connector before selecting [Modern PQ](/docs/post-quantum).

## Encrypt an email in webmail

1. Open a [supported webmail page](/docs/guide/webmail-providers) and compose a message. Enter the recipient address and write the body.
2. Choose **Encrypt & Send** on a recognized Send button or its dropdown. The extension finds a matching public key, encrypts the body, then activates the webmail provider's Send button. If a key is missing, it asks for a key URL, website, or file. A draft mixing `@onion.email` and other addresses first asks whether to encrypt for all, remove recipients without keys, or cancel.
3. Check the provider's Sent folder. Its page may reject an automated Send click. If the Send control is inaccessible, use **Encrypt Email** in the extension popup, then paste the ciphertext into the draft and send it yourself. Put sensitive information in the encrypted body; the subject, addresses, attachments, and provider metadata are not encrypted by this feature.

The [key server order and v6 labels](/docs/guide/key-servers#extension-search-order) apply when remote lookup reaches your server list.

Settings controls public-key detection order. The default is **Local lookup → `key=` attribute → Key in attachment → Key servers → Key URL in message body**. Local lookup includes enabled local key databases. Key servers include Web Key Directory (WKD), direct key files on the recipient’s domain, and configured HTTPS or HKPS servers. Accessible mail attachments and visible message-body URLs are checked for a matching public key. You can reorder, remove, and restore sources. Confirm a new key’s **full fingerprint** with its owner through another channel before assigning it. Settings also lets you reorder servers and assign a specific key or local identity to a recipient. A changed published fingerprint creates a key rotation alert; encryption pauses until you review it.

When the extension recognizes an unencrypted draft to `@onion.email`, it offers **Encrypt**, **Send anyway**, or Cancel before a detected Send action. **Send anyway** may still be declined by the Onion Email gateway. The warning depends on the webmail page controls and can be bypassed by an unrecognized shortcut or UI change; check the ciphertext yourself before sending.

The Send menu also offers **Sign message** and **Sign & Encrypt** where the composer exposes the required controls. Signing uses a matching private key from an enabled local application. Review the result against the recipient’s [sending requirements](/docs/send#before-you-begin).

## Decrypt a message on a page

On an HTTPS page, the extension looks for an ASCII-armored `PGP MESSAGE` block and offers controls to show or hide decrypted text on the page. You can also paste armored text into **Decrypt Email** in the popup. Depending on the application, unlock the key in its key store, a system prompt or the extension’s protected prompt. The passphrase is not saved by the extension.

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

- **Connector unavailable** — Check the [installation report](/docs/guide/openpgp-connector#troubleshooting), restart the browser and choose **Refresh applications**.
- **No local secret key** — Enable the application holding your key and check that the browser runs under the same computer account.
- **Draft not detected:** Open the popup’s **Encrypt** action and paste the result into the body. Webmail layouts change, and some editors or frames cannot be read.
- **Recipient key not found:** Check the email address, try another configured key server, or ask the recipient for their public key. Verify its fingerprint before assigning it.
- **Cannot decrypt:** Confirm that the message was encrypted to one of your local secret keys and enter the correct passphrase if asked.

The extension handles armored message bodies. It does not encrypt attachments, support PGP/MIME, or use provider APIs. Public-key lookups can reveal the searched recipient address to the WKD host, direct-key site, or key server contacted. See the [provider table](/docs/guide/webmail-providers) for host-specific coverage and limits.
