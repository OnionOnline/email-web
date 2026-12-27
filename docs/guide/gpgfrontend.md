---
title: Install and use GpgFrontend
sidebar_label: GpgFrontend
sidebar_position: 5
description: Set up GpgFrontend for Onion Email, select rPGP for OpenPGP v6, verify public keys and encrypt or decrypt an email.
---

# Install and use GpgFrontend

GpgFrontend is a desktop application for managing OpenPGP keys and encrypting or decrypting text and files. You can use it with Onion Email through copy and paste. For a v6 certificate with a hybrid encryption subkey, choose **rPGP**. For an existing GnuPG keyring, choose **GnuPG**.

## Install the desktop app

Get the installer from [GpgFrontend Downloads](https://gpgfrontend.bktus.com/overview/downloads/) and follow the project's [download verification instructions](https://gpgfrontend.bktus.com/appendix/code-binary-verify/). Choose the package that matches your system and processor.

| Computer | Installation |
| --- | --- |
| macOS | For the full desktop edition, install GnuPG with `brew install gnupg` if needed. Open the downloaded `.dmg`, drag **GpgFrontend** to **Applications**, then start it. The Mac App Store Lite edition uses rPGP only. |
| Windows | Run the official `.msi` installer, then open GpgFrontend from Start. The Windows installer includes GnuPG. |
| Linux | Install GnuPG from your distribution if needed. Download the matching `.AppImage`, mark it executable in file properties, then open it. Flatpak is also available on the download page. |

These steps use the installed desktop edition. Portable installations keep their settings and keys separately. See [Getting Started](https://gpgfrontend.bktus.com/overview/getting-started/) for other options.

## Select the key database

1. Open **Edit → Settings**. On macOS choose **GpgFrontend → Preferences**.
2. Open **Keys & Engines → Key Databases**. Check the engine used by the built-in database.
3. If you already have GnuPG keys and want to add v6 keys, choose **In Profile → Add Key Database**. Give it a name such as `Onion v6`, select **rPGP** and confirm both dialogs.
4. Select the intended database from the main window. Check the engine shown in the status bar before creating or importing keys.

Each engine has its own keys. Changing the built-in engine changes which keys you see. If a key disappears, select its original database again. Read [how GpgFrontend stores keys](https://gpgfrontend.bktus.com/advanced/key-storage/) before moving or backing up a database.

## Create or import your key

**Already have a key?** Choose **Import → File** and select your existing backup or a contact’s public certificate. Check the full fingerprint and expected email address in **Manage Keys**. A public certificate lets you encrypt for that person. To decrypt mail addressed to you, you need the matching private key.

**Creating a new key?** Open **Manage Keys → New Keypair**, enter your email address and enable **Expert Mode**. Under **Key Details**, check both the primary key and encryption subkey.

| Intended use | Signing key | Encryption subkey |
| --- | --- | --- |
| v6 with hybrid encryption | Ed448 | ML-KEM-1024 + X448 |
| [Modern PQ](/docs/post-quantum#gpgfrontend) | ML-DSA-87 + Ed448 | ML-KEM-1024 + X448 |

Confirm **v6**, choose an expiry, protect the key with a strong passphrase and review the summary before generating it. Keep a protected private backup offline. The two profiles have the same hybrid encryption. Only the second also provides a hybrid signature.

To share your public certificate, right-click your key in **Manage Keys** and choose **Export → Export Public Key**. Share the public `.asc` file and confirm the fingerprint through another channel. Keep your private backup and passphrase to yourself.

## Find a contact’s public key

1. Open **Settings → Keys & Engines → Key Servers**. On macOS start in **Preferences**.
2. Under **Add a Key Server**, enter `https://pgpkeys.eu` and choose **Add**. To use it for refreshes and publication checks, select the row and choose **Set As Default**. You can also add `https://pgp.asia` and `https://pgp.id`.
3. Open **Import → Key Server**, choose the server and search by full fingerprint or exact email. Check the result with your contact. Double-click the matching result to import.
4. If there is no match, ask for a public `.asc` file and use **Import → File**. A v6-capable server can only return keys it has received.

The desktop app and the [browser extension’s key server list](/docs/guide/key-servers#extension-search-order) have independent settings. Adding a server does not publish your key. Publication can expose your email address and be difficult to reverse. See [GpgFrontend key server operations](https://gpgfrontend.bktus.com/guides/key-server-operations/).

## Encrypt and decrypt a test message

Start with a harmless test addressed to yourself. For a contact, check [Onion Email’s sending requirements](/docs/send#before-you-begin) first. A signature inside pasted ciphertext may be invisible to the gateway.

1. Choose **Workspace → New Text Editor** and enter a short test sentence.
2. Select the intended recipient’s verified encryption key. Include your own compatible encryption key if you need to read the sent copy.
3. Click **Encrypt**. Copy the complete block including `-----BEGIN PGP MESSAGE-----` and `-----END PGP MESSAGE-----`. Paste it into the email body as plain text. Keep sensitive details out of the subject.
4. To read a message, paste the complete armored block into a fresh text editor tab, select the database containing your private key and click **Decrypt**. Enter the passphrase in the local dialog.
5. Check the recovered sentence. For signed messages, check the signature result and compare the signer's fingerprint with the one you verified independently.

## Use it with the Onion Email extension

- **GnuPG database** — Install the [native connector](/docs/guide/openpgp-connector). In **Settings → OpenPGP applications**, enable the GnuPG installation using that database. Save and verify your identity fingerprint.
- **GpgFrontend rPGP database** — The extension cannot open the application's private database directly. You can keep your private key in GpgFrontend. Give senders your public certificate, then decrypt their armored messages in GpgFrontend. For a separate local extension identity, see the [standalone helper instructions](/docs/guide/openpgp-connector#choose-an-application).
- **Hybrid v6 encryption with Ed448** — For this profile choose **OpenPGP v6 only**, **Require hybrid PQ** for encryption and **Automatic** for signatures. A rule requiring hybrid signatures also needs a hybrid signing key. The extension includes an encrypted copy for the sender, so its selected identity also needs a compatible encryption subkey.

To encrypt for someone who uses GpgFrontend, ask them for their public export and verify its fingerprint. With your own extension identity configured, follow these steps.

1. Open **Toolkit** and enter their address in **Recipient emails**.
2. Under **Or choose a public key file**, select their verified public `.asc` file. This works even if the key server search finds no match.
3. Enter a test sentence in **Message or PGP text**, choose **Encrypt** and then **Copy**. The recipient can [decrypt the complete block in GpgFrontend](#encrypt-and-decrypt-a-test-message).

GpgFrontend's [gfpipe utility](https://gpgfrontend.bktus.com/advanced/gfpipe/) uses separately exported key packages for scripts. It does not expose the active rPGP database to the extension.
