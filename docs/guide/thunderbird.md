---
title: Send with Thunderbird
---

# Send encrypted email with Thunderbird

Thunderbird has built-in OpenPGP support. Review the [sending requirements](/docs/send#before-you-begin) and Thunderbird’s [OpenPGP setup guide](https://support.mozilla.org/en-US/kb/introduction-to-e2e-encryption) before you start.

1. Add your email account in Thunderbird. In **Account Settings → End-to-End Encryption**, create or import your personal OpenPGP key.
2. Import and accept the recipient’s public key. Confirm its fingerprint with them through another channel if possible.
3. Compose a message to the `@onion.email` address. In the compose window’s **Security** or **Options** menu, enable **OpenPGP encryption**.
4. If the alias requires a signature, also enable **digital signing**. Check that encryption is still enabled before sending.

Choose OpenPGP rather than S/MIME. Signing alone does not encrypt a message. Email addresses and subject lines remain visible, so put sensitive details in the encrypted body.

If the alias requires a visible `.asc` signature, Thunderbird’s normal signed message format may not satisfy the gateway’s signature check. See the [signature note](/docs/send#before-you-begin) and ask the alias owner which format their gateway accepts.
