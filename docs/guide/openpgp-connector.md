---
title: Connect local OpenPGP applications
sidebar_position: 5
---

# Connect local OpenPGP applications

The [Onion Email extension](/docs/guide/browser-extension) sends OpenPGP operations to a local connector on your desktop computer. Each application keeps its keys in its own store. Two GnuPG installations can share one keyring. The connector groups matching fingerprints and shows which application can use each database.

These instructions describe the multi-application build. If the store version only shows GnuPG, use the matching extension and native host from the [extension project](https://github.com/OnionOnline/extension) to try these features.

## Install the connector

Use the same computer account as the browser. Install Python 3.10 or later and an OpenPGP application. The installer does not install a browser or cryptographic application for you.

**Verified releases.** Choose a version with native connector assets on the [releases page](https://github.com/OnionOnline/extension/releases). From a trusted copy of the project, run the matching command below, replacing `TAG` with that exact release tag. The verifier uses the GitHub CLI to check the release workflow, tag and signed checksum manifest before running the installer. If the selected release has no native assets, use a reviewed source checkout for development.

```bash
python3 scripts/install-release.py TAG
```

On Windows use PowerShell.

```powershell
py -3 scripts/install-release.py TAG
```

**Development setup.** From a reviewed source checkout run `python3 scripts/setup-native.py` or `py -3 scripts/setup-native.py` on Windows. The source build on Windows requires PyInstaller. The command in a tagged build verifies the release. A development build downloads the current main branch. Review that source before running it.

1. The installer checks supported browsers and local OpenPGP applications and registers the connector for your account. Use `--browser firefox` or `--browser brave` to limit registration. An unpacked Chromium build needs `--extension-id` followed by its exact ID from Settings.
2. Restart your browser and open **Onion Email → Settings**. A valid manifest means that the registration file passed inspection. **Connected** in the extension confirms a browser exchange.
3. Select **Refresh applications**. Check the application name, version and database. Save your choice, then check the full fingerprint under **Your identity**. Repeat your preferences in each browser.

Firefox editions share a native messaging location. Chrome, Chromium, Edge, Brave, Opera and Vivaldi use browser-specific locations. Support for browser derivatives and sandboxed installations varies. Safari needs separate integration. The installer leaves Tor Browser unchanged.

## Choose an application

| Setting | What happens |
| --- | --- |
| Automatic | The connector looks for an enabled application that can perform the operation with the selected keys and rules. |
| Preferred application | Your selection is tried first. Another compatible application can be used if the first cannot handle the keys. |
| Use only this application | The connector stops when the selected application is unavailable or incompatible. |
| Application checkbox | Clear it and save to exclude that application from operations in this browser. |
| Your identity | Choose the local key for signing and for your own encrypted copy. The signing key must match the sender address. |

For GpgFrontend, follow [the desktop setup and decryption guide](/docs/guide/gpgfrontend#use-it-with-the-onion-email-extension). You can receive a v6 message using a key that stays in GpgFrontend.

For example, if MacGPG and a newer GnuPG installation share the same database, compare the supported versions. An older installation can fail to read newer keys. Choose the compatible application and save. Disabling an application leaves its keys intact.

| Application | Key access |
| --- | --- |
| GnuPG, MacGPG / GPG Suite, Gpg4win | Use the local GnuPG keyring. LibrePGP v5 hybrid encryption requires a capable GnuPG installation. |
| [GpgFrontend](/docs/guide/gpgfrontend) | GnuPG-backed profiles can use their GnuPG database. Its private rPGP database has no supported connector interface. |
| Sequoia sq 1.x | Uses the Sequoia store. Available v6 and PQ options depend on the installed build. When supported, the extension can prompt for a protected software key. Otherwise unlock it in the Sequoia store. |
| RNP | Experimental v4 support requires matching `rnp` and `rnpkeys`. Sign & Encrypt requires local recipient keys. |
| Standalone rPGP helper | Experimental separate store. See the [protected import instructions](https://github.com/OnionOnline/extension/blob/main/docs/native-host.md#protected-rpgp-import) before making a separate copy of a secret key. |

## Require post-quantum protection

Open **Outgoing security rules**. Key format, encryption and signatures are independent. Compare [v4, v5, v6 and Modern PQ](/docs/post-quantum#compare-v4-v5-and-v6). For a v6 hybrid policy select **OpenPGP v6 only** and **Require hybrid PQ** in both algorithm menus. Save and choose **Sign & Encrypt**. A v6 key alone does not guarantee post-quantum algorithms.

Your key and every recipient must be compatible. If a recipient has only a classical key, ask for a compatible certificate or send separate messages with rules appropriate for each group. The connector stops on an incompatible selection. You can still read older mail with its original keys. Successful decryption alone does not verify who sent a message.

## Troubleshooting

- Run `python3 scripts/setup-native.py --doctor` from the project directory. For a preview before installation use `--dry-run`. On Windows replace `python3` with `py -3`.
- **Missing browser** — Rerun setup with the browser name and the exact extension ID if needed. Refresh in Settings after installing a new application.
- **Missing key** — Check the database, provider checkboxes and full fingerprint. Check the expiry, revocation status and whether a hardware token is connected.
- **Connection diagnostics** — Review the sanitized report before sharing. It excludes message content, personal key details, passphrases and filesystem paths.
- To remove registrations and the connector, run `python3 scripts/setup-native.py --uninstall`. Key databases are preserved.
