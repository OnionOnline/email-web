---
sidebar_position: 6
---

# Email bounces

## What is an email bounce?

An email bounces when a receiving mail server rejects the message instead of delivering it. The sender usually receives a delivery-status notification that explains why delivery failed.

## Why do emails bounce?

Delivery failures generally fall into two categories:

1. **Hard bounces** are permanent rejections. Common causes include:
   - **Invalid recipient address:** The address does not exist, contains a typo, or has been removed.
   - **Domain problems:** The recipient's domain does not exist or has expired.
   - **Policy rejection:** The receiving server permanently blocks the message or the sending server.

2. **Soft bounces** are temporary delivery failures. Common causes include:
   - **Full mailbox:** The recipient cannot accept new messages.
   - **Message size:** The message exceeds the receiving server's limit.
   - **Temporary server problem:** The receiving server is unavailable.
   - **Spam filtering:** The server temporarily rejects the message because of its content or the sender's reputation.

Read the delivery-status notification before retrying. Retrying may help after a soft bounce, but it will not resolve a permanent failure.

## How Onion Email handles bounces

Onion Email rejects a message when the recipient alias is missing or inactive, when the message does not meet the recipient's encryption or signature policy, or when the gateway cannot process or forward it. The sending server receives a rejection reason with a stable code.

Most policy rejections appear as hard bounces or server rejections. Do not repeatedly retry a message that lacks the required encryption or signature. Correct the problem first, then send it again. See [Error codes](/docs/guide/error-codes) for every supported rejection and its recommended action.
