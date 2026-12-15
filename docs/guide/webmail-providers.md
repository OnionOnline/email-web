---
title: Supported webmail providers
sidebar_position: 5
---

# Supported webmail providers

The [Onion Email browser extension](/docs/guide/browser-extension) uses page controls to find recipients, a message body, and a Send button on the hosts below. Provider updates, embedded editors, or inaccessible frames can prevent detection. Use the extension popup when a page control is not found.

<a className="button button--primary" href="https://github.com/OnionOnline/email-web/issues/new?template=webmail-integration.yml" target="_blank" rel="noopener noreferrer">Request a webmail integration</a>

| Provider | Webmail hosts matched | Encrypt & Send button | Encrypt detected draft | In-page PGP decrypt button | `@onion.email` send warning | Direct compose URL `key=` | Notes |
| --- | --- | :---: | :---: | :---: | :---: | :---: | --- |
| Gmail | `mail.google.com` | ✓ | ✓ | ✓ | ✓ | ✓ | Supports `https://mail.google.com/mail/?view=cm&…&key=…`. |
| Google Workspace Gmail | `mail.google.com` | ✓ | ✓ | ✓ | ✓ | ✓ | Uses the Gmail interface. |
| Outlook / Hotmail / Live | `outlook.live.com` | ✓ | ✓ | ✓ | ✓ | ✗ | Uses the native Send menu. |
| Outlook work or school | `outlook.office.com`, `outlook.office365.com`, `outlook.cloud.microsoft` | ◇ | ✓ | ✓ | ✓ | ◇ | [Microsoft documents](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/registeredprotocolhandlers) `outlook.office.com/mail/deeplink/compose?to=…`; the extension accepts `key=` on that endpoint. Other listed hosts are unverified. |
| Proton Mail | `mail.proton.me`, `mail.protonmail.com` | ✓ | ✓ | ✓ | ✓ | ✗ | Local GnuPG is separate from Proton encryption. |
| Yahoo Mail | `mail.yahoo.com` | ✓ | ✓ | ✓ | ✓ | ✗ | Uses the schedule menu for actions. |
| Yandex Mail | `mail.yandex.com`, `mail.yandex.ru` | ✓ | ✓ | ✓ | ✓ | ✗ | The extension adds a Send dropdown. |
| GMX Mail | `mail.gmx.com`, `mail.gmx.net`, `mail.gmx.de` | ◇ | ✓ | ✓ | ✓ | ✗ | Uses generic page controls. |
| iCloud Mail | `www.icloud.com/mail`, `icloud.com/mail` | ✓ | ✓ | ✓ | ✓ | ✗ | Compose, Reply, Forward, warning, encryption, and Show/Hide checked. Encrypt & Send reached native confirmation; delivery was not tested. |
| Yahoo! Japan | `mail.yahoo.co.jp` | ◇ | ◇ | ✓ | ◇ | ✗ | Separate webmail UI. |
| AOL Mail | `mail.aol.com` | ✓ | ✓ | ✓ | ✓ | ✗ | Adds a Send dropdown. |
| Tuta | `app.tuta.com` | ✓ | ✓ | ✓ | ✓ | ✗ | Adds a Send dropdown; local OpenPGP is separate from Tuta encryption. |
| Fastmail | `app.fastmail.com` | ✓ | ✓ | ✓ | ✓ | ✗ | Send dropdown includes encryption and scheduling. |
| Zoho Mail | `mail.zoho.com`, `mail.zoho.eu` | ✓ | ✓ | ✓ | ✓ | ✗ | Shared integration; EU UI tested. |
| WEB.DE | `web.de`, `www.web.de` | ◇ | ◇ | ✓ | ◇ | ✗ | Public portal shares the host; warning still requires a detected draft. |
| Mail.com | `mail.com`, `www.mail.com` | ◇ | ◇ | ✓ | ◇ | ✗ | Public portal shares the host. |
| mailbox.org | `app.mailbox.org` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| Posteo | `posteo.de/webmail`, `www.posteo.de/webmail` | ◇ | ◇ | ✓ | ◇ | ✗ | Scoped to webmail path. |
| Infomaniak Mail | `mail.infomaniak.com`, `ksuite.infomaniak.com/mail` | ◇ | ◇ | ✓ | ◇ | ✗ | kSuite path scoped to Mail. |
| StartMail | `mail.startmail.com` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| VK Mail (Mail.ru) | `vk.mail.ru` | ✓ | ✓ | ✓ | ✓ | ✗ | Adds a Send dropdown. |
| Rambler Mail | `mail.rambler.ru` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| Timeweb Mail | `mail.timeweb.com` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| Beget Mail | `web.beget.email` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| Naver Mail | `mail.naver.com` | ◇ | ◇ | ✓ | ◇ | ✗ | Korean Send label recognized. |
| Daum Mail | `mail.daum.net` | ◇ | ◇ | ✓ | ◇ | ✗ | Korean Send label recognized. |
| T-Online | `email.t-online.de` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| Orange Mail (France) | `messagerie.orange.fr` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| SFR Mail | `webmail.sfr.fr` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| freenet Mail | `mail.freenet.de` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| Libero Mail | `mail.libero.it`, `mail1.libero.it` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| WP Poczta | `poczta.wp.pl` | ◇ | ◇ | ✓ | ◇ | ✗ | Polish Send label recognized. |
| QQ Mail | `mail.qq.com` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| Tencent Exmail | `exmail.qq.com` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| NetEase Mail (163 / 126 / Yeah.net) | `mail.163.com`, `email.163.com`, `hw.mail.163.com`, `mail.126.com`, `mail.yeah.net`, `mail.netease.com` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| NetEase 188 Mail | `vip.188.com` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| NetEase Enterprise Mail | `qiye.163.com` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| Sina Mail | `mail.sina.cn`, `mail.sina.com.cn` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| Sohu Mail | `mail.sohu.com` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| Alibaba Mail (Aliyun) | `mail.aliyun.com` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| 139 Mail (China Mobile) | `mail.10086.cn` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| 189 Mail (China Telecom) | `mail.189.cn` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| 21CN Mail | `mail.21cn.com` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| TOM Mail | `mail.tom.com` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| 263 Mail | `mail.263.net` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| 2980 Mail | `mail.2980.com` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| 2925 Mail | `mail.2925.com` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| UKR.NET | `mail.ukr.net` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| I.UA | `mbox.i.ua` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| META Mail | `mail.meta.ua` | ◇ | ◇ | ✓ | ◇ | ✗ | |
| Rediffmail | `mail.rediff.com`, `f[digits]mail.rediff.com` | ◇ | ◇ | ✓ | ◇ | ✗ | Inbox hosts may be numbered; enterprise users may have custom domains. |

## Webmail applications

Roundcube may run on a custom domain and is detected by its mail interface. Freshdesk is matched on supported Freshworks tenant domains and ticket pages.

| Application | Matched pages | Encrypt & Send button | Encrypt detected draft | In-page PGP decrypt button | `@onion.email` send warning | Direct compose URL `key=` | Notes |
| --- | --- | :---: | :---: | :---: | :---: | :---: | --- |
| Roundcube | HTTPS mail pages with Roundcube's core app script and `task-mail` marker | ✓ | ✓ | ✓ | ✓ | ✓ | `?_task=mail&_action=compose&_to=…&key=…` carries a recipient key. |
| Freshdesk | HTTPS ticket pages on tenant subdomains of `myfreshworks.com`, `freshworks.com`, `freshdesk.com`, `freshchat.com`, `freshcaller.com`, and `freshservice.com` | ✓ | ✓ | ✓ | ✓ | ✗ | New email, inline Reply, Forward, and the Freshdesk send status menu were checked in Chrome. The Show control was verified; completing decryption requires the local private-key passphrase. |

**Legend:** ✓ = supported on the listed HTTPS mail pages; ◇ = shared page detection that may vary with the provider's UI; ✗ = no provider-specific support. For the named Send-button integrations, the decrypt button and warning were checked with temporary page fixtures; no mail was sent. **Encrypt & Send button** means the extension can change the provider's main Send action when an `@onion.email` recipient is detected. With the recipient-only setting off, Send stays primary and **Encrypt & Send** is added to its dropdown. When a provider has no Send options menu, the extension adds a dropdown beside Send when encryption actions are enabled for the current recipients. If the Send button is inaccessible, use the popup toolkit. The in-page decrypt control scans visible ASCII armored `PGP MESSAGE` text on HTTPS pages; PGP/MIME attachments and inaccessible frames are outside that scan.

For Outlook work or school, Microsoft's documented `outlook.office.com/mail/deeplink/compose?to=…` endpoint can carry `key=`. The extension checks the visible recipient before loading the key and preserves it through redirects or single-page navigation. The ◇ marks the unverified live Outlook interaction; other Outlook hosts are not enabled for this handoff. Gmail and Roundcube have the tested formats shown above. A clicked `mailto:` link with `key=` remains available independently of provider-specific direct URLs.

## Features shared across providers

- **Encrypt detected draft:** The extension reads recipients and the body from the visible composer, chooses the primary recipient's public key, and replaces the body with ASCII armored ciphertext. **Encrypt & Send** then activates the provider's Send button when encryption succeeds. **Encrypt draft** and the popup's **Encrypt Email** and **Encrypt Selection** actions try automatic key lookup directly when there is one recipient; with several, choose whose key to use. In the popup, **Sign also** is off by default. Check it to sign before encrypting. A detected From requires its matching private key; if From cannot be read, the signing window preselects the saved key and lets you choose the actual sender. It still requires a detected webmail composer. A missing recipient key opens **Encrypt with…**, which lists matching local public keys before other keys and accepts a URL or file. The sender identity is chosen automatically and is not shown in these dialogs. With multiple recipients, a dialog warns that others may not be able to read the message unless they share the selected private key and offers **Send encrypted to all**, **Remove other recipients**, or **Cancel**. Removal is verified before sending. Check the Sent folder because a provider may reject an automated Send click.
- **Sign message / Sign & Encrypt:** The Send dropdown adds both actions wherever the composer exposes an accessible native menu, including drafts without an `@onion.email` recipient. When From is detected, the extension requires a matching local private key. When it cannot be read, the signing window preselects the saved key and offers other local private keys so the user can choose the actual sender. It never selects a recipient key automatically. **Sign message** creates a cleartext OpenPGP signature. **Sign & Encrypt** signs inside the message, encrypts it for the selected recipient public key and your own copy, and leaves the draft for review. A protected From key opens an extension passphrase window. Neither action sends the draft.
- **`@onion.email` warning:** Using plain **Send** or Ctrl/⌘+Enter with an unencrypted draft addressed to `@onion.email` opens a warning. For only Onion Email recipients it offers **Encrypt** or **Send anyway**. For mixed recipients it offers encryption for all or sending unencrypted only to the other recipients after removing the `@onion.email` addresses. It relies on detecting recipients, body, and Send action in the page; it is not a server-side sending rule.
- **Clicked `mailto:` link with `key=`:** On any HTTPS page, the extension can load a public key from a `mailto:` link's HTTPS `key` URL before opening the browser's configured mail handler. If that handler opens a supported browser webmail composer, the key is available for encryption for 15 minutes. A desktop mail client is outside the extension's control.
- **Recipient key lookup:** Settings controls the source order. By default, the extension checks local GnuPG keys and saved assignments, a `key=` link, public keys in accessible mail attachments, WKD/direct domain files/configured key servers, then key URLs visible in the message body. It stops at the first key matching the recipient. Sources can be reordered, removed, or restored. Inaccessible attachments are skipped. Key rotation alerts apply across providers.
- **Popup toolkit fallback:** On a provider without an accessible Send button, use **Encrypt Email**, **Decrypt Email**, **Encrypt Selection**, or **Decrypt Selection** in the extension popup. For encryption, enter recipients and choose **Primary** (first address) or another address for key lookup. Below the message box, the toolkit preselects a key found through the enabled sources in Settings. Its searchable picker also lists local public keys, and you can supply a public key URL, website, or local file instead. The message uses one selected public key; other recipients cannot decrypt unless they hold that private key. You can copy the result into the composer.
- **Site key links:** On any HTTPS page, same-origin `<link rel="pgpkey">` and `<a type="application/pgp-keys">` links can open a key review page. This is not tied to a mail provider.

## Current limits

The integration uses the web page DOM, not provider APIs. It encrypts or signs an ordinary text message body; it does not handle PGP/MIME, attachments, subject lines, or provider metadata. Send shortcuts and provider controls that the extension does not recognize may bypass the warning. See the [extension guide](/docs/guide/browser-extension) for setup and the [source README](https://github.com/OnionOnline/extension#scope-and-limitations) for the current scope.

## Provider selection

Services without a verified browser webmail UI, discontinued products, and platforms without one shared webmail host were omitted. Examples include JioMail, India.com Mail, QIP Mail, Wo Mail, 35.com Mail, and Coremail. This is a host selection decision, not a claim that every omitted email service has closed.

Representative provider documentation: [Apple iCloud Mail](https://support.apple.com/guide/icloud/mail-on-icloudcom-overview-mm6b1a17e3/1.0/icloud/1.0), [NetEase webmail entry points](https://help.mail.126.com/faqDetail.do?code=d7a5dc8471cd0c0e8b4b8f4f8e49998b374173cfe9171305fa1ce630d7f67ac2d9633665365b62ac), [WEB.DE inbox](https://hilfe.web.de/startseite/ueberblick/startseite-einrichten.html), [mail.com inbox](https://www.mail.com/blog/posts/ways-to-access-your-inbox/315/), [Naver Mail](https://help.naver.com/service/30029/contents/25697?lang=ko&osType=PC), [Timeweb webmail](https://timeweb.com/ru/docs/pochta/web-interface-timeweb-mail/).

The [extension’s provider matrix](https://github.com/OnionOnline/extension/blob/main/docs/mail-providers.md) and [host matching code](https://github.com/OnionOnline/extension/blob/main/lib/mail-providers.ts) are the source for this table.
