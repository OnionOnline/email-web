---
title: CorePass login and recovery
sidebar_position: 2
---

## Sign in

Choose **Continue with CorePass** on the login page and approve the passkey prompt. If you have an Onion Email account linked to CorePass, you’ll be taken to your aliases. Connect remains available as a separate sign-in method.

## Register

1. Choose **Create an account**, then **Register with CorePass**.
2. Create a passkey with CorePass when your browser prompts you.
3. Approve the Core ID request in CorePass. The page waits for the signed response and opens your account when verification finishes.

Use a CorePass version that supports Onion Email. Older builds may create the passkey without sending the Core ID response; registration then remains on the waiting screen.

Only the verified Core ID is retained for account recovery. The portal does not use your CorePass email, age, KYC status, or other profile fields. You cannot access aliases until your Core ID is verified.

## Recover a lost passkey

1. Choose **Recover account** on the login page and start recovery.
2. Scan the QR code with CorePass, or select **Open CorePass** on the same device.
3. Approve the request using the Core ID linked to the account.
4. When the page says **Identity verified**, add a replacement CorePass passkey.

The recovery request expires after five minutes. Existing passkeys are removed after the replacement is registered. If a passkey still works on another device, you can sign in normally instead.
