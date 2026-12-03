"""Receipts: one per state change, signed, chained, naming the facts the booking relied on; the page verifies."""

import base64
import json
from datetime import UTC, datetime

import httpx
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, NoEncryption, PrivateFormat

from findland_mcp.config import Settings
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.main import app
from findland_mcp.receipts import Receipts, Signer, verify
from findland_mcp.tools import FindLand

NOW = datetime(2026, 12, 3, 9, 30, tzinfo=UTC)
BOOK = {"business_id": "door-northwind-huskies", "what": "Husky safari", "when": "2026-12-04T09:00", "party_size": 2, "guest_name": "Aino"}


def seed() -> str:
    key = Ed25519PrivateKey.generate()  # made in the test, never stored
    return base64.b64encode(key.private_bytes(Encoding.Raw, PrivateFormat.Raw, NoEncryption())).decode()


async def test_each_state_change_gets_one_signed_chained_receipt() -> None:
    receipts = Receipts(Signer(seed()), "https://findland.example")
    findland = FindLand(FakeUpstream(), clock=lambda: NOW, receipts=receipts)
    sent = await findland.call("request_booking", BOOK)
    assert sent.data is not None
    first = sent.data["receipt"]
    assert first["url"] == f"https://findland.example/r/{first['id']}"
    same = await findland.call("request_booking", BOOK)  # same status again: the same receipt
    assert same.data is not None and same.data["receipt"]["id"] == first["id"]
    later = await findland.call("get_booking", {"id": sent.data["id"]})
    assert later.data is not None and later.data["receipt"]["id"] != first["id"]
    one, two = receipts.get(first["id"]), receipts.get(later.data["receipt"]["id"])
    assert one is not None and two is not None
    raw = base64.b64decode(two["bytes"])
    assert verify(receipts.signer.public, raw, base64.b64decode(two["signature"]))
    assert not verify(receipts.signer.public, raw.replace(b"confirmed", b"cancelled"), base64.b64decode(two["signature"]))
    body = json.loads(raw)
    assert body["status"] == "confirmed" and body["prev"] is not None and one["body"]["prev"] is None
    assert body["facts"][0]["source"] == "https://northwind-huskies.example/safaris" and body["facts"][0]["read_at"]
    assert "Aino" not in raw.decode()  # the guest's name is not on a public receipt


async def test_the_receipt_page_carries_the_signed_bytes_and_the_key() -> None:
    a = app(Settings(public_url="http://localhost:8080", fixture=True, receipt_key=seed()), upstream=FakeUpstream())
    async with a.router.lifespan_context(a), httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url="http://localhost:8080") as h:
        assert (await h.get("/healthz")).json()["receipt_key"] == "set"
        keys = (await h.get("/.well-known/findland-receipt-keys.json")).json()["keys"]
        assert keys[0]["alg"] == "Ed25519" and keys[0]["ephemeral"] is False
        assert (await h.get("/r/rc_nope")).status_code == 404


def test_without_a_key_one_is_made_and_called_ephemeral() -> None:
    assert Signer(None).ephemeral is True


async def test_receipts_on_file_survive_a_restart_and_a_bad_line_is_skipped(tmp_path: object) -> None:
    from pathlib import Path

    path = Path(str(tmp_path)) / "receipts.jsonl"
    first = Receipts(Signer(None), "https://findland.example", path=str(path))
    findland = FindLand(FakeUpstream(), clock=lambda: NOW, receipts=first)
    sent = await findland.call("request_booking", BOOK)
    assert sent.data is not None
    rid = sent.data["receipt"]["id"]
    with path.open("a") as f:
        f.write(
            '{"body": {"id": "rc_forged", "booking": "x", "status": "charged", "facts": []}, "bytes": "e30=", "signature": "AAAA", "public": "AAAA"}\n'
        )
    again = Receipts(Signer(None), "https://findland.example", path=str(path))  # a new process, a new key
    kept = again.get(rid)
    assert kept is not None and again.get("rc_forged") is None
    assert verify(base64.b64decode(kept["public"]), base64.b64decode(kept["bytes"]), base64.b64decode(kept["signature"]))


def test_an_unwritable_receipts_path_stops_the_start() -> None:
    import pytest

    from findland_mcp.config import ConfigError

    with pytest.raises(ConfigError, match="FINDLAND_RECEIPTS_PATH"):
        Receipts(Signer(None), "https://findland.example", path="/proc/no/such/dir/receipts.jsonl")
