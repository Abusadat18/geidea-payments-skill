# Saved cards, tokenized payments and MIT

Sources: `https://docs.geidea.net/docs/tokenization.md`, `merchant-initiated-mit.md`, `save-card.md`, `recurring.md`

Two uses of a saved card:
- **CIT** (customer-initiated): returning customer pays with a saved card; they still enter CVV / pass 3DS.
- **MIT** (merchant-initiated, "Unscheduled"): you charge the saved card without the customer present (top-ups, usage billing). Needs an agreement ID set at tokenization time.

The merchant only ever stores a `tokenId` (GUID) — never card data.

## Create a token (first payment, customer present)

Normal HPP session plus `cardOnFile: true`. The first payment must succeed with 3DS. The callback's `order.tokenId` is the token — store it against the customer.

For a token you'll use for **MIT**, also send:

```json
{
  "cardOnFile": true,
  "initiatedBy": "Internet",
  "cofAgreement": { "id": "<your unique agreement id>", "type": "Unscheduled" }
}
```

Store `tokenId` **and** the agreement ID together.

To save a card *without* charging, use Standalone Save Card: `POST {API_BASE}/payment-intent/api/v2/direct/session/saveCard` (signature = `timestamp + publicKey + currency`). Read `https://docs.geidea.net/docs/save-card.md` for the body.

## CIT: pay with a saved card

Create a session as usual and add `"tokenId": "<tokenId>"`. Same session signature. Then `startPayment(sessionId)` as normal.

## MIT: charge without the customer

1. Create a session (server) with:
   ```json
   {
     "amount": 25.00, "currency": "SAR", "timestamp": "…", "merchantReferenceId": "…",
     "signature": "<session signature>",
     "paymentOperation": "Pay",
     "callbackUrl": "https://…/webhooks/geidea",
     "initiatedBy": "Merchant",
     "agreementId": "<same agreement id as tokenization>",
     "agreementType": "Unscheduled",
     "tokenId": "<tokenId>"
   }
   ```
   (Yes — tokenization uses a `cofAgreement` object, while the MIT session uses top-level `agreementId` / `agreementType`. That's how the docs show it.)
2. Pay: `POST {API_BASE}/pgw/api/v2/direct/pay/token`
   ```json
   {
     "sessionid": "<from step 1>",
     "tokenId": "<tokenId>",
     "payWithToken": true,
     "paymentOperation": "Pay",
     "merchantReferenceId": "<your reference>",
     "callbackUrl": "https://…/webhooks/geidea",
     "initiatedBy": "Merchant",
     "agreementId": "<agreement id>",
     "agreementType": "Unscheduled",
     "timestamp": "<same string used in signature>",
     "signature": "<base64 hmac of publicKey + sessionId + timestamp>"
   }
   ```
   The field really is lowercase `sessionid` in both the guide and the API reference. The reference marks `sessionid`, `signature`, `agreementId`, `agreementType`, `initiatedBy`, `tokenId`, `payWithToken` and `timestamp` as required (the guide's shorter sample omits some — send them all).
3. Treat the result like any payment: verify the callback, check response codes, retry policy is yours (don't hammer declined cards).

## Token management

- Retrieve: `GET {API_BASE}/pgw/api/v1/direct/token/{tokenId}`
- Delete: `DELETE {API_BASE}/pgw/api/v1/direct/token/delete/{tokenID}` — call this when the customer removes a card.

## Recurring / subscriptions

Geidea also has scheduled recurring via Subscriptions (`/docs/subscriptions.md`, signature `publicKey + amount + currency + timestamp`) and Recurring Pay by Links. Fetch those pages when needed rather than guessing fields.
