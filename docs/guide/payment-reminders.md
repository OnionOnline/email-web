---
title: Payment reminders and alias deletion
sidebar_position: 3.6
---

## Payment reminders and alias deletion

The alias forwarding destination receives expiry notices through the portal Worker’s email sending binding. A separate account notification email is optional and can be managed in [account settings](/account/settings).

The portal checks deadlines **hourly**. It emails the forwarding destination about one day before expiry, at expiry, and once per day while the alias is unpaid. At expiry, delivery pauses immediately. The alias remains recoverable for **seven days of grace**, followed by **seven days of final retention**. Renew during either period to resume delivery. After 14 unpaid days, scheduled cleanup permanently deletes the alias. A sender list used only by that alias is also deleted, with all addresses and patterns inside it. Lists still used by another alias remain. Sponsored aliases are exempt.

These emails are reminders, not a guarantee of delivery. Keep your forwarding destination current. A recurring CorePay payment must be canceled with its provider separately if you no longer want it.
