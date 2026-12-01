# Callbacks (webhooks)

Geidea POSTs the final order to the `callbackUrl` you set when creating the session (and to the `callbackUrl` of refund / capture / void / MIT requests). This is the only trustworthy "payment succeeded" signal — the browser-side `onSuccess` is not.

Source: `https://docs.geidea.net/docs/sample-callback-responses.md`, `card-type-transactions.md`.

## Payload shape (abridged)

```json
{
  "order": {
    "orderId": "8473d501-35e0-46ca-f36f-08dbcbcad032",
    "amount": 100,
    "totalAmount": 100,
    "currency": "EGP",
    "status": "Success",
    "detailedStatus": "Paid",
    "merchantPublicKey": "…",
    "merchantReferenceId": "your-order-id",
    "cardOnFile": false,
    "tokenId": null,
    "agreementId": null,
    "isTest": true,
    "transactions": [
      { "type": "Authentication", "status": "Success", "codes": { "responseCode": "000", "detailedResponseCode": "000", "…": "…" } },
      { "type": "Pay", "status": "Success", "codes": { "responseCode": "000", "responseMessage": "Success", "detailedResponseCode": "000", "detailedResponseMessage": "The operation was successful" } }
    ]
  },
  "signature": "base64…",
  "timeStamp": "03/06/2024 08:21:27"
}
```

Note the casing: the callback uses `timeStamp` at the top level.

## Behaviour worth knowing

- While the customer is still in the flow (entered card, at 3DS, retrying another method) the order is `InProgress` and **no callback is sent**. Authentication failures alone don't produce a callback.
- If the customer closes the payment page you get a callback with detailed message "Transaction Cancelled By User".
- Once the order finishes, one callback carries the **whole attempt history** in `order.transactions` (e.g. cancelled 3DS, rejected auth, then success). Decide on the order-level result, not on the first transaction you see.
- Saved-card flows: `order.tokenId` (and `agreementId` for MIT) arrive here — persist them against the customer.
- Expect retries/duplicates; make the handler idempotent.

## Verification recipe

1. Read the **raw** JSON body. Respond fast (do heavy work async).
2. Recompute the signature:
   `publicKey + amount(2dp) + currency + orderId + status + merchantReferenceId + timeStamp`, HMAC-SHA256 with the API password, base64. Values come from `order.*` and the top-level `timeStamp`. Compare with `crypto.timingSafeEqual` / `hmac.compare_digest`. (See the "Known uncertainty" note in `signatures.md` — confirm amount formatting and which status field on your first sandbox callback.)
3. Look up your order by `order.merchantReferenceId`. Reject if unknown.
4. Check `order.amount` and `order.currency` equal what *you* stored — never trust the callback's amount alone.
5. Treat as paid only if the response codes say success: `responseCode == "000"`, `responseMessage == "Success"`, `detailedResponseCode == "000"`, `detailedResponseMessage == "The operation was successful"` (Geidea's own guidance), together with `order.status == "Success"` and a successful `Pay` (or `Authorize`/`Capture`) transaction.
6. Update state idempotently (e.g. only transition `pending → paid`; ignore repeats). Store `orderId`.
7. Optional belt-and-braces: `GET {API_BASE}/pgw/api/v1/direct/order/{orderId}` with Basic auth and compare.
8. Return 2xx.

## Express example

```js
app.post("/webhooks/geidea", express.json(), async (req, res) => {
  const { order, signature, timeStamp } = req.body ?? {};
  if (!order || !signature) return res.sendStatus(400);

  const ok = verifyCallbackSignature({
    publicKey: process.env.GEIDEA_PUBLIC_KEY,
    apiPassword: process.env.GEIDEA_API_PASSWORD,
    order, timeStamp, signature,
  });
  if (!ok) return res.sendStatus(401);

  const local = await Orders.findById(order.merchantReferenceId);
  if (!local) return res.sendStatus(404);
  if (Number(order.amount).toFixed(2) !== Number(local.amount).toFixed(2) || order.currency !== local.currency) {
    log.warn("geidea amount/currency mismatch", order.orderId);
    return res.sendStatus(400);
  }

  const pay = (order.transactions ?? []).find(t => t.type === "Pay" && t.status === "Success");
  const paid = order.status === "Success" && pay?.codes?.responseCode === "000" && pay?.codes?.detailedResponseCode === "000";

  await Orders.markIfPending(local.id, paid ? "paid" : "failed", { geideaOrderId: order.orderId, tokenId: order.tokenId });
  res.sendStatus(200);
});
```

`verifyCallbackSignature` is in `scripts/geidea-signature.js`.

## Local development

`callbackUrl` must be public HTTPS with a valid certificate. Use a tunnel (`ngrok http 3000`, `cloudflared tunnel`) or a request bin to inspect payloads first. Callbacks for test accounts carry `isTest: true`.
