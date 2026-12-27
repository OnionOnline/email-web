---
title: Manual OpenPGP encryption
---

# Encrypt text and paste it into an email

You can use any OpenPGP tool that produces ASCII-armored text. These examples use the GnuPG command line or GPG Suite on macOS. Start with the [sending requirements](/docs/send#before-you-begin) and the recipient’s verified public key.

This method is best for an alias **without a signature requirement**. A signature hidden inside manually pasted ciphertext may not be visible to the Onion Email gateway.

For a desktop editor with OpenPGP v6 support, [install GpgFrontend and use rPGP](/docs/guide/gpgfrontend). For hybrid post-quantum encryption and signature support, see [Post-Quantum Email Encryption](/docs/post-quantum).

## With the GnuPG command line

1. Install [GnuPG](https://gnupg.org/) and import the recipient’s public key with `gpg --import recipient-public-key.asc`.
2. Write your message in a plain-text file such as `message.txt`.
3. Run this command, replacing the address with the identity on the recipient’s key:

```bash
gpg --armor --encrypt --recipient recipient@onion.email --output - message.txt
```

The [GnuPG manual](https://www.gnupg.org/documentation/manuals/gnupg/GPG-Input-and-Output.html) explains that `--armor` makes pasteable text and `--output -` prints it in the terminal.

## With GPG Suite on macOS

1. Install [GPG Suite](https://gpgtools.org/keychain/index.html). Use **GPG Keychain** to import the recipient’s public key; **GPG Services** encrypts the text.
2. Open TextEdit in **Plain Text** mode and write your message.
3. Select the text, then choose **Services → OpenPGP: Encrypt Selection** from the context menu. Select the recipient’s public key and click **Encrypt**. The encrypted text replaces your selection. See the [GPG Services instructions](https://gpgtools.tenderapp.com/kb/gpg-services-faq/how-to-encrypt-and-sign-text-or-files-with-gpg-services).

## Paste and send

Copy the **entire encrypted block**, including its `BEGIN PGP MESSAGE` and `END PGP MESSAGE` lines. Start a normal email to the recipient’s `@onion.email` address, paste the block into the **body**, add a subject without private details, and send. Do not add an unencrypted copy of the message.

```text
-----BEGIN PGP MESSAGE-----
…encrypted text…
-----END PGP MESSAGE-----
```

The email address and subject remain visible. For a workflow that encrypts a detected webmail draft, see the [Onion Email browser extension](/docs/guide/browser-extension).
