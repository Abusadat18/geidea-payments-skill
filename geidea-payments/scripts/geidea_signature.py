"""Geidea signature helpers — Python 3 stdlib only.

Community, unofficial. Algorithm per https://docs.geidea.net (see references/signatures.md).

    from geidea_signature import session_signature, verify_callback_signature
"""
from __future__ import annotations

import base64
import hashlib
import hmac
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, Mapping


def format_amount(amount: Any) -> str:
    """Exactly 2 decimals, decimal-safe."""
    return str(Decimal(str(amount)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def _sign(api_password: str, *parts: Any) -> str:
    if not api_password:
        raise ValueError("api_password is required")
    msg = "".join("" if p is None else str(p) for p in parts)
    digest = hmac.new(api_password.encode("utf-8"), msg.encode("utf-8"), hashlib.sha256).digest()
    return base64.b64encode(digest).decode("ascii")


def session_signature(public_key, api_password, amount, currency, merchant_reference_id, timestamp) -> str:
    """Create Session: publicKey + amount + currency + merchantReferenceId + timestamp"""
    return _sign(api_password, public_key, format_amount(amount), currency, merchant_reference_id, timestamp)


def refund_signature(public_key, api_password, refund_amount, order_id, timestamp) -> str:
    """Refund: timestamp + publicKey + refundAmount + orderId"""
    return _sign(api_password, timestamp, public_key, format_amount(refund_amount), order_id)


def mit_signature(public_key, api_password, session_id, timestamp) -> str:
    """Pay with token (MIT): publicKey + sessionId + timestamp"""
    return _sign(api_password, public_key, session_id, timestamp)


def save_card_signature(public_key, api_password, currency, timestamp) -> str:
    """Standalone save card: timestamp + publicKey + currency"""
    return _sign(api_password, timestamp, public_key, currency)


def subscription_signature(public_key, api_password, amount, currency, timestamp) -> str:
    """Create subscription: publicKey + amount + currency + timestamp"""
    return _sign(api_password, public_key, format_amount(amount), currency, timestamp)


def callback_signature(public_key, api_password, order: Mapping[str, Any], time_stamp, status_field: str = "status") -> str:
    """publicKey + amount + currency + orderId + status + merchantReferenceId + timeStamp.
    Confirm status_field / amount format on your first sandbox callback."""
    return _sign(
        api_password,
        public_key,
        format_amount(order.get("amount")),
        order.get("currency"),
        order.get("orderId"),
        order.get(status_field),
        order.get("merchantReferenceId"),
        time_stamp,
    )


def verify_callback_signature(public_key, api_password, body: Mapping[str, Any], status_field: str = "status") -> bool:
    """Constant-time check of a callback body {"order": ..., "signature": ..., "timeStamp": ...}."""
    order, sig = body.get("order"), body.get("signature")
    if not order or not sig:
        return False
    expected = callback_signature(public_key, api_password, order, body.get("timeStamp"), status_field)
    return hmac.compare_digest(expected, sig)


def basic_auth(public_key: str, api_password: str) -> str:
    return "Basic " + base64.b64encode(f"{public_key}:{api_password}".encode()).decode()
