# Direct API (merchant-hosted card form)

Sources: `https://docs.geidea.net/docs/pg-direct-api.md`, `initiate-authentication-v-2.md`, `authenticate-payer-v2.md`, `pay-v2.md`

**Only for PCI DSS–compliant merchants** — the merchant's systems touch raw card numbers. If the user isn't sure they're compliant, recommend HPP Checkout instead (Geidea handles card data and 3DS there). Geidea also notes Direct API takes "a sizeable additional effort". All calls are server-to-server; never call these from the browser.

## Flow

1. **Create session** — same as HPP: `POST /payment-intent/api/v2/direct/session` (with session signature).
2. **Initiate authentication** — `POST {API_BASE}/pgw/api/v6/direct/authenticate/initiate`
   ```json
   {
     "sessionId": "…",
     "cardNumber": "5123450000000008",
     "paymentOperation": "Pay",
     "source": "DirectAPI",
     "ReturnUrl": "https://example.com/3ds-return",
     "callbackUrl": "https://example.com/webhooks/geidea",
     "cardOnFile": false,
     "deviceIdentification": { "providerDeviceId": "…", "language": "en", "userAgent": "<browser UA>" }
   }
   ```
   Response gives `orderId`, `threeDSecureId` and `redirectHtml`. Render `redirectHtml` hidden in the page (it runs the 3DS method iframe).
3. **Authenticate payer** — `POST {API_BASE}/pgw/api/v6/direct/authenticate/payer`
   ```json
   {
     "sessionId": "…", "orderId": "<from step 2>", "source": "DirectAPI",
     "paymentMethod": { "cardholderName": "…", "cardNumber": "…", "cvv": "…", "expiryDate": { "month": "01", "year": "39" } },
     "deviceIdentification": { "providerDeviceId": "…", "language": "en", "userAgent": "…" },
     "timeZone": -180
   }
   ```
   If the response contains `htmlBodyContent`, execute it in the browser (modal/iframe) so the customer completes the 3DS challenge; frictionless cards skip this.
4. **Pay** — `POST {API_BASE}/pgw/api/v2/direct/pay`
   ```json
   {
     "sessionId": "…", "orderId": "…", "threeDSecureId": "…",
     "paymentOperation": "Pay", "source": "DirectAPI",
     "paymentMethod": { "cardholderName": "…", "cardNumber": "…", "cvv": "…", "expiryDate": { "month": 1, "year": 39 } },
     "ReturnUrl": "https://example.com/3ds-return"
   }
   ```
   The Pay response carries a `signature` — verify it like a callback (`callbacks.md`).
5. **Callback** — verify as in `callbacks.md`.

## Rules

- Never log, persist or echo `cardNumber`/`cvv`; mask in any error output. Don't store CVV at all.
- Use `source: "MobileApp"` from mobile backends (docs show both values).
- For anything beyond the happy path (Apple Pay Direct API, partial fields, error codes), fetch the reference pages: `reference/initiate-authentication-v2.md`, `reference/authenticate-payer-v-2.md`, `reference/pay-v-2.md`.
