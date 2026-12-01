// Geidea signature helpers — Node.js, no dependencies.
// Community, unofficial. Algorithm per https://docs.geidea.net (see references/signatures.md).
//
// Use as a module:   const g = require("./geidea-signature");
// Or from the CLI:   node geidea-signature.js session --publicKey .. --amount 10 --currency SAR --merchantReferenceId abc --timestamp "2025/01/15 10:30:00"
//                    (API password is read from GEIDEA_API_PASSWORD, never from argv)

"use strict";
const crypto = require("crypto");

/** Format an amount with exactly 2 decimals. Pass amounts that are already exact decimals (e.g. from your DB). */
function formatAmount(amount) {
  if (typeof amount === "string" && /^\d+(\.\d{1,2})?$/.test(amount.trim())) {
    const [i, f = ""] = amount.trim().split(".");
    return `${i}.${(f + "00").slice(0, 2)}`;
  }
  const n = Number(amount);
  if (!Number.isFinite(n)) throw new Error(`Invalid amount: ${amount}`);
  return (Math.round(n * 100) / 100).toFixed(2);
}

function hmacBase64(apiPassword, parts) {
  if (!apiPassword) throw new Error("apiPassword is required");
  const message = parts.map((p) => (p === null || p === undefined ? "" : String(p))).join("");
  return crypto.createHmac("sha256", apiPassword).update(message, "utf8").digest("base64");
}

/** Create Session: publicKey + amount + currency + merchantReferenceId + timestamp */
function sessionSignature({ publicKey, apiPassword, amount, currency, merchantReferenceId, timestamp }) {
  return hmacBase64(apiPassword, [publicKey, formatAmount(amount), currency, merchantReferenceId, timestamp]);
}

/** Refund: timestamp + publicKey + refundAmount + orderId */
function refundSignature({ publicKey, apiPassword, refundAmount, orderId, timestamp }) {
  return hmacBase64(apiPassword, [timestamp, publicKey, formatAmount(refundAmount), orderId]);
}

/** Pay with token (MIT): publicKey + sessionId + timestamp */
function mitSignature({ publicKey, apiPassword, sessionId, timestamp }) {
  return hmacBase64(apiPassword, [publicKey, sessionId, timestamp]);
}

/** Standalone save card: timestamp + publicKey + currency */
function saveCardSignature({ publicKey, apiPassword, currency, timestamp }) {
  return hmacBase64(apiPassword, [timestamp, publicKey, currency]);
}

/** Create subscription: publicKey + amount + currency + timestamp */
function subscriptionSignature({ publicKey, apiPassword, amount, currency, timestamp }) {
  return hmacBase64(apiPassword, [publicKey, formatAmount(amount), currency, timestamp]);
}

/**
 * Expected callback / Pay-response signature:
 * publicKey + amount + currency + orderId + status + merchantReferenceId + timeStamp
 * statusField defaults to "status"; confirm on your first sandbox callback (see references/signatures.md).
 */
function callbackSignature({ publicKey, apiPassword, order, timeStamp, statusField = "status" }) {
  return hmacBase64(apiPassword, [
    publicKey,
    formatAmount(order.amount),
    order.currency,
    order.orderId,
    order[statusField],
    order.merchantReferenceId,
    timeStamp,
  ]);
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a ?? ""), "utf8");
  const bb = Buffer.from(String(b ?? ""), "utf8");
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

/** Constant-time verification of a callback body ({ order, signature, timeStamp }). */
function verifyCallbackSignature({ publicKey, apiPassword, order, timeStamp, signature, statusField }) {
  if (!order || !signature) return false;
  return safeEqual(callbackSignature({ publicKey, apiPassword, order, timeStamp, statusField }), signature);
}

/** HTTP Basic auth header value for Geidea APIs. */
function basicAuth(publicKey, apiPassword) {
  return "Basic " + Buffer.from(`${publicKey}:${apiPassword}`, "utf8").toString("base64");
}

module.exports = {
  formatAmount,
  sessionSignature,
  refundSignature,
  mitSignature,
  saveCardSignature,
  subscriptionSignature,
  callbackSignature,
  verifyCallbackSignature,
  basicAuth,
};

// ---- CLI ----
if (require.main === module) {
  const [kind, ...rest] = process.argv.slice(2);
  const args = {};
  for (let i = 0; i < rest.length; i += 2) args[rest[i].replace(/^--/, "")] = rest[i + 1];
  args.apiPassword = process.env.GEIDEA_API_PASSWORD;
  args.publicKey = args.publicKey || process.env.GEIDEA_PUBLIC_KEY;
  const fns = { session: sessionSignature, refund: refundSignature, mit: mitSignature, savecard: saveCardSignature, subscription: subscriptionSignature };
  if (kind === "callback") {
    const body = JSON.parse(require("fs").readFileSync(args.file || 0, "utf8"));
    const ok = verifyCallbackSignature({ ...args, order: body.order, timeStamp: body.timeStamp, signature: body.signature });
    console.log(ok ? "VALID" : "INVALID");
    process.exit(ok ? 0 : 1);
  } else if (fns[kind]) {
    console.log(fns[kind](args));
  } else {
    console.error("usage: GEIDEA_API_PASSWORD=... node geidea-signature.js <session|refund|mit|savecard|subscription|callback> --field value ...");
    process.exit(2);
  }
}
