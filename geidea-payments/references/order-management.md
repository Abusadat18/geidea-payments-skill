# Refund, void, capture, cancel, fetch

All server-to-server with Basic auth (`publicKey:apiPassword`) against the region's `API_BASE`.
Sources: `https://docs.geidea.net/docs/overview-1.md`, `refund-2.md`, `void-1.md`, and the `reference/*` pages named below.

These operations move or release money. When an agent is *running* them (not just writing code for them), use sandbox credentials and get the user's explicit go-ahead for each live refund/void/capture.

## Which one?

| Situation | Operation | Availability |
|---|---|---|
| Paid/captured, customer wants money back (full or partial) | **Refund** | All regions |
| Pre-authorized, not captured, cancel the hold | **Void** | KSA only, enabled per merchant |
| Pre-authorized, now charge it (full/partial, multiple allowed) | **Capture** | KSA only, enabled per merchant |
| Order created but not completed | **Cancel order** | See reference |

Refunds can only run on `Paid` or `Captured` orders. Void only on `Authorized`. Uncaptured authorizations auto-void after 28 days (most issuers release the hold after ~7).

## Refund

`POST {API_BASE}/pgw/api/v2/direct/refund` — reference: `reference/refund-1-1.md`

```json
{
  "orderId": "<Geidea orderId GUID>",
  "refundAmount": 50.00,
  "timestamp": "2025/01/15 11:00:00",
  "callbackUrl": "https://example.com/webhooks/geidea",
  "signature": "<base64 hmac of timestamp + publicKey + refundAmount(2dp) + orderId>"
}
```

The API reference lists `orderId`, `signature`, `refundAmount`, `timestamp` and `callbackUrl` as required. `refundAmount` > 0.01, max 2 decimals, and not more than the remaining refundable amount. Response `order.detailedStatus` becomes `Refunded` or `PartiallyRefunded`. Track refunded totals on your side to block over-refunds before calling the API. Funds reach the customer in ~5–10 days.

## Void

`POST {API_BASE}/pgw/api/v3/direct/void` — body `{ "orderId": "…", "callbackUrl": "…" }`

## Capture

`POST {API_BASE}/pgw/api/v1/direct/capture` — body `{ "orderId": "…", "captureAmount": 100.00, "callbackUrl": "…" }` (can't exceed the authorized amount).

## Cancel order

`POST {API_BASE}/pgw/api/v1/direct/cancel` — body `{ "orderId": "…", "reason": "…" }`

## Fetch

- By Geidea order ID: `GET {API_BASE}/pgw/api/v1/direct/order/{orderId}`
- By your reference: `GET {API_BASE}/pgw/api/v1/direct/order?MerchantReferenceId={merchantReferenceId}`
- Search/list: see `https://docs.geidea.net/reference/fetch-or-search-all-transactions-1.md`

Fetching is the right way to reconcile when a callback was missed, and a good final check before fulfilment of high-value orders.

Void, capture and cancel bodies above are from the API reference schemas; if the live reference adds a `signature`/`timestamp` requirement, follow it.
