---
title: Payment reminders and alias deletion
sidebar_position: 3.6
---

# Payment reminders and alias deletion

After registration, add an email address for account notifications. You can change or remove it in [account settings](/account/settings). If you skip or remove it, you may miss payment notices. The notification address is separate from the private destination of any alias.

The portal checks payment deadlines **hourly** and sends messages through its email sending binding when you have chosen a notification address:

- When a subscription enters a payment grace period, it sends a grace notice during the next hourly check.
- About **one day before** an alias stops forwarding, it sends an access expiry reminder.
- About **one day before** permanent deletion, it sends a final deletion reminder.

A failed Stripe renewal can keep a previously paid alias active for **five days** after its paid period ends. Other unpaid aliases are retained for five days after expiry or creation before deletion, but do not continue forwarding after their paid period. Once the relevant deadline passes, the scheduled cleanup removes the unpaid alias. A sender list used only by that alias is also deleted, with all addresses and patterns inside it. Lists still used by another alias remain. If no aliases remain, all sender lists in that account are removed. Deletion cannot be undone.

These emails are reminders, not a guarantee of delivery. Keep your payment status and notification address current in your account.
