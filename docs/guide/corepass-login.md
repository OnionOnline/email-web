---
title: CorePass login and recovery
sidebar_position: 2
---

## Sign in

Choose **Continue with CorePass** on the login page and approve the passkey prompt. If you have an Onion Email account linked to CorePass, you’ll be taken to your aliases. <a href="https://corepass.net/" target="_blank" rel="noopener noreferrer">Get CorePass</a> if it is not installed yet.

When using CorePass on an Android phone to sign in on a computer, turn on Bluetooth on both devices and keep the phone nearby and unlocked. CorePass's Android passkey provider requires Android 14 or later. Scan the browser's fresh passkey QR code with the Android camera, then choose CorePass as the passkey provider. If the browser says the devices could not connect, restart the passkey prompt and scan a new code. The browser and operating system handle this nearby connection before Onion Email receives a passkey response.

## Register

1. Choose **Create an account**, then **Register with CorePass**.
2. Create a passkey with CorePass when your browser prompts you.
3. Approve the Core ID request in CorePass. The page waits for the signed response and opens your account when verification finishes.
4. If CorePass shares an email address, the notification form fills it in for you. You can edit it, enter a different address, or choose **Skip for now**. Only **Save email** enables notifications. You can change your choice later in [account settings](/account/settings).

Use a CorePass version that supports Onion Email. Older builds may create the passkey without sending the Core ID response; registration then remains on the waiting screen.

Account recovery uses only your verified Core ID. You cannot access aliases until your Core ID is verified.

## Recover a lost passkey

1. Choose **Recover account** on the login page and start recovery.
2. Scan the QR code with CorePass, or select **Open CorePass** on the same device.
3. Approve the request using the Core ID linked to the account.
4. When the page says **Identity verified**, add a replacement CorePass passkey.

The recovery request expires after five minutes. Existing passkeys are removed after the replacement is registered. If a passkey still works on another device, you can sign in normally instead.
