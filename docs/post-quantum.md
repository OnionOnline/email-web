---
sidebar_position: 6
title: Post-Quantum Email Encryption
---

# Post-Quantum Email Encryption

For new Onion Email keys, choose **Modern PQ** when your mail client and your contacts’ clients support both algorithms below. The profile combines post-quantum and classical algorithms for both signing and encryption. This helps protect messages that someone could store today and try to decrypt later with a quantum computer.

## Choose a configuration

| Profile | Key format | Signing + encryption |
| --- | --- | --- |
| Modern PQ | OpenPGP v6 | ML-DSA-87/Ed448 + ML-KEM-1024/X448 |
| GnuPG hybrid encryption | LibrePGP | Ed448 + ML-KEM-1024/X448 |
| Traditional | OpenPGP | Ed25519 + X25519 |

With **Modern PQ**, ML-DSA-87 and Ed448 work together for signatures. A certificate can use a separate signing subkey. Both signatures must verify. The encryption subkey uses ML-KEM-1024 and X448 together to protect the session key for each message. [RFC 9580](https://www.rfc-editor.org/rfc/rfc9580.html) defines OpenPGP v6, and [RFC 9980](https://www.rfc-editor.org/rfc/rfc9980.html#section-2.1) defines these two combinations. Some clients support v6 without supporting both combinations.

The Onion Email gateway recognizes encrypted OpenPGP mail. Your mail client manages keys, encrypts messages and verifies signatures. With the [multi-application connector](/docs/guide/openpgp-connector), choose an application that supports both Modern PQ algorithms. Older GnuPG-only extension builds use RFC 4880 compatibility mode.

## Compare v4, v5 and v6

| Feature                  | Legacy           | LibrePGP         | Modern           |
| ------------------------ | ---------------- | ---------------- | ---------------- |
| Key format               | v4               | v5               | v6               |
| RSA                      | Yes              | Engine-dependent | Yes              |
| Ed25519                  | Yes              | Engine-dependent | Yes              |
| Ed448                    | Engine-dependent | Yes              | Yes              |
| Hybrid Kyber encryption  | No               | Yes              | Format-dependent |
| Standardized ML-KEM      | No               | Engine-dependent | Yes              |
| ML-DSA hybrid signatures | No               | Engine-dependent | Yes              |
| SLH-DSA signatures       | No               | Engine-dependent | Engine-dependent |

**Yes** means the format has a way to represent the feature. Both applications must support the same packet encoding and algorithms. **Engine-dependent** includes vendor-specific implementations and clients with no support. The [RFC 9980 algorithms](https://www.rfc-editor.org/rfc/rfc9980.html#section-2.1) use v6 keys. A LibrePGP hybrid labeled Kyber or ML-KEM uses a different encoding.

- **Legacy v4** is widely used for classical keys. A GnuPG v4 primary can have a newer hybrid subkey. Check each packet separately.
- **LibrePGP v5** is used by GnuPG for its hybrid encryption keys. Ed448 signatures alone are classical.
- **Modern v6** follows [RFC 9580](https://www.rfc-editor.org/rfc/rfc9580.html). A v6 RSA or Ed25519 key can still be entirely classical. For Modern PQ, check both the signing and encryption algorithms.

A v4 fingerprint has 40 hexadecimal characters. Both v5 and v6 fingerprints have 64, so length alone cannot distinguish them. Verify the full fingerprint with your contact and check the version in the application.

## Create a Modern PQ certificate

### Sequoia sq

The following example uses Sequoia sq 1.5.1. Check that `sq key generate --help` lists `mldsa87-ed448`. Replace the email address with yours. A personal name is optional.

```bash
sq key generate --own-key \
	--email=alice@onion.email \
	--profile=rfc9580 \
	--cipher-suite=mldsa87-ed448
```

Protect the key when prompted and keep the revocation certificate offline. Use `sq key list` to check the fingerprint. In the extension, open **Settings → OpenPGP applications**, enable Sequoia, and refresh keys. Select **OpenPGP v6 only** and **Require hybrid PQ** for both encryption and signatures if you want to require this level of protection. Save the settings and use **Sign & Encrypt**. Unlock the protected software key when prompted or use the Sequoia key store.

### GpgFrontend

Start with [Install and use GpgFrontend](/docs/guide/gpgfrontend) to select an rPGP database, import a certificate and test encryption. An Ed448 signing key paired with ML-KEM-1024/X448 provides hybrid encryption. Modern PQ also requires a hybrid signing key.

[GpgFrontend’s post-quantum guide](https://gpgfrontend.bktus.com/guides/post-quantum/) describes how to generate these keys with the [rPGP engine](https://github.com/rpgp/rpgp). GpgFrontend labels this support experimental.

1. Select the **rPGP** engine. Open **KeyPair Management → New Keypair** and enter your identity.
2. Enable **Expert Mode**. Under **Key Details**, choose **ML-DSA-87 + Ed448** for the primary key and **ML-KEM-1024 + X448** for the encryption subkey.
3. Confirm **OpenPGP v6** for both keys. Set their expiry dates, protect the private key with a passphrase, review the settings and select **Generate**.
4. Export the public certificate. Check for algorithm ID **31** on the primary key and **36** on the encryption subkey. Share the full primary fingerprint through a separate trusted channel.

Before using the certificate for mail, exchange a signed and encrypted test message in both directions. Check that each client decrypts the message and verifies the hybrid signature. Use PGP/MIME and AES-256 where supported. Send separate messages to contacts with classical-only keys so their keys cannot unlock the same message.

## Key and message sizes

The table compares the raw fields of the Modern PQ profile with those of Ed448 and X448 alone.

| Component | Classical | Modern PQ |
| --- | ---: | ---: |
| Signing public key | 57 B | 2,649 B |
| Signature | 114 B | 4,741 B |
| Encryption public key | 56 B | 1,624 B |
| Encapsulation per recipient | 56 B | 1,624 B |

These totals include only the algorithm fields listed in [RFC 9980](https://www.rfc-editor.org/rfc/rfc9980.html#section-11). The wrapped session key, OpenPGP packet framing, binding signatures, MIME and ASCII armor add overhead.

## GnuPG compatibility examples

**GnuPG 2.5.24 cannot generate the Modern PQ signing key.** The LibrePGP examples below provide hybrid encryption with classical signatures. GpgFrontend’s rPGP engine cannot import GnuPG’s version 5 ML-KEM keys.

**[GnuPG 2.5.1](https://lists.gnupg.org/pipermail/gnupg-announce/2024q3/000485.html) is the minimum version** for LibrePGP hybrid encryption with the final ML-KEM format. [GnuPG 2.5.0](https://dev.gnupg.org/T7189.html) introduced the `pqc` profile with an experimental key format that later versions cannot use.

Use a current release. Run `gpg --version` and look for `Kyber` on the `Pubkey` line. We tested the commands in this guide with GnuPG 2.5.24.

```text
gpg (GnuPG) 2.5.24
libgcrypt 1.12.4
Supported algorithms:
Pubkey: RSA, Kyber, ELG, DSA, ECDH, ECDSA, EDDSA
```

`Kyber` indicates support for ML-KEM encryption. Modern PQ signatures also require ML-DSA support. To create a GnuPG key, choose **one** of the two LibrePGP examples and replace the sample identity with your own.

### GnuPG’s default hybrid encryption profile

```bash
gpg --version
gpg --quick-generate-key \
	"Alice <alice@onion.email>" \
	pqc default 3y
```

The `pqc` profile on the tested build created an Ed25519 primary key for signing and certification and a hybrid Kyber/Brainpool subkey for encryption. `3y` sets a three-year expiry for the primary key.

### Ed448 signing with hybrid ML-KEM-1024 and X448 encryption

Use this LibrePGP profile when both mail clients support [GnuPG's hybrid encryption](https://lists.gnupg.org/pipermail/gnupg-devel/2024-May/035537.html) and you want Ed448 for signing and certification.

```bash
gpg --default-new-key-algo "ed448/cert,sign+kyber1024_cv448/encr" \
	--quick-generate-key "Alice <alice@onion.email>" \
	default default 3y
```

The two `default` arguments tell GnuPG to use the algorithms and key usages specified by [`--default-new-key-algo`](https://www.gnupg.org/documentation/manuals/gnupg/OpenPGP-Key-Management.html). When you [inspect the certificate](#inspect-and-share-your-public-certificate), look for `ed448` with `[SC]` on the primary key and `ky1024_cv448` with `[E]` on the encryption subkey. **Encryption is hybrid post-quantum. Ed448 signatures remain classical.**

On GnuPG 2.5.24, `3y` sets a three-year lifetime for the primary key. The subkey has no separate expiry date.

### Limits of GnuPG’s RFC 9980 mode

The `--allow-9980` option requires **[GnuPG 2.5.23](https://dev.gnupg.org/T8425.html) or later**.

```bash
gpg --allow-9980 --quick-generate-key \
	"Alice <alice@onion.email>" \
	pqc9980 default 3y
```

On GnuPG 2.5.24, this command created an Ed25519 v6 primary key and a v5 `mlk768_bp384` encryption subkey. The build could encrypt to the generated key without enforcement, but `--require-pqc-encryption` rejected it. For hybrid signatures and encryption on v6 keys, follow [Create a Modern PQ certificate](#create-a-modern-pq-certificate).

### Inspect and share your public certificate

Use these commands for the LibrePGP examples. Add `--allow-9980` when inspecting `pqc9980` material.

```bash
gpg --list-keys --with-subkey-fingerprint alice@onion.email
gpg --armor --export alice@onion.email > alice-public.asc
gpg --list-packets alice-public.asc
```

The `pub` line identifies the primary key and `sub` identifies the encryption subkey. Check their **different** fingerprints, algorithms, creation dates and expiration dates. The usage flags indicate signing (`[S]`), certification (`[C]`), encryption (`[E]`) and authentication (`[A]`). `--list-packets` also shows packet versions and algorithm IDs. Share only `alice-public.asc`, never your private key. Give contacts the full primary fingerprint through a trusted channel, independent of email. A key server or direct HTTPS key file can distribute the certificate, but publication alone does not authenticate it.

### Encrypt, inspect, decrypt, and sign a test file

These commands work with either LibrePGP profile above. Alice can test with her own key. When sending to another person, import their public certificate and authenticate its fingerprint first.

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

`--require-pqc-encryption` requires AES-256 and a compatible PQC encryption key for each recipient. The `--list-packets` command helps inspect the actual recipient packet but is not a substitute for a successful recipient-side decryption test. For a `pqc9980` key, add `--allow-9980` to import, inspection, encryption and decryption commands, **and confirm enforcement succeeds** before treating the output as post-quantum protected.

Bob can sign the message as he encrypts it with Alice’s public key.

```bash
gpg --require-pqc-encryption \
	--local-user bob@onion.email \
	--recipient alice@onion.email \
	--armor --sign --encrypt \
	--output signed-message.asc message.txt
```

This example protects the file with a hybrid encryption subkey. Bob's signature is still **classical** if his signing key is Ed448, Ed25519 or RSA. For real mail, prefer a compatible client's **PGP/MIME** workflow so the complete body and attachments are handled together. A pasted armored block may be useful for testing, but it does not protect the subject or routing headers. See [manual encryption](/docs/guide/manual-encryption) and [sending requirements](/docs/send).

Alice can run `gpg --decrypt signed-message.asc` on Bob's signed ciphertext to decrypt it and check GnuPG's signature result. She must also verify Bob's signing-key fingerprint independently.

## Upgrade and keep keys safely

Moving from a classical primary key to Modern PQ requires a new certificate and a new fingerprint. To upgrade only the encryption on an existing GnuPG certificate, you can add a hybrid subkey and keep the primary fingerprint. Back up the private key first and check recipient support.

```bash
gpg --list-secret-keys --with-fingerprint alice@onion.email
gpg --quick-add-key PRIMARY_FINGERPRINT pqc encr 3y
gpg --list-keys --with-subkey-fingerprint alice@onion.email
```

Replace `PRIMARY_FINGERPRINT` with the full fingerprint from the first command. The `pqc` add-key command was tested on GnuPG 2.5.24. Ask contacts to authenticate the new fingerprint when you switch to Modern PQ. Retain old private keys to decrypt old mail. Use a strong private-key passphrase, an encrypted offline backup, and a securely stored revocation certificate; keep your software updated.

GnuPG can put `allow-9980` in `~/.gnupg/gpg.conf` to enable that mode. It can also put `require-pqc-encryption` there to enforce PQC for all encryption, but that will block classical-only recipients. Prefer the per-command flag when you communicate with both types of contacts. Check the actual algorithm and recipient set rather than assuming an option makes every format interoperable.

OpenPGP mail generally has no forward secrecy: a compromised private key may expose stored messages. TLS only protects a transport connection; it is not end-to-end OpenPGP. Email addresses, routing information and often subject lines remain visible. Using Onion Email through Tor does not change the cryptographic strength of an OpenPGP key.

## Core ID and post-quantum keys

The optional `X-Coreid` and `X-Coreid-Proof` headers can refer to the **primary fingerprint** of a post-quantum OpenPGP certificate, using the existing [Core ID email verification protocol](/docs/guide/coreid-email-verification). The recipient must obtain the actual certificate and verify its fingerprint, binding proof, and message signature. The gateway checks only Core ID format and checksum. The Core ID proof's quantum resistance depends on **its own signature algorithm**; post-quantum email encryption does not upgrade a classical Core ID proof.

## Standards and software references

- [RFC 9580: OpenPGP](https://www.rfc-editor.org/rfc/rfc9580.html) and [RFC 9980: PQC in OpenPGP](https://www.rfc-editor.org/rfc/rfc9980.html)
- [NIST FIPS 203: ML-KEM](https://csrc.nist.gov/pubs/fips/203/final), [FIPS 204: ML-DSA](https://csrc.nist.gov/pubs/fips/204/final), and [FIPS 205: SLH-DSA](https://csrc.nist.gov/pubs/fips/205/final)
- [GnuPG](https://gnupg.org/), its [key-generation manual](https://gnupg.org/documentation/manuals/gnupg.pdf#page=58) and [PQC enforcement option](https://www.gnupg.org/documentation/manuals/gnupg/Compliance-Options.html)
- [rPGP](https://github.com/rpgp/rpgp) and [GpgFrontend's post-quantum guide](https://gpgfrontend.bktus.com/guides/post-quantum/)
