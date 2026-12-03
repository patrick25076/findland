"""The Findland voice bridge: one phone call per booking, Twilio media stream to Gemini Live.

POST /call {bookingId} rings OWNER_TEST_PHONE (never another number) and connects the call's audio to the
bridge session. The browser leg on /ws is for the self-test harness and answers only on this machine.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import os
import json
import secrets
import time
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs

import httpx
from fastapi import FastAPI, Request, WebSocket
from fastapi.responses import JSONResponse

from voicelab import findland

findland.load_env()

from voicelab.bridge.ladder import Ladder, Rung, get_ladder  # noqa: E402
from voicelab.bridge.runtime import RealtimeRuntime, RuntimeConfig, get_runtime  # noqa: E402
from voicelab.bridge.session import BridgeSession  # noqa: E402
from voicelab.bridge.spec import SpecRequest, resolve_spec  # noqa: E402
from voicelab.carrier.base import CallStart  # noqa: E402
from voicelab.carrier.registry import get_serializer  # noqa: E402
from voicelab.harness import callers  # noqa: E402
from voicelab.harness.scorecard import Scorecard  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)
logger = logging.getLogger("voicelab.app")

PORT = int(os.getenv("BRIDGE_PORT", "8789"))
PUBLIC_URL = (os.getenv("VOICE_BRIDGE_URL") or "https://call.findland.app").rstrip("/")
CARDS = Path(os.getenv("VOICELAB_SCORECARD_DIR") or findland.REPO / "voice-bridge" / "cards")
LANE = "direct"
RING_SECONDS = 25
MAX_CALL_SECONDS = 120
TWILIO_TIMEOUT_S = 10.0
OPEN_CALL_GAP_S = 15.0

app = FastAPI()
_from_number: str | None = None
_from_at = 0.0
_from_refresh: asyncio.Task[None] | None = None
CALLER_ID_KEEP_S = 600.0
_last_phone_call = 0.0
_caller_ladder: Ladder | None = None


def twilio_env() -> dict[str, str] | None:
    sid = os.getenv("TWILIO_ACCOUNT_SID")
    token = os.getenv("TWILIO_AUTH_TOKEN")
    to = (os.getenv("OWNER_TEST_PHONE") or "").replace(" ", "")
    if not sid or not token or not to:
        return None
    return {"sid": sid, "token": token, "to": to}


def scrub(text: str, env: dict[str, str]) -> str:
    for secret in (env["to"], env["sid"], env["token"], _from_number or ""):
        if secret:
            text = text.replace(secret, "(hidden)")
    return text


async def twilio(method: str, path: str, env: dict[str, str], data: dict[str, str] | None = None) -> dict[str, Any]:
    """The only two things asked of Twilio: list the account's numbers (read) and create one outbound call."""
    started = time.perf_counter()
    what = f"{method} {path.split('?')[0]}"
    try:
        async with httpx.AsyncClient(timeout=TWILIO_TIMEOUT_S) as client:
            res = await client.request(
                method,
                f"https://api.twilio.com/2010-04-01/Accounts/{env['sid']}/{path}",
                auth=(env["sid"], env["token"]),
                data=data,
            )
        body = res.json()
        if res.status_code >= 300:
            raise RuntimeError(f"HTTP {res.status_code} code {body.get('code', '?')} {body.get('message', '')}")
        logger.info("[twilio] %s %dms ok", what, round((time.perf_counter() - started) * 1000))
        return body
    except Exception as exc:
        safe = scrub(f"{type(exc).__name__}: {exc}", env)
        logger.info("[twilio] %s %dms error %s", what, round((time.perf_counter() - started) * 1000), safe)
        raise RuntimeError(safe) from None


async def caller_id(env: dict[str, str]) -> str:
    """An existing voice number of the account, looked up at start-up and kept. Read-only listing."""
    global _from_number, _from_at, _from_refresh
    age = time.monotonic() - _from_at
    if _from_number is not None and age > CALLER_ID_KEEP_S and (_from_refresh is None or _from_refresh.done()):
        _from_refresh = asyncio.create_task(_look_up_caller_id(env))
    if _from_number is None:
        await _look_up_caller_id(env)
    if _from_number is None:
        raise RuntimeError("the Twilio account has no voice number to call from")
    return _from_number


async def _look_up_caller_id(env: dict[str, str]) -> None:
    global _from_number, _from_at
    _from_at = time.monotonic()
    try:
        listing = await twilio("GET", "IncomingPhoneNumbers.json?PageSize=20", env)
        numbers = [
            n["phone_number"]
            for n in listing.get("incoming_phone_numbers", [])
            if (n.get("capabilities") or {}).get("voice")
        ]
        if not numbers:
            raise RuntimeError("the Twilio account has no voice number to call from")
        preset = (os.getenv("TWILIO_FROM_NUMBER") or "").replace(" ", "")
        _from_number = preset if preset in numbers else numbers[0]
    except Exception:
        if _from_number is None:
            raise


SENT_FIELDS = ("doorId", "business", "what", "partySize", "when", "whenSpoken", "guestName")


async def checked_facts(booking_id: str, sent: Any) -> dict[str, Any] | None:
    """The facts the app sent with the request, used only when the stored booking is open and says the same.

    One read of the booking from the shared store (about 0.2 s) in place of the 1.3 s script. Anything
    missing or different: None, and the caller reads the booking the slow way.
    """
    url, token = os.getenv("KV_REST_API_URL"), os.getenv("KV_REST_API_TOKEN")
    if not isinstance(sent, dict) or not url or not token:
        return None
    started = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            res = await client.get(
                f"{url.rstrip('/')}/get/findland:booking:{booking_id}",
                headers={"Authorization": f"Bearer {token}"},
            )
        raw = res.json().get("result")
        booking = json.loads(raw) if isinstance(raw, str) else None
    except Exception as exc:
        logger.info("[store] fast read %s %dms error %s", booking_id, _ms(started), type(exc).__name__)
        return None
    asked = (booking or {}).get("request") or {}
    same = (
        booking is not None
        and booking.get("id") == booking_id
        and booking.get("status") in ("requested", "sent_to_owner")
        and booking.get("doorId") == sent.get("doorId")
        and asked.get("what") == sent.get("what")
        and asked.get("when") == sent.get("when")
        and asked.get("partySize") == sent.get("partySize")
        and (asked.get("guestName") or None) == (sent.get("guestName") or None)
        and isinstance(sent.get("partySize"), int)
        and all(isinstance(sent.get(k), str) and 0 < len(sent[k]) <= 160 for k in ("business", "what", "when", "whenSpoken"))
    )
    logger.info("[store] fast read %s %dms %s", booking_id, _ms(started), "ok" if same else "not the same, reading the slow way")
    if not same:
        return None
    return {"ok": True, "open": True, **{k: sent.get(k) for k in SENT_FIELDS}}


def _ms(started: float) -> int:
    return round((time.perf_counter() - started) * 1000)


async def place_call(booking_id: str, sent: Any = None) -> tuple[int, dict[str, Any]]:
    global _last_phone_call
    env = twilio_env()
    if not env:
        return 503, {"error": "phone calls are not set up on this service"}
    if env["to"].startswith("+358"):
        return 409, {"error": "refusing a +358 number: Twilio blocks automated calls to Finland"}
    if not booking_id:
        return 400, {"error": "bookingId is required"}
    waiting = findland.CALLS.get(booking_id)
    if waiting is not None and waiting.leg == "phone":
        return 200, {"ref": waiting.result.get("sid", booking_id), "url": f"{PUBLIC_URL}/health"}
    if booking_id in findland.RECORDED or any(row["booking"] == booking_id for row in findland.RECENT):
        return 409, {"error": "this booking already had its call"}
    if any(c.leg == "phone" for c in findland.CALLS.values()):
        return 409, {"error": "another phone call is in progress"}
    if time.monotonic() - _last_phone_call < OPEN_CALL_GAP_S:
        return 409, {"error": "a phone call was started a moment ago"}
    _last_phone_call = time.monotonic()
    info = await checked_facts(booking_id, sent) or await findland.store("get", booking_id)
    if not info.get("ok") or not info.get("open"):
        return 409, {"error": "no open booking with this id"}
    live = (os.getenv("OUTREACH_MODE") or "demo").strip().lower() == "live"
    if live and not str(info.get("doorId", "")).startswith("door-demo"):
        return 409, {"error": "in live mode phone calls are made only for demo businesses"}
    call = findland.Call(booking_id=booking_id, info=info, key=secrets.token_hex(16))
    findland.CALLS[booking_id] = call
    host = PUBLIC_URL.removeprefix("https://")
    twiml = (
        '<?xml version="1.0" encoding="UTF-8"?><Response><Connect>'
        f'<Stream url="wss://{host}/ws/twilio/{booking_id}/{call.key}"/>'
        "</Connect></Response>"
    )
    try:
        created = await twilio(
            "POST",
            "Calls.json",
            env,
            {
                "To": env["to"],
                "From": await caller_id(env),
                "Twiml": twiml,
                "StatusCallback": f"{PUBLIC_URL}/twilio/status/{booking_id}?k={call.key}",
                "Timeout": str(RING_SECONDS),
                "TimeLimit": str(MAX_CALL_SECONDS),
            },
        )
    except Exception as exc:
        findland.CALLS.pop(booking_id, None)
        return 502, {"error": f"phone call failed: {exc}"}
    call.result["sid"] = created.get("sid", "")
    logger.info("[call] ringing for booking %s (%s)", booking_id, info.get("business"))
    return 200, {"ref": created.get("sid") or booking_id, "url": f"{PUBLIC_URL}/health"}


@app.on_event("startup")
async def warm_up() -> None:
    """What a call start would otherwise wait for: the caller id and the store script."""
    env = twilio_env()
    if env:
        with contextlib.suppress(Exception):
            await caller_id(env)
    if os.getenv("BRIDGE_WARM_STORE", "1") != "0":
        started = time.perf_counter()
        try:
            async with findland.WARM.lock:
                await findland.WARM.start()
            logger.info("[store] warm script ready %dms", _ms(started))
        except Exception as exc:
            logger.info("[store] warm script did not start: %s", type(exc).__name__)


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "ok": True,
        "engine": "bridge",
        "phone": bool(twilio_env()),
        "ladder": get_ladder().snapshot(),
        "thinking": (os.getenv("VOICELAB_THINKING") or "low"),
        "calls": len(findland.CALLS),
        "recent": [{k: v for k, v in row.items() if k != "transcript"} for row in findland.RECENT[-5:]],
    }


@app.post("/call")
async def call_route(req: Request) -> JSONResponse:
    body = await req.json()
    status, out = await place_call(str(body.get("bookingId", "")))
    return JSONResponse(out, status_code=status)


@app.post("/calls")
async def calls_route(req: Request) -> JSONResponse:
    """The request the app's call channel sends to every voice engine: { door, booking }."""
    body = await req.json()
    status, out = await place_call(str((body.get("booking") or {}).get("id", "")), body.get("call"))
    return JSONResponse(out, status_code=status)


@app.post("/twilio/status/{booking_id}")
async def twilio_status(booking_id: str, req: Request, k: str = "") -> dict[str, bool]:
    call = findland.CALLS.get(booking_id)
    form = {key: v[0] for key, v in parse_qs((await req.body()).decode()).items()}
    status = str(form.get("CallStatus", ""))
    logger.info("[twilio] call for %s status %s %ss", booking_id, status, form.get("CallDuration", 0))
    if call is None or not secrets.compare_digest(k, call.key):
        return {"ok": True}
    if status in ("no-answer", "busy", "failed", "canceled") or (status == "completed" and not call.stream):
        call.done = True
        findland.CALLS.pop(booking_id, None)
        why = "nobody answered the call" if status == "no-answer" else f"the call ended as {status}"
        call.result = await findland.store("unreachable", booking_id, {"why": why, "transcript": ""})
        findland.RECENT.append(
            {
                "booking": booking_id,
                "leg": "phone",
                "ended": status,
                "answer": None,
                "bookingStatus": call.result.get("status"),
                "transcript": "",
            }
        )
    return {"ok": True}


def _config() -> RuntimeConfig:
    return RuntimeConfig(
        model=get_ladder().primary.model,
        system_instruction="(set per call)",
        voice=findland.VOICE,
        greeting=None,
        api_key=os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY") or None,
        session_resumption=True,
    )


def _runtime_for_rung(rung: Rung, cfg: RuntimeConfig) -> RealtimeRuntime:
    return get_runtime(rung.lane)(cfg)


def _ladder_for(tenant: str) -> Ladder | None:
    """The simulated owner keeps its own ladder, so its stalls never trip the assistant's breaker."""
    global _caller_ladder
    if tenant.startswith(callers.SIM_PREFIX):
        if _caller_ladder is None:
            models = os.getenv("VOICELAB_CALLER_LADDER") or "gemini-3.8-live,gemini-4-live"
            _caller_ladder = Ladder.from_env({**os.environ, "VOICELAB_LADDER": models})
        return _caller_ladder.for_lane(LANE)
    return get_ladder().for_lane(LANE)


async def run_session(websocket: WebSocket, carrier: str, tenant: str, call: findland.Call | None) -> None:
    serializer = get_serializer(carrier)()
    scorecard = Scorecard(lane=LANE, carrier=carrier, tenant=tenant)

    def configure(start: CallStart, base: RuntimeConfig) -> RuntimeConfig:
        request = SpecRequest(tenant_id=tenant, call_id=start.call_id, carrier=carrier, lane=LANE)
        provider = findland.build_spec if tenant.startswith(findland.TENANT_PREFIX) else callers.build_spec
        return resolve_spec(request, provider).apply(base)

    session = BridgeSession(
        websocket,
        serializer,
        get_runtime(LANE),
        _config(),
        scorecard,
        watchdog_s=float(os.getenv("VOICELAB_WATCHDOG_S", "8")),
        configure=configure,
        farewell_pad_s=float(os.getenv("BRIDGE_FAREWELL_PAD_S", "1.0")),
        idle_prompt_s=float(os.getenv("BRIDGE_IDLE_PROMPT_S", "6")),
        idle_hangup_s=float(os.getenv("BRIDGE_IDLE_HANGUP_S", "6")),
        farewell_hangup_s=float(os.getenv("BRIDGE_FAREWELL_HANGUP_S", "2.5")),
        ladder=_ladder_for(tenant),
        runtime_for=_runtime_for_rung,
    )
    if call is not None:
        call.session = session
        session.pickup_hold_s = float(os.getenv("BRIDGE_PICKUP_HOLD_S", "4"))
    try:
        await session.run()
    finally:
        if call is not None and not call.done:
            call.on_call_end(scorecard.hangup or "ended")
        path = None
        with contextlib.suppress(Exception):
            path = await asyncio.to_thread(scorecard.write, CARDS)
        holes = session.wire_holes
        logger.info(
            "wire carrier=%s tenant=%s frames=%d holes=%d worst_hole_ms=%d room_quieted_ms=%d",
            carrier,
            tenant,
            session._wire_frames,
            len(holes),
            max(holes, default=0),
            round(session.quieted_ms),
        )
        logger.info(
            "call done carrier=%s tenant=%s model=%s greeting_ms=%s p50=%s hangs=%d barge_ins=%d hangup=%s -> %s",
            carrier,
            tenant,
            scorecard.model,
            scorecard.greeting_ms,
            scorecard.p50(),
            scorecard.hangs,
            len(scorecard.barge_ins),
            scorecard.hangup,
            path,
        )
        with contextlib.suppress(Exception):
            await websocket.close()


@app.websocket("/ws/twilio/{booking_id}/{key}")
async def twilio_ws(websocket: WebSocket, booking_id: str, key: str) -> None:
    await websocket.accept()
    call = findland.CALLS.get(booking_id)
    if call is None or call.leg != "phone" or call.stream or not secrets.compare_digest(key, call.key):
        logger.info("[call] media stream refused: no matching call")
        await websocket.close(code=1008)
        return
    call.stream = True
    await run_session(websocket, "twilio", f"{findland.TENANT_PREFIX}{booking_id}", call)


@app.websocket("/ws")
async def local_ws(websocket: WebSocket) -> None:
    """The browser leg, for the self-test harness. Only from this machine, never through the public address."""
    await websocket.accept()
    client = websocket.client.host if websocket.client else ""
    if client not in ("127.0.0.1", "::1") or websocket.headers.get("x-forwarded-for"):
        await websocket.close(code=1008)
        return
    tenant = (websocket.query_params.get("tenant") or "").strip()
    call: findland.Call | None = None
    if tenant.startswith(findland.TENANT_PREFIX):
        booking_id = tenant[len(findland.TENANT_PREFIX) :]
        if not booking_id.startswith("sim-"):
            await websocket.close(code=1008)
            return
        call = findland.Call(booking_id=booking_id, info=dict(findland.SAMPLE), dry=True, leg="sim")
        findland.CALLS[booking_id] = call
    elif not tenant.startswith(callers.SIM_PREFIX):
        await websocket.close(code=1008)
        return
    await run_session(websocket, "browser", tenant, call)


def main() -> None:
    import uvicorn

    CARDS.mkdir(parents=True, exist_ok=True)
    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")


if __name__ == "__main__":
    main()
