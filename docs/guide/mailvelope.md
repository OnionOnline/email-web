---
title: Send with Mailvelope
---

# Send encrypted email with Mailvelope

Mailvelope provides another way to encrypt in webmail. Review the [sending requirements](/docs/send#before-you-begin) and [Mailvelope’s setup guide](https://mailvelope.com/en/help/anywhere) for its supported webmail flows.

1. Install Mailvelope and open its **Keyring**. Create or import your own key pair if you want to sign messages.
2. Import the recipient’s public key into the Keyring, or let Mailvelope find it when you enter their address. Confirm its fingerprint with the recipient.
3. Start an email to the `@onion.email` address and open the **Mailvelope editor** in the message body.
4. Write your message. If the alias requires a signature, choose your signing key in **Options** before encrypting.
5. Click **Encrypt**, review the encrypted result in your webmail composer, add a subject without private details, and send.

You can encrypt without signing when the alias does not require a signature. If you sign, share only your public key so the recipient can verify the message. A signature hidden inside ciphertext may not satisfy the gateway’s [visible signature check](/docs/send#before-you-begin).

For a browser extension that uses your computer’s GnuPG keyring, see the [Onion Email extension](/docs/guide/browser-extension) and its [supported webmail providers](/docs/guide/webmail-providers).
