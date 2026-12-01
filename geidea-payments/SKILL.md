---
name: geidea-payments
description: Integrate Geidea payment gateway (KSA, UAE, Egypt) correctly — HPP checkout sessions, request signatures, webhook/callback verification, Direct API with 3DS, tokenization and merchant-initiated (MIT) payments, refunds, voids, captures, order lookup, and sandbox test cards. Use this whenever code touches Geidea, geideaCheckout.min.js, GeideaCheckout, api.merchant.geidea.net, api.ksamerchant.geidea.net or api.geidea.ae, or the user asks to add card payments, a checkout, a payment webhook, saved cards, or refunds in a project that uses Geidea — even if they don't say "Geidea" in that message.
license: MIT
metadata:
  version: "0.1.0"
  status: community, unofficial — not maintained or endorsed by Geidea
  source: https://docs.geidea.net/llms.txt
---

# Geidea Payments

Geidea is a MENA payment gateway (Saudi Arabia, UAE, Egypt). This skill captures how to integrate it so the money flow is correct and secure. Geidea's docs are long and spread across many pages; the things agents most often get wrong are collected here, with pointers to the reference files for detail.

When something here conflicts with the live docs, the live docs win — fetch the page (append `.md` to any `docs.geidea.net` URL to get markdown; the index is `https://docs.geidea.net/llms.txt`) and tell the user what changed.

## First, pin down three things

Ask or infer these before writing code, because they change endpoints and what's allowed:

1. **Region** — decides every host. Never mix hosts across regions.

   | Region | API base | HPP script |
   |---|---|---|
   | Egypt | `https://api.merchant.geidea.net` | `https://www.merchant.geidea.net/hpp/geideaCheckout.min.js` |
   | KSA | `https://api.ksamerchant.geidea.net` | `https://www.ksamerchant.geidea.net/hpp/geideaCheckout.min.js` |
   | UAE | `https://api.geidea.ae` | `https://payments.geidea.ae/hpp/geideaCheckout.min.js` |

   Put the base URL in config (e.g. `GEIDEA_API_BASE`), not scattered literals.

2. **Integration mode**
   - **HPP Checkout** (hosted page / popup / embedded iframe) — the default. Geidea collects the card, handles 3DS, and the merchant doesn't need PCI DSS certification. Pick this unless the user has a reason not to.
   - **Direct API** — the merchant collects card data itself. Geidea's docs say this **requires the merchant to be PCI DSS compliant**. If the user asks for it, confirm they are; otherwise steer them to HPP. See `references/direct-api.md`.
   - Mobile apps → Geidea's native SDKs (Android, iOS, React Native, Flutter); the backend parts here (session creation, callbacks, signatures) still apply.

3. **Which operations** — one-off pay, saved cards / tokenization, merchant-initiated charges, refunds, pre-auth + capture, void. Note: per the docs, **pre-authorization/capture and void are KSA-only and enabled per merchant on request**. Don't build them for Egypt/UAE without the user confirming Geidea enabled them.

## Non-negotiables

These are what separates a working integration from one that loses money or leaks keys:

- **Credentials stay on the server.** Auth is HTTP Basic: username = Merchant Public Key, password = API Password. The API password is a secret. Every Geidea API call is server-to-server; the browser/app only ever gets a `sessionId`. Load both from env vars / a secret store — never hardcode, never commit, never send to the client.
- **Sign every request that takes a `signature`.** HMAC-SHA256 keyed with the API password, base64-encoded. Each endpoint concatenates *different fields in a different order*. Use `scripts/geidea-signature.js` or `.py` or copy from `references/signatures.md` — don't improvise the field order.
- **Amounts are formatted with exactly 2 decimals** when building the signature string (`19.9` → `"19.90"`). Use decimal-safe formatting, not float string conversion.
- **Use the same `timestamp` string in the body and in the signature.** The format itself is flexible (docs show `2024/02/21 05:16:48` and `2/21/2024 5:16:48 AM`), but the bytes must match exactly.
- **Fulfil orders from the server, never from the browser.** The HPP `onSuccess` JS callback is a UX signal only — anyone can fake it. Mark an order paid only after the **server-side callback** passes verification (or after fetching the order from Geidea server-side). See `references/callbacks.md`.
- **Verify callbacks fully**: recompute the signature, compare in constant time, then check that `amount` and `currency` match *your* stored order, that `merchantReferenceId` maps to an order you created, and that `responseCode == "000"` and `detailedResponseCode == "000"`. Handle duplicates idempotently.
- **`callbackUrl` must be public HTTPS** with a valid certificate. For local dev, use a tunnel (ngrok, cloudflared) or a request-bin; `localhost` will not receive callbacks.
- **Test with test credentials and test cards** (`references/test-cards.md`). Never put real card numbers in code, logs, fixtures or chat.

## Standard flow: HPP Checkout

1. **Backend creates a session** — `POST {API_BASE}/payment-intent/api/v2/direct/session` with Basic auth. Required: `amount`, `currency`, `timestamp`, `signature`, `callbackUrl`. Strongly recommended: `merchantReferenceId` (your order ID — makes callbacks traceable and the order look-up-able). Optional: `returnUrl`, `language` (`en`/`ar`), `customer`, `order.items`, `paymentOperation` (defaults to `Pay`), `cardOnFile`.
   Signature: `HMAC_SHA256(apiPassword, publicKey + amount(2dp) + currency + merchantReferenceId + timestamp)` → base64. If `merchantReferenceId` is omitted, it contributes an empty string.
2. **Return only `session.id` to the frontend.** Sessions expire after **15 minutes** — create the session when the user clicks pay, not on page load.
3. **Frontend loads the region's `geideaCheckout.min.js`** and runs:
   ```js
   const payment = new GeideaCheckout(onSuccess, onError, onCancel);
   payment.startPayment(sessionId);                     // popup (recommended)
   // payment.startPayment(sessionId, null, "checkout-tag"); // embedded into <div id="checkout-tag">
   ```
   The three JS callbacks get `{ responseCode, responseMessage, detailResponseCode, detailResponseMessage, orderId, reference }` — note `detail…` here, but `detailed…` in the server callback. Use them to show UI and maybe poll your backend — not to mark the order paid.
4. **Backend receives the callback** at `callbackUrl`, verifies it, updates the order. Optionally confirm with `GET {API_BASE}/pgw/api/v1/direct/order/{orderId}`.

Full request/response shapes, BNPL-specific required fields (Tamara/Tabby), and the redirect mode: `references/hpp-checkout.md`.

## Where to look next

| Task | Read |
|---|---|
| Any signature (session, callback, refund, MIT, save card) | `references/signatures.md`, `scripts/` |
| Handling the webhook/callback | `references/callbacks.md` |
| HPP details, display modes, customer/order fields | `references/hpp-checkout.md` |
| Saved cards, pay with token, MIT/unscheduled charges | `references/tokenization-mit.md` |
| Refund, void, capture, cancel, fetch order | `references/order-management.md` |
| Direct API (own card form, 3DS steps) | `references/direct-api.md` |
| Test cards, simulated failures, response codes | `references/test-cards.md` |

Anything not covered (Pay by Link, Apple/Google Pay, Meeza QR, subscriptions, BNPL, installments, plugins, mobile SDKs): fetch the relevant page from `https://docs.geidea.net/llms.txt` rather than guessing field names.

## Checklist before calling an integration done

- [ ] Region base URL and script URL match, and come from config
- [ ] Public key + API password only on the server, loaded from env/secrets
- [ ] Signature built with the endpoint's exact field order, amount to 2dp, same timestamp as the body
- [ ] Frontend receives only `sessionId`; fulfilment happens on the verified server callback
- [ ] Callback: signature verified (constant-time), amount/currency/reference checked against DB, idempotent
- [ ] `callbackUrl` is public HTTPS
- [ ] Tested success, decline, 3DS failure and cancel with test cards; checked results in the merchant portal
- [ ] Refund/void/capture only where the region and account support it
