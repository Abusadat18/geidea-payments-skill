# Test cards and response codes

Source: `https://docs.geidea.net/docs/test-cards.md`, `api-response-codes-and-messages.md`

Use test-account credentials (from the merchant portal → Payment Gateway → Gateway Settings, or from Geidea's enablement team). There's also a public test page: `https://www.merchant.geidea.net/testpage`. Test callbacks carry `isTest: true`.

## Cards

| Brand | Scenario | Number | responseCode |
|---|---|---|---|
| Mastercard | 3DS2 challenge | 5123450000000008, 5555555555554444 | 000 |
| Mastercard | 3DS2 frictionless | 5123456789012346 | 000 |
| Mastercard | Not enrolled → 3DS fails | 5111111111111118, 2223000000000023 | 300 (detailed 001) |
| Visa | 3DS2 challenge | 4440000009900010 | 000 |
| Visa | 3DS2 frictionless | 4440000042200014 | 000 |
| Visa | Not enrolled → 3DS fails | 4012000033330026 | 300 (detailed 001) |
| Mada | 3DS2 challenge | 5588480000000003 | 000 |
| Mada | 3DS2 frictionless | 4464040000000007 | 000 |
| Amex | 3DS2 challenge | 340000099900051 | 000 |
| Amex | 3DS2 frictionless | 340353278080900 | 000 |

## Simulate outcomes with the expiry date

| Expiry | Result |
|---|---|
| 01/39 or 01/35 | The operation was successful |
| 05/39 | Transaction declined - please contact your bank |
| 04/27 | Transaction failed - expired card |
| 08/28 | Provider connection timed out |
| 02/37 | Unspecified failure from the provider |
| 05/37 | Unknown provider error |

## CVV

| CVV | Amex CVV | Result |
|---|---|---|
| 100 | 1000 | MATCH |
| 101 | 1010 | NOT_PROCESSED |
| 102 | 1020 | NO_MATCH |

## Minimum test matrix before go-live

Success (challenge + frictionless), decline (05/39), 3DS failure (not-enrolled card), timeout (08/28), user cancel (close the HPP), duplicate callback delivery, partial refund, and an amount-mismatch callback (tamper a captured payload locally to confirm your handler rejects it).

## Response codes

`000` / `000` = success. Anything else is not paid. The full table is long — fetch `https://docs.geidea.net/docs/api-response-codes-and-messages.md` and look up the specific `responseCode` + `detailedResponseCode` pair when handling or explaining an error, rather than guessing its meaning.
