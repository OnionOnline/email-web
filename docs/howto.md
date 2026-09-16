---
sidebar_position: 2
---

# How to send encrypted email

To send an email to an `@onion.email` address:

1. Find the recipient's OpenPGP/GPG public key on a public key server or request it directly.
2. Encrypt the message with that public key before sending. Unencrypted messages are declined.
3. Optionally provide your Core ID in one of these ways:
   1. Use your Core ID as the local part of your email address, for example, `cb00…@yourprovider.com`.
   2. Append your Core ID to your email address, for example, `yourname+cb00…@yourprovider.com`.
   3. Set your Core ID as your first or last name in your email client.
   4. Add your Core ID to the email headers, for example, `X-Coreid: cb00…`.

When a Core ID is supplied, Onion Email validates it. A missing Core ID does not prevent an encrypted message from being delivered.

The recipient may also use a plus-address variation such as `username+something@onion.email`. It routes through `username@onion.email`; no separate registration is needed. See [Plus addressing](/docs/guide/create-an-alias#plus-addressing).

:::tip OpenPGP and GPG
OpenPGP is the encryption standard. GPG (GnuPG) is a compatible implementation of that standard, so messages encrypted with GPG are supported.
:::

## Outlook example

For Outlook instructions, see [Send a digitally signed or encrypted message](https://support.microsoft.com/en-us/office/send-a-digitally-signed-or-encrypted-message-a18ecf7f-a7ac-4edd-b02e-687b05eff547).

## Thunderbird example

For Thunderbird instructions, see [Digitally Signing and Encrypting Messages](https://support.mozilla.org/en-US/kb/digitally-signing-and-encrypting-messages).

## MailMate example

Learn how to [configure a Core ID in MailMate](/docs/guide/mailmate-client).

To learn more about OpenPGP and S/MIME support in MailMate, see the [Security](https://manual.mailmate-app.com/preferences#openpgp-and-smime) section of the manual.
