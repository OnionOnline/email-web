---
sidebar_position: 6
title: Post-Quantum Email Encryption
---

# Post-Quantum Email Encryption

Post-quantum cryptography (PQC) protects public-key operations against a future large quantum computer. Such a computer could break RSA and the elliptic-curve algorithms used by Ed25519 signatures and X25519 encryption. An attacker can store encrypted mail now and try to decrypt it later. **Post-quantum encryption protects confidentiality; post-quantum signatures protect authentication.** You need both, plus sound key handling and a compatible receiving client, for both properties. AES-256 remains a suitable symmetric cipher; the urgent change is to the public-key operation that protects its one-time session key.

Hybrid algorithms combine a classical operation with a post-quantum one. Under the assumptions of the standardized construction, the encryption remains confidential if at least one component remains secure. A hybrid signature requires both signature components to verify. [RFC 9580](https://www.rfc-editor.org/rfc/rfc9580.html) defines modern OpenPGP, and [RFC 9980](https://www.rfc-editor.org/rfc/rfc9980.html) defines its post-quantum algorithms.

## Choose a configuration

| Use case | Signing | Encryption | Compatibility |
| --- | --- | --- | --- |
| Traditional | Ed25519 | X25519 | Broadest; neither public-key operation is post-quantum |
| Existing GnuPG users | Ed25519 or another supported classical key | Hybrid ML-KEM | GnuPG-compatible tools only; signatures remain classical |
| RFC 9980 deployment | ML-DSA-65+Ed25519 | ML-KEM-768+X25519 | Requires software supporting both RFC 9980 operations |
| Larger RFC 9980 parameters | ML-DSA-87+Ed448 | ML-KEM-1024+X448 | Larger keys and signatures; support is optional |

For new deployments **where every participant supports RFC 9980**, the ML-DSA-65+Ed25519 and ML-KEM-768+X25519 pair is a practical balance. Use a version 6 certificate, a 256-bit fingerprint, AES-256 for message encryption, and PGP/MIME in a capable mail client. SHA-512 can be selected where supported and appropriate; RFC 9980 defines specific hashing rules for its composite signatures, so a client must follow the standard rather than substitute a hash. The larger pair is available in the standard but is not required of every implementation. **Do not silently fall back** to a classical-only recipient key if long-term confidentiality is required.

The Onion Email gateway recognizes encrypted OpenPGP mail; it does not generate, manage, or verify post-quantum keys or signatures for you. The [browser extension](/docs/guide/browser-extension) currently uses GnuPG in RFC 4880 compatibility mode for encryption, so do not assume its compose workflow supports these new certificate and message formats. Check your actual sender and recipient clients together before relying on PQC mail.

## Check GnuPG and create an encryption key

**[GnuPG 2.5.1](https://lists.gnupg.org/pipermail/gnupg-announce/2024q3/000485.html) is the minimum version** for LibrePGP hybrid encryption with the final ML-KEM format. [GnuPG 2.5.0](https://dev.gnupg.org/T7189.html) introduced the `pqc` profile with an experimental key format that later versions cannot use.

Use a current release. Run `gpg --version` and look for `Kyber` on the `Pubkey` line. We tested the commands in this guide with GnuPG 2.5.24.

```text
gpg (GnuPG) 2.5.24
libgcrypt 1.12.4
Supported algorithms:
Pubkey: RSA, Kyber, ELG, DSA, ECDH, ECDSA, EDDSA
```

`Kyber` indicates support for ML-KEM encryption. Post-quantum signatures require separate ML-DSA support. Replace the example address with your own when generating a key.

```bash
gpg --version
gpg --quick-generate-key \
	"Alice <alice@onion.email>" \
	pqc default 3y
```

`--quick-generate-key` creates a certificate; `pqc` selects GnuPG's LibrePGP post-quantum encryption profile; `default` gives the primary key its default signing/certification use; `3y` sets a three-year expiry. On the tested build, this produced an Ed25519 signing/certification primary key and a hybrid Kyber/Brainpool encryption subkey. It **does not** create a post-quantum signing key. GnuPG's LibrePGP format is not interchangeable with RFC 9980 version 6 certificates.

The optional RFC 9980 mode (`--allow-9980`) requires **[GnuPG 2.5.23](https://dev.gnupg.org/T8425.html) or later**.

```bash
gpg --allow-9980 --quick-generate-key \
	"Alice <alice@onion.email>" \
	pqc9980 default 3y
```

`--allow-9980` enables GnuPG's RFC 9980 mode, and `pqc9980` chooses its corresponding profile. **This is not a recipe for a fully interoperable RFC 9980 certificate.** In our GnuPG 2.5.24 test it created an Ed25519 version 6 primary key but a version 5 `mlk768_bp384` encryption subkey. RFC 9980 defines ML-KEM-768+X25519 and ML-KEM-1024+X448 in version 6 keys; its standard does not define this default subkey combination. The tested build could encrypt to the generated key without enforcement, but `--require-pqc-encryption` rejected it as an unusable public key. Inspect your generated certificate and test both directions before distributing it. Use a confirmed RFC 9980 implementation for the RFC profile below.

## Inspect and share your public certificate

For a GnuPG key, omit `--allow-9980` for the LibrePGP profile and add it for `pqc9980` material:

```bash
gpg --list-keys --with-subkey-fingerprint alice@onion.email
gpg --armor --export alice@onion.email > alice-public.asc
gpg --list-packets alice-public.asc
```

The `pub` line is the primary signing/certification key, `sub` is the encryption subkey, and the long hex strings below them are their **different** fingerprints. Inspect algorithm names, creation and expiration dates, and usage flags: `[S]` sign, `[C]` certify, `[E]` encrypt, `[A]` authenticate. `--list-packets` also shows packet versions and algorithm IDs. Share only `alice-public.asc`, never your private key. Give contacts the full primary fingerprint through a trusted channel, independent of email. A key server or direct HTTPS key file can distribute the certificate, but publication alone does not authenticate it.

## Encrypt, inspect, decrypt, and sign a test file

These commands use the working GnuPG `pqc` LibrePGP profile above. Alice can test with her own key; when sending to another person, import their public certificate and authenticate its fingerprint first.

```bash
printf '%s\n' \
	"Hello Alice, this is a post-quantum encrypted message." \
	> message.txt
gpg --import alice-public.asc
gpg --require-pqc-encryption \
	--armor --recipient alice@onion.email \
	--encrypt message.txt
gpg --list-packets message.txt.asc
gpg --decrypt message.txt.asc
```

`--require-pqc-encryption` rejects encryption when a selected recipient lacks a compatible PQC encryption key; it also requires AES-256. The `--list-packets` command helps inspect the actual recipient packet but is not a substitute for a successful recipient-side decryption test. For a `pqc9980` key, add `--allow-9980` to import, inspection, encryption and decryption commands, **and confirm enforcement succeeds** before treating the output as post-quantum protected.

If Bob already has a signing key, he can sign as he encrypts:

```bash
gpg --require-pqc-encryption \
	--local-user bob@onion.email \
	--recipient alice@onion.email \
	--armor --sign --encrypt \
	--output signed-message.asc message.txt
```

This example protects the file with a hybrid encryption subkey. Bob's signature is still **classical** if his signing key is Ed25519 or RSA. For real mail, prefer a compatible client's **PGP/MIME** workflow so the complete body and attachments are handled together. A pasted armored block may be useful for testing, but it does not protect the subject or routing headers. See [manual encryption](/docs/guide/manual-encryption) and [sending requirements](/docs/send).

Alice can run `gpg --decrypt signed-message.asc` on Bob's signed ciphertext to decrypt it and check GnuPG's signature result. She must also verify Bob's signing-key fingerprint independently.

## Make a certificate with post-quantum signatures too

GnuPG 2.5.24 does not generate the RFC 9980 hybrid ML-DSA signing key. [GpgFrontend's post-quantum guide](https://gpgfrontend.bktus.com/guides/post-quantum/) documents its **rPGP engine** in version 2.2.3 and later as supporting RFC 9980 version 6 keys. Select that engine, open **KeyPair Management → New Keypair**, enter your identity, then choose **Advanced options → Other profile → Post-Quantum → Full PQC Hybrid**. Review the chosen algorithms before generating. In Expert Mode, choose ML-DSA-65+Ed25519 for the primary signing key and ML-KEM-768+X25519 for the encryption subkey; the key format is locked to version 6 for PQC choices. Set validity and protection, review, then generate. Where supported, ML-DSA-87+Ed448 with ML-KEM-1024+X448 is the larger alternative. Confirm the exported certificate's version, both algorithms and full fingerprint in an RFC 9980-capable client.

The [rPGP project](https://github.com/rpgp/rpgp) supplies the cryptographic engine, but its library API is not a GnuPG command-line interface. GpgFrontend labels this support new and experimental. Its documentation says its rPGP engine cannot read GnuPG's version 5 ML-KEM keys. Keep a working classical key for correspondents whose clients cannot process the new certificate; use separate messages if required, since adding a classical-only recipient to the **same** encrypted message removes the post-quantum confidentiality of that message.

## Key and message sizes

Approximate raw algorithm fields for the smaller RFC 9980 hybrid pair are:

| Component | Classical | Hybrid |
| --- | ---: | ---: |
| Ed25519 / ML-DSA-65+Ed25519 public key | 32 B | 1,984 B |
| Ed25519 / ML-DSA-65+Ed25519 signature | 64 B | 3,373 B |
| X25519 / ML-KEM-768+X25519 encryption public key | 32 B | 1,216 B |
| X25519 / ML-KEM-768+X25519 encapsulation material | 32 B | 1,120 B |

These are sums of the component fields, not certificate or email sizes. OpenPGP packet framing, binding signatures, MIME and ASCII armor add overhead. As a rough illustration, a hybrid recipient's encapsulation fields alone add about **1.1 KB** before packet and text encoding; each extra recipient gets its own encrypted session-key packet. Hybrid signing also adds about **3.3 KB** of raw signature fields. The larger parameter set increases these sizes further. See [RFC 9980 algorithm and field tables](https://www.rfc-editor.org/rfc/rfc9980.html#section-2.1).

## Upgrade and keep keys safely

A classical primary key cannot be converted into ML-DSA. A compatible PQC encryption subkey can be added to an existing GnuPG certificate while retaining the primary fingerprint. Back up your private key first, inspect the result, and check recipient-client support:

```bash
gpg --list-secret-keys --with-fingerprint alice@onion.email
gpg --quick-add-key PRIMARY_FINGERPRINT pqc encr 3y
gpg --list-keys --with-subkey-fingerprint alice@onion.email
```

Replace `PRIMARY_FINGERPRINT` with the full fingerprint from the first command. The `pqc` add-key command was tested on GnuPG 2.5.24. A new ML-DSA primary certificate has a **new fingerprint**, which contacts must authenticate. Retain old private keys to decrypt old mail. Use a strong private-key passphrase, an encrypted offline backup, and a securely stored revocation certificate; keep your software updated.

GnuPG can put `allow-9980` in `~/.gnupg/gpg.conf` to enable that mode. It can also put `require-pqc-encryption` there to enforce PQC for all encryption, but that will block classical-only recipients. Prefer the per-command flag when you communicate with both types of contacts. Check the actual algorithm and recipient set rather than assuming an option makes every format interoperable.

OpenPGP mail generally has no forward secrecy: a compromised private key may expose stored messages. TLS only protects a transport connection; it is not end-to-end OpenPGP. Email addresses, routing information and often subject lines remain visible. Using Onion Email through Tor does not change the cryptographic strength of an OpenPGP key.

## Core ID and post-quantum keys

The optional `X-Coreid` and `X-Coreid-Proof` headers can refer to the **primary fingerprint** of a post-quantum OpenPGP certificate, using the existing [Core ID email verification protocol](/docs/guide/coreid-email-verification). The recipient must obtain the actual certificate and verify its fingerprint, binding proof, and message signature. The gateway checks only Core ID format and checksum. The Core ID proof's quantum resistance depends on **its own signature algorithm**; post-quantum email encryption does not upgrade a classical Core ID proof.

## Standards and software references

- [RFC 9580: OpenPGP](https://www.rfc-editor.org/rfc/rfc9580.html) and [RFC 9980: PQC in OpenPGP](https://www.rfc-editor.org/rfc/rfc9980.html)
- [NIST FIPS 203: ML-KEM](https://csrc.nist.gov/pubs/fips/203/final), [FIPS 204: ML-DSA](https://csrc.nist.gov/pubs/fips/204/final), and [FIPS 205: SLH-DSA](https://csrc.nist.gov/pubs/fips/205/final)
- [GnuPG](https://gnupg.org/), its [key-generation manual](https://gnupg.org/documentation/manuals/gnupg.pdf#page=58) and [PQC enforcement option](https://www.gnupg.org/documentation/manuals/gnupg/Compliance-Options.html)
- [rPGP](https://github.com/rpgp/rpgp) and [GpgFrontend's post-quantum guide](https://gpgfrontend.bktus.com/guides/post-quantum/)
