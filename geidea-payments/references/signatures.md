# Geidea signatures

All Geidea signatures use the same primitive:

```
signature = base64( HMAC_SHA256( key = API_PASSWORD, message = concat(fields...) ) )
```

- Plain concatenation, **no separators**.
- UTF-8 bytes. Raw HMAC bytes are base64-encoded (not hex, not base64 of the hex string).
- Amounts are rendered with exactly 2 decimals (`100` → `"100.00"`). Use decimal-safe formatting (`toFixed(2)` on a value that is already a correct decimal, `Decimal.quantize`, `number_format($x, 2, '.', '')`, `ToString("F2", InvariantCulture)`).
- A missing/null optional field (e.g. `merchantReferenceId`) contributes an empty string.
- The `timestamp` in the signature must be byte-for-byte the value sent in the body.

The **field order differs per endpoint** — this is the most common source of `invalid signature` errors.

| Operation | Endpoint | Concatenation order |
|---|---|---|
| Create session (HPP, tokenized pay, MIT session, wallets) | `POST /payment-intent/api/v2/direct/session` | `publicKey + amount + currency + merchantReferenceId + timestamp` |
| Callback / Pay response (verify) | received at your `callbackUrl` | `publicKey + amount + currency + orderId + status + merchantReferenceId + timeStamp` |
| Refund | `POST /pgw/api/v2/direct/refund` | `timestamp + publicKey + refundAmount + orderId` |
| Pay with token (MIT) | `POST /pgw/api/v2/direct/pay/token` | `publicKey + sessionId + timestamp` |
| Standalone save card | `POST /payment-intent/api/v2/direct/session/saveCard` | `timestamp + publicKey + currency` |
| Create subscription | see docs `subscriptions.md` | `publicKey + amount + currency + timestamp` |

Source pages: `geidea-checkout-v2`, `sample-callback-responses`, `refund-2`, `merchant-initiated-mit`, `save-card`, `subscriptions` (all under `https://docs.geidea.net/docs/<page>.md`).

## Reference implementations

The bundled `scripts/geidea-signature.js` (Node, no dependencies) and `scripts/geidea_signature.py` (Python stdlib) implement every row above and a constant-time callback verifier. Copy the function you need into the project, or port it — they are short on purpose.

### Node / TypeScript

```js
const crypto = require("crypto");

const fmt = (amount) => Number(amount).toFixed(2); // pass amounts you already store as exact decimals
const sign = (apiPassword, ...parts) =>
  crypto.createHmac("sha256", apiPassword).update(parts.map(p => p ?? "").join(""), "utf8").digest("base64");

const sessionSignature = ({ publicKey, apiPassword, amount, currency, merchantReferenceId, timestamp }) =>
  sign(apiPassword, publicKey, fmt(amount), currency, merchantReferenceId, timestamp);
```

### PHP (from Geidea's docs)

```php
function generateSignature($merchantPublicKey, $orderAmount, $orderCurrency, $orderMerchantReferenceId, $apiPassword, $timestamp) {
    $amountStr = number_format($orderAmount, 2, '.', '');
    $data = "{$merchantPublicKey}{$amountStr}{$orderCurrency}{$orderMerchantReferenceId}{$timestamp}";
    return base64_encode(hash_hmac('sha256', $data, $apiPassword, true));
}
```

### Python

```python
import base64, hashlib, hmac
from decimal import Decimal, ROUND_HALF_UP

def fmt(amount) -> str:
    return str(Decimal(str(amount)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))

def sign(api_password: str, *parts) -> str:
    msg = "".join("" if p is None else str(p) for p in parts)
    return base64.b64encode(hmac.new(api_password.encode(), msg.encode(), hashlib.sha256).digest()).decode()
```

### C# (from Geidea's docs)

```csharp
var amountStr = orderAmount.ToString("F2", CultureInfo.InvariantCulture);
var data = $"{merchantPublicKey}{amountStr}{orderCurrency}{orderMerchantReferenceId}{timeStamp}";
using var h = new HMACSHA256(Encoding.UTF8.GetBytes(apiPassword));
return Convert.ToBase64String(h.ComputeHash(Encoding.UTF8.GetBytes(data)));
```

## Known uncertainty — confirm once against your sandbox

The worked example signatures printed in Geidea's docs do not reproduce from the inputs shown next to them (they appear to be illustrative), so the algorithm above is the *documented* one and has not been checked against a live response by the skill author. For callbacks the docs also don't say which formatting the amount uses or whether `status` means `order.status` (e.g. `Success`) or `order.detailedStatus` (e.g. `Paid`).

So on the first real sandbox callback: log the raw body, run the verifier, and if it fails try the alternatives (`detailedStatus`; amount without 2dp). Lock in whichever matches and leave a comment saying it was confirmed. Do not ship a verifier that silently accepts several variants in production — pick one.

## Debugging `invalid signature`

1. Print the exact concatenated string (never the password) and compare field order with the table.
2. Check the amount string — `"10"` vs `"10.00"`, locale decimal commas, float artefacts like `"10.000000001"`.
3. Check the timestamp in the body is the identical string used in the signature (no re-formatting, no timezone conversion between the two).
4. Check you are using the API **password** as the HMAC key, not the public key, and the credentials belong to the region whose host you are calling.
5. Check `merchantReferenceId` is the same value (or empty in both places).
