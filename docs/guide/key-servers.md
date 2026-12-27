---
sidebar_position: 4
---

# Find a recipient's public key

The owner of an Onion Email alias manages their OpenPGP keys separately. Ask for the recipient's public certificate or full fingerprint. They can provide a public `.asc` file, a key on their website, a `mailto` link with a key URL or a public key directory entry. Some directories require email verification before a key becomes searchable by address.

Before using a key, compare its full fingerprint with one the recipient gave you through another channel. If you cannot find a key for an alias, ask the owner for a public export and keep private content out of plain text.

## Extension search order

In the [browser extension](/docs/guide/browser-extension), open **Settings → Key servers**. When the key server source is enabled, the extension first checks the recipient domain's Web Key Directory and direct key files. It then searches these servers in order until it finds a matching certificate.

| Order | Default server |
| --- | --- |
| 1 | [https://pgpkeys.eu](https://pgpkeys.eu/) (v6) |
| 2 | [https://pgp.asia](https://pgp.asia/) (v6) |
| 3 | [https://pgp.id](https://pgp.id/) (v6) |
| 4 | [https://keys.openpgp.org](https://keys.openpgp.org/) |
| 5 | [hkps://keyserver.ubuntu.com](https://keyserver.ubuntu.com/) |
| 6 | [hkps://pgp.surfnet.nl](https://pgp.surfnet.nl/) (v6) |
| 7 | [hkps://pgp.mailbox.org](https://pgp.mailbox.org/) |

**(v6)** marks a server known to support OpenPGP v6 certificates. The marked servers reported Hockeypuck 2.4.1 during testing. The [Hockeypuck 2.4 release notes](https://github.com/hockeypuck/hockeypuck/releases/tag/2.4) describe v6 support. An unmarked server has no confirmed v6 support in this list. A marked server may still have no copy of a particular key. Check the [actual key algorithms](/docs/post-quantum#compare-v4-v5-and-v6) before relying on post-quantum protection.

A lookup can disclose the address to each server queried. Use the arrows to reorder servers or remove any you do not want to query. Choose **Save settings** to apply your changes. The extension updates the original default list automatically. If you customized yours, choose **Put default servers first** to add the new defaults and keep your custom servers after them.

[GpgFrontend has its own server settings](/docs/guide/gpgfrontend#find-a-contacts-public-key). Adding a server in one application does not change the other.

Onion Email's [contact public key](/docs/gpg-key) is one example of a direct fingerprint link.
