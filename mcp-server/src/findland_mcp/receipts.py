"""Receipts: one per booking state change, signed with Ed25519, each naming the facts the booking relied on.

A receipt's body is canonical JSON (sorted keys, no spaces, UTF-8). Its signature is over exactly those bytes, and
`/r/{id}` serves the bytes themselves (base64), so the page verifies the signature in the browser with WebCrypto
and then shows what it verified, nothing else. Each receipt names the previous receipt of the same booking by its
hash, so a missing or changed one shows.

The key: `FINDLAND_RECEIPT_KEY` (base64 of a 32-byte Ed25519 seed), read in `config.py` and never logged or
committed. Without it a key is made when the process starts and said to be ephemeral: receipts then verify, but
not across a restart. Receipts are kept in memory (one process); a durable store is designed, not built.
"""

import base64
import hashlib
import html
import json
import uuid
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Final

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from starlette.requests import Request
from starlette.responses import HTMLResponse, JSONResponse, Response
from starlette.routing import Route

from findland_mcp.views import fact_view, line

KEYS_PATH: Final = "/.well-known/findland-receipt-keys.json"


def b64(data: bytes) -> str:
    return base64.b64encode(data).decode()


def canonical(body: Mapping[str, Any]) -> bytes:
    return json.dumps(body, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


class Signer:
    def __init__(self, seed_b64: str | None = None) -> None:
        self.ephemeral = not seed_b64
        self._key = Ed25519PrivateKey.from_private_bytes(base64.b64decode(seed_b64)) if seed_b64 else Ed25519PrivateKey.generate()
        self.public = self._key.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)
        self.key_id = hashlib.sha256(self.public).hexdigest()[:16]

    def sign(self, data: bytes) -> bytes:
        return self._key.sign(data)


def verify(public: bytes, data: bytes, signature: bytes) -> bool:
    try:
        Ed25519PublicKey.from_public_bytes(public).verify(signature, data)
    except Exception:
        return False
    return True


@dataclass
class Receipts:
    signer: Signer
    base_url: str
    _by_id: dict[str, dict[str, Any]] = field(default_factory=dict)
    _last: dict[str, tuple[str, str, str]] = field(default_factory=dict)  # booking -> (status, receipt id, hash)
    _facts: dict[str, list[dict[str, Any]]] = field(default_factory=dict)  # booking -> the facts it relied on

    def note(self, booking: Mapping[str, Any], business: Mapping[str, Any] | None, now: datetime) -> dict[str, str] | None:
        """The receipt for this booking's current status: a new one when the status changed, else the last one."""
        bid, status = str(booking.get("id") or ""), str(booking.get("status") or "")
        if not bid or not status:
            return None
        last = self._last.get(bid)
        if last and last[0] == status:
            return self.ref(last[1])
        if bid not in self._facts:  # the facts as they stood when the booking was asked: what it relied on
            raw = business.get("facts") if business else None
            self._facts[bid] = (
                [fact_view(f) for f in raw if isinstance(f, Mapping) and f.get("about") not in ("logo", "image")]
                if isinstance(raw, list)
                else []
            )
        biz = booking.get("business") if isinstance(booking.get("business"), Mapping) else {}
        assert isinstance(biz, Mapping)
        req = booking.get("request") if isinstance(booking.get("request"), Mapping) else {}
        assert isinstance(req, Mapping)
        body = {
            "v": 1,
            "id": f"rc_{uuid.uuid4().hex[:16]}",
            "booking": bid,
            "status": status,
            "at": now.isoformat(timespec="seconds"),
            "business": {"id": line(biz.get("id"), 120), "name": line(biz.get("name"), 80)},
            "request": {"what": req.get("what"), "when": req.get("when"), "party_size": req.get("party_size")},
            "facts": self._facts[bid],
            "prev": last[2] if last else None,
            "key": self.signer.key_id,
        }
        data = canonical(body)
        sig = self.signer.sign(data)
        rid = str(body["id"])
        self._by_id[rid] = {"body": body, "bytes": b64(data), "signature": b64(sig)}
        self._last[bid] = (status, rid, hashlib.sha256(data + sig).hexdigest())
        return self.ref(rid)

    def ref(self, rid: str) -> dict[str, str]:
        return {"id": rid, "url": f"{self.base_url}/r/{rid}"}

    def get(self, rid: str) -> dict[str, Any] | None:
        return self._by_id.get(rid)

    # ---------- the routes ----------

    def routes(self) -> list[Route]:
        return [
            Route("/r/{rid}.json", self.json_page, methods=["GET"]),
            Route("/r/{rid}", self.page, methods=["GET"]),
            Route(KEYS_PATH, self.keys, methods=["GET"]),
        ]

    async def keys(self, request: Request) -> Response:
        return JSONResponse(
            {"keys": [{"id": self.signer.key_id, "alg": "Ed25519", "public": b64(self.signer.public), "ephemeral": self.signer.ephemeral}]},
            headers={"Access-Control-Allow-Origin": "*"},
        )

    async def json_page(self, request: Request) -> Response:
        r = self.get(request.path_params["rid"])
        if r is None:
            return JSONResponse({"error": "No such receipt."}, status_code=404)
        return JSONResponse({**r, "public": b64(self.signer.public), "alg": "Ed25519"}, headers={"Access-Control-Allow-Origin": "*"})

    async def page(self, request: Request) -> Response:
        r = self.get(request.path_params["rid"])
        if r is None:
            return HTMLResponse("<!doctype html><title>No receipt</title><p>No such receipt.</p>", status_code=404)
        data = json.dumps({"bytes": r["bytes"], "signature": r["signature"], "public": b64(self.signer.public)})
        data = data.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
        return HTMLResponse(PAGE.replace("__DATA__", data).replace("__ID__", html.escape(request.path_params["rid"])))


PAGE: Final = r"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>FindLand receipt __ID__</title>
<style>
:root{--night:#06080D;--frost:#EEF2F6;--paper:#DCE3EB;--stone:#8A94A6;--rule:rgba(238,242,246,.08);--mist:#BDEFD9;--ember:#FF8A66;color-scheme:dark}
body{margin:0;background:var(--night);color:var(--frost);font:15px/1.5 system-ui,-apple-system,sans-serif}
main{max-width:640px;margin:0 auto;padding:40px 16px 64px}
h1{font:800 34px/1 system-ui,sans-serif;letter-spacing:-.04em;margin:0 0 6px}
.v{font:400 18px/1.4 Charter,Georgia,serif;color:var(--paper);margin:14px 0 24px}.v.ok{color:var(--mist)}.v.no{color:var(--ember)}
dl{margin:0;display:grid}dl div{display:grid;grid-template-columns:110px 1fr;gap:12px;padding:10px 0;border-top:1px solid var(--rule)}
dt{color:var(--stone)}dd{margin:0;overflow-wrap:anywhere}
ol{padding-left:20px;margin:8px 0 0;color:var(--paper)}li{margin:6px 0}a{color:inherit}
small{color:var(--stone)}code{font:12px/1.4 ui-monospace,monospace;color:var(--stone);overflow-wrap:anywhere}
</style></head><body><main>
<h1>Receipt</h1><small>__ID__</small>
<p class="v" id="v">Checking the signature in this browser.</p>
<dl id="d"></dl>
<h2 style="font:600 15px system-ui;margin:28px 0 0">Facts the booking relied on</h2><ol id="f"></ol>
<p><small>Signed with Ed25519. The signature covers exactly the bytes shown below; this page checks it with your browser's own crypto.</small></p>
<code id="raw"></code>
</main>
<script id="data" type="application/json">__DATA__</script>
<script>
(async function () {
  var d = JSON.parse(document.getElementById("data").textContent);
  function bytes(b) { return Uint8Array.from(atob(b), function (c) { return c.charCodeAt(0); }); }
  var raw = bytes(d.bytes), text = new TextDecoder().decode(raw), body = JSON.parse(text), v = document.getElementById("v");
  function row(k, val) { var div = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = k; dd.textContent = val == null ? "" : String(val); div.append(dt, dd); document.getElementById("d").append(div); }
  row("Booking", body.booking); row("Status", body.status); row("At", body.at);
  row("Business", body.business && body.business.name); row("What", body.request && body.request.what);
  row("When", body.request && body.request.when); row("People", body.request && body.request.party_size);
  row("Previous", body.prev || "none: the first receipt of this booking"); row("Key", body.key);
  (body.facts || []).forEach(function (f) {
    var li = document.createElement("li"); li.append(document.createTextNode((f.about || "") + ": " + (f.value || "") + " "));
    if (/^https:\/\//.test(f.source || "")) { var a = document.createElement("a"); a.href = f.source; a.rel = "noreferrer"; a.textContent = f.source; li.append(a); }
    if (f.read_at) li.append(document.createTextNode(" · read " + f.read_at));
    document.getElementById("f").append(li);
  });
  document.getElementById("raw").textContent = text;
  try {
    var key = await crypto.subtle.importKey("raw", bytes(d.public), { name: "Ed25519" }, false, ["verify"]);
    var ok = await crypto.subtle.verify({ name: "Ed25519" }, key, bytes(d.signature), raw);
    v.textContent = ok ? "Signature valid: these bytes were signed by FindLand's key." : "Signature does not match: do not trust this receipt.";
    v.className = "v " + (ok ? "ok" : "no");
  } catch (e) {
    v.textContent = "This browser cannot check Ed25519 signatures. Fetch the .json and check it with any Ed25519 library.";
  }
})();
</script></body></html>
"""
