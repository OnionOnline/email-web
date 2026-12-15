---
sidebar_position: 4
---

# Find a recipient's public key

To encrypt email for an Onion Email address, you need the recipient's OpenPGP public key. The alias and key are managed separately: Onion Email does not publish a key for every alias or encrypt the sender's message on their behalf.

Ask the recipient for their public key or its full fingerprint. They may also publish the key on their website, in a `mailto` link, or at a public key directory such as [keys.openpgp.org](https://keys.openpgp.org/). A key may not be searchable by email address until that address has been verified by the directory.

Before using a key, compare its fingerprint with one the recipient gave you through another channel. If you cannot find a key for an alias, ask its owner; do not send private content in plain text.

Onion Email's [contact public key](/docs/gpg-key) is one example of a direct fingerprint link.
