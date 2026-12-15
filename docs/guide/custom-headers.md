---
sidebar_position: 3
---

# Email headers

The [Core ID Email Verification](/docs/guide/coreid-email-verification) protocol uses `X-Coreid` and `X-Coreid-Proof`. The gateway accepts a valid Core ID address and forwards both headers, but **does not verify the proof**. A recipient client must check it. An invalid Core ID address, or a proof without a Core ID, is rejected.
