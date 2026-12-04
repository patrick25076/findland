"""Smoke a running server with a scripted client and no model, reads only (kit rule 14):
`uv run python -m findland_mcp.smoke https://<host>` (default http://localhost:8080).

It checks health, the tool list and its cards, one card document, one search and one business read, and prints
one line per check. Exit code 1 when any check fails. It never calls a tool that books, cancels or answers an offer.
"""

import json
import sys
from typing import Any

import httpx

HEAD = {"accept": "application/json, text/event-stream", "content-type": "application/json", "mcp-protocol-version": "2025-06-18"}
from findland_mcp.tools import TOOLS as DEFINED  # noqa: E402

TOOLS = set(DEFINED)


def rpc(h: httpx.Client, base: str, method: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
    r = h.post(f"{base}/mcp", headers=HEAD, json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}})
    r.raise_for_status()
    text = r.text
    if "text/event-stream" in r.headers.get("content-type", ""):
        text = next(line[5:] for line in text.splitlines() if line.startswith("data:"))
    answer: dict[str, Any] = json.loads(text)
    if "error" in answer:
        raise RuntimeError(str(answer["error"].get("message")))
    result: dict[str, Any] = answer["result"]
    return result


def main() -> None:
    base = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080").rstrip("/")
    failed = 0

    def check(name: str, ok: bool, said: str = "") -> None:
        nonlocal failed
        failed += 0 if ok else 1
        sys.stdout.write(f"{'ok  ' if ok else 'FAIL'} {name}{': ' + said if said else ''}\n")

    with httpx.Client(timeout=60) as h:
        health = h.get(f"{base}/healthz").json()
        check("healthz", health.get("ok") is True, f"mode {health.get('mode')}, receipt key {health.get('receipt_key')}")
        tools = {t["name"]: t for t in rpc(h, base, "tools/list")["tools"]}
        want = {n for n, t in DEFINED.items() if t.kind == "read"} if health.get("read_only") else TOOLS
        writes = {n for n, t in tools.items() if not t.get("annotations", {}).get("readOnlyHint")}
        ok = want <= set(tools) and not (health.get("read_only") and writes)  # read-only: nothing that books is offered
        check("tools/list", ok, ", ".join(sorted(tools)))  # the app's newer read-only tools may follow
        uri = tools["find_businesses"].get("_meta", {}).get("ui", {}).get("resourceUri", "")
        card = rpc(h, base, "resources/read", {"uri": uri})["contents"][0]
        check("card", card.get("mimeType") == "text/html;profile=mcp-app" and "ui/initialize" in card.get("text", ""), uri)
        found = rpc(h, base, "tools/call", {"name": "find_businesses", "arguments": {"query": "husky safari", "town": "Rovaniemi"}})
        first = found["content"][0]["text"].splitlines()[0]
        data = found.get("structuredContent", {}).get("data") or {}
        check("find_businesses", not found.get("isError") and found.get("structuredContent", {}).get("mode") in ("live", "fixture"), first)
        if data.get("results"):
            bid = data["results"][0]["id"]
            one = rpc(h, base, "tools/call", {"name": "get_business", "arguments": {"id": bid}})
            check("get_business", not one.get("isError"), one["content"][0]["text"].splitlines()[0])
        check("preview", h.get(f"{base}/preview").status_code == 200)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
