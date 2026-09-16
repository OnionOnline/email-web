---
sidebar_position: 4
---

# Key servers

To send email to an Onion Email address, encrypt the message with the recipient's public key. Look for the key in a public key database such as [keys.openpgp.org](https://keys.openpgp.org/) or [pgp.mit.edu](https://pgp.mit.edu/). If it is not available there, ask the recipient for it.

## How to find the public key

You can find the recipient's public key if they have published it in one of these places:

1. An OpenPGP/GPG key server, such as [keys.openpgp.org](https://keys.openpgp.org/) or [pgp.mit.edu](https://pgp.mit.edu/).
2. The recipient's website or GitHub profile.
3. A customized `mailto` link with a `key` parameter, such as `mailto:contact@onion.email?key=https%3A%2F%2Fkeys.openpgp.org%2Fvks%2Fv1%2Fby-fingerprint%2FF670A2D3626AB878A46D7AA8879FF4E05B438A11`. The parameter value identifies the location of the public key in ASC format.
