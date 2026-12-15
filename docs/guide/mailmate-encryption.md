---
title: Send with MailMate
---

# Send encrypted email with MailMate

MailMate uses GnuPG for OpenPGP messages. Review the [sending requirements](/docs/send#before-you-begin) and MailMate’s [Security preferences guide](https://manual.mailmate-app.com/preferences#openpgp-and-smime) before you start.

1. Install [MailMate](https://freron.com/) and make the `gpg` command available. The MailMate manual recommends [GPG Suite](https://gpgtools.org/) with GPG Keychain; its Apple Mail plugin is not needed.
2. Import the recipient’s public key into GPG Keychain or your GnuPG keyring. If you need to sign, also create or import your own key pair.
3. Compose a message to the recipient’s `@onion.email` address. Enable **OpenPGP encryption** for that message, and confirm MailMate is using the recipient’s public key.
4. Enable **signing** as well if the alias requires it. Send only after MailMate shows that encryption is enabled. MailMate warns you if it cannot apply the requested protection.

MailMate also supports S/MIME, so select OpenPGP for Onion Email. Email addresses and subject lines remain visible, so put sensitive details in the encrypted body. A signature hidden inside encrypted content may not satisfy the gateway’s [visible signature check](/docs/send#before-you-begin).

The gateway checks a Core ID header's format and checksum; recipient clients must verify any proof. See [Core ID Email Verification](/docs/guide/coreid-email-verification).
