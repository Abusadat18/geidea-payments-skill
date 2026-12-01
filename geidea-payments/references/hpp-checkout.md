# HPP Checkout (hosted payment page)

Sources: `https://docs.geidea.net/docs/geidea-checkout-v2.md`, `https://docs.geidea.net/reference/create-session-v2-1.md`

## 1. Create session (server)

`POST {API_BASE}/payment-intent/api/v2/direct/session`
Headers: `Authorization: Basic base64(publicKey:apiPassword)`, `Content-Type: application/json`, `Accept: application/json`

### Fields

| Field | Notes |
|---|---|
| `amount` | Required. Number, 2 decimals max. |
| `currency` | Required. ISO 4217: `SAR`, `EGP`, `AED`, `QAR`, `OMR`, `BHD`, `KWD`, `USD`, `GBP`, `EUR` (multi-currency must be enabled by Geidea support). |
| `timestamp` | Required by the guide. Any consistent string, reused in the signature. |
| `signature` | Required. See `signatures.md`. |
| `callbackUrl` | Required by the guide. Public `https://` with valid SSL. |
| `merchantReferenceId` | Your order ID. The API reference says it must be a valid UUID (the guide's examples use other strings) — use a UUID to be safe, and keep it unique per order. |
| `returnUrl` | Where the customer lands afterwards. Required for Tabby. |
| `language` | `en` (default) or `ar`. Required for Tamara. |
| `paymentOperation` | `Pay` (default), `PreAuthorize`, `AuthorizeCapture`. Pre-auth is KSA-only and enabled per merchant. |
| `cardOnFile` | `true` to save the card → `tokenId` arrives in the callback. |
| `tokenId` / `initiatedBy` / `cofAgreement` / `agreementId` / `agreementType` | Saved cards and MIT — see `tokenization-mit.md`. |
| `customer` | `email`, `phoneNumber`, `phoneCountryCode` (e.g. `+966`), `firstName`, `lastName`, `address.billing` / `address.shipping` (`country` as 3-letter code e.g. `SAU`, `city`, `street`, `postalCode`). Tamara needs email, phone, names and addresses; Tabby needs phone. |
| `order.items[]` | `merchantItemId`, `name`, `description`, `categories`, `count`, `price`, `sku`. Also `order.summary`, `order.description`. |
| `appearance` | `merchant.name`, `merchant.logoUrl`, `showEmail`, `showAddress`, `showPhone`, `receiptPage`, `uiMode` (`modal`/`dropin`/`redirection`), `styles.headerColor`, `styles.hppProfile` (`simple`/`compressed`), `styles.hideGeideaLogo`. |
| `paymentOptions`, `hideWallets` | Restrict methods / hide `apple-pay`, `google-pay`, … |
| `metadata.custom` | Free-form string echoed back. |
| `callbackHeaders` | Custom headers Geidea adds to the callback request (format `{"key":"value"}`) — handy for an extra shared-secret header, in addition to (not instead of) signature verification. |

### Minimal request

```json
{
  "amount": 150.00,
  "currency": "SAR",
  "timestamp": "2025/01/15 10:30:00",
  "merchantReferenceId": "4f0c9b1e-0c1a-4a55-9e0e-2f2f3b7d9a10",
  "signature": "<base64 hmac>",
  "callbackUrl": "https://example.com/webhooks/geidea",
  "returnUrl": "https://example.com/checkout/result",
  "language": "en"
}
```

### Response

`responseCode: "000"` on success. Use `session.id`. `session.expiryDate` is ~15 minutes out. Non-`000` → show the `detailedResponseMessage` in logs and fail gracefully.

### Node backend example

```js
const { sessionSignature } = require("./geidea-signature"); // from scripts/

app.post("/api/checkout/session", async (req, res) => {
  const order = await Orders.createPending(req.user, req.body.cart); // amount computed server-side, never from the client
  const timestamp = new Date().toISOString();                       // any format, reused verbatim below
  const body = {
    amount: Number(order.amount.toFixed(2)),
    currency: order.currency,
    timestamp,
    merchantReferenceId: order.id,
    signature: sessionSignature({
      publicKey: process.env.GEIDEA_PUBLIC_KEY,
      apiPassword: process.env.GEIDEA_API_PASSWORD,
      amount: order.amount, currency: order.currency,
      merchantReferenceId: order.id, timestamp,
    }),
    callbackUrl: `${process.env.PUBLIC_URL}/webhooks/geidea`,
    returnUrl: `${process.env.PUBLIC_URL}/checkout/result?order=${order.id}`,
    language: "en",
  };
  const auth = Buffer.from(`${process.env.GEIDEA_PUBLIC_KEY}:${process.env.GEIDEA_API_PASSWORD}`).toString("base64");
  const r = await fetch(`${process.env.GEIDEA_API_BASE}/payment-intent/api/v2/direct/session`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (data.responseCode !== "000") return res.status(502).json({ error: data.detailedResponseMessage });
  res.json({ sessionId: data.session.id });
});
```

The amount comes from the server's own order record — never accept an amount from the browser.

## 2. Load the script (browser)

```html
<script src="https://www.merchant.geidea.net/hpp/geideaCheckout.min.js"></script>   <!-- Egypt -->
<!-- KSA: https://www.ksamerchant.geidea.net/hpp/geideaCheckout.min.js -->
<!-- UAE: https://payments.geidea.ae/hpp/geideaCheckout.min.js -->
```

In SPA frameworks (React/Vue/Next), load it once (e.g. inject a script tag in an effect, or `next/script`), and only call `new GeideaCheckout` after it has loaded and in the browser (not during SSR).

## 3. Start payment

```js
const onSuccess = (d) => showResult("success", d);  // d: responseCode, responseMessage, detailResponseCode, detailResponseMessage, orderId, reference
const onError   = (d) => showResult("error", d);    // bad config or processing error
const onCancel  = (d) => showResult("cancel", d);   // user cancelled or timed out

async function pay() {
  const { sessionId } = await fetch("/api/checkout/session", { method: "POST", body: JSON.stringify({ cart }) }).then(r => r.json());
  const payment = new GeideaCheckout(onSuccess, onError, onCancel);
  payment.startPayment(sessionId); // must be triggered from a user action (click)
}
```

Display modes:
- **Popup / modal** (default, recommended): `startPayment(sessionId)`.
- **Drop-in**: `startPayment(sessionId, null, "checkout-tag")` with `<div id="checkout-tag"></div>` on the page.
- **Redirection**: the docs show (KSA) `window.open("https://www.ksamerchant.geidea.net/hpp/checkout/?" + sessionId, "_blank")`. Other regions' redirect URLs are not documented on that page — confirm before using.

`showResult` should update UI and then ask *your* backend for the order status (which is set by the verified callback). Do not mark orders paid from here.

## 4. Callback

See `callbacks.md`.
