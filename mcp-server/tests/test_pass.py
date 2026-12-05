"""The tools that read from the FindLand app as they are: names mapped to the app's, no tours or prices on a sky question."""

import json
from collections.abc import Mapping
from typing import Any, Literal

from findland_mcp.contracts import Code
from findland_mcp.tools import FindLand
from findland_mcp.upstream import Failed, Outcome, Reply


class Recorder:
    """An upstream that answers every tool with `answer` and keeps what it was sent."""

    mode: Literal["live", "fixture"] = "live"

    def __init__(self, answer: dict[str, Any]) -> None:
        self.answer = answer
        self.sent: list[tuple[str, dict[str, Any], bool]] = []

    async def call(self, tool: str, args: Mapping[str, Any], *, write: bool) -> Outcome:
        self.sent.append((tool, dict(args), write))
        return Reply(data=self.answer, is_error=False, text="")


AURORA = {
    "summary": "Rovaniemi, tonight: clear from 02:00 to 05:00 and activity is high.",
    "nights": [{"night": "2026-12-04", "chance": "very good"}],
    "tours": {"count": 140, "tours": [{"business": "Arctic Road Trips", "price": "180 Euros per person"}], "more": "..."},
}


async def test_aurora_keeps_the_sky_and_drops_the_tour_prices() -> None:
    up = Recorder(AURORA)
    env = await FindLand(up).call("aurora_outlook", {"nights": 3})
    assert env.ok and env.type == "aurora" and env.say.startswith("Rovaniemi, tonight")
    assert up.sent == [("aurora_outlook", {"nights": 3}, False)]
    assert env.data is not None and env.data["tours"]["count"] == 140 and "tours" not in env.data["tours"]
    assert "180" not in str(env.data)


async def test_names_are_mapped_to_the_apps_and_places_get_their_card() -> None:
    up = Recorder({"town": "Rovaniemi", "places": [{"name": "Olkkajärven laavu", "lat": 66.53, "lng": 26.13}]})
    f = FindLand(up)
    places = await f.call("find_outdoor_places", {"query": "lean-to", "town": "Rovaniemi", "limit": 3})
    assert places.ok and places.type == "places" and places.say == "1 free outdoor place in Rovaniemi."
    await f.call("ask_business", {"id": "door-kuura", "question": "Is pickup included?"})
    await f.call("check_availability", {"business_id": "door-kuura", "date": "2026-12-05", "people": 2})
    await f.call("get_availability", {"check_id": "chk_1"})
    assert [s[:2] for s in up.sent[1:]] == [
        ("ask_business", {"doorId": "door-kuura", "question": "Is pickup included?"}),
        ("check_availability", {"businessId": "door-kuura", "date": "2026-12-05", "people": 2}),
        ("get_availability", {"checkId": "chk_1"}),
    ]


async def test_a_failed_read_is_a_refusal_never_an_empty_answer() -> None:
    class Down:
        mode: Literal["live", "fixture"] = "live"

        async def call(self, tool: str, args: Mapping[str, Any], *, write: bool) -> Outcome:
            return Failed(kind="unavailable", detail="no answer")

    env = await FindLand(Down()).call("aurora_outlook", {})
    assert not env.ok and env.type == "aurora" and env.refusal is not None


async def test_the_app_is_told_which_assistant_calls_and_no_mark_without_a_person_id() -> None:
    import httpx

    from findland_mcp.upstream import HttpUpstream

    seen: list[httpx.Headers] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request.headers)
        return httpx.Response(200, json={"jsonrpc": "2.0", "id": 1, "result": {"structuredContent": {"summary": "Clear tonight."}}})

    f = FindLand(HttpUpstream("https://up.example/mcp", transport=httpx.MockTransport(handler)))
    await f.call("aurora_outlook", {}, client="openai-mcp/1.0.0", caller="203.0.113.7")
    await f.call("aurora_outlook", {}, client="Claude-User", caller="203.0.113.8")
    await f.call("aurora_outlook", {}, client="curl/8", caller="203.0.113.9")
    assert [h.get("x-findland-client") for h in seen] == ["ChatGPT", "Claude", None]
    assert all("x-findland-caller" not in h for h in seen)  # an address is many people: no mark without a person id
    rotate = [h.get("x-findland-rotate", "") for h in seen]
    assert all(len(r) == 16 for r in rotate) and len(set(rotate)) == len(rotate)  # a fresh random mark per request
    assert all(h["user-agent"].startswith("findland-mcp/") and "x-findland-proxy-key" not in h for h in seen)


async def test_the_proxy_key_is_sent_when_set_and_chatgpts_person_id_makes_the_mark() -> None:
    import httpx

    from findland_mcp.upstream import HttpUpstream, caller_mark

    seen: list[httpx.Headers] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request.headers)
        return httpx.Response(200, json={"jsonrpc": "2.0", "id": 1, "result": {"structuredContent": {"summary": "ok"}}})

    up = HttpUpstream("https://up.example/mcp", proxy_key="k-test", transport=httpx.MockTransport(handler))
    f = FindLand(up)
    await f.call("aurora_outlook", {}, client="openai-mcp/1.0.0", caller="203.0.113.7", person="v1/abcdef123456")
    await f.call("aurora_outlook", {}, client="openai-mcp/1.0.0", caller="203.0.113.7", person="v1/zzzzzz999999")
    assert seen[0]["x-findland-proxy-key"] == "k-test"
    assert seen[0]["x-findland-caller"] == caller_mark("v1/abcdef123456", "openai-mcp/1.0.0") != seen[1]["x-findland-caller"]


def test_a_business_findland_does_not_ask_offers_its_own_booking_page() -> None:
    from findland_mcp.views import book_direct

    real = {"canBook": False, "bookUrl": "https://fareharbor.com/embeds/book/babahusky/?full-items=yes", "bookingEngine": "FareHarbor"}
    assert book_direct(real) == {"url": real["bookUrl"], "engine": "FareHarbor", "form": False}
    assert book_direct({**real, "bookingEngine": "enquiry form"})["form"] is True  # type: ignore[index]
    assert book_direct({**real, "canBook": True}) is None  # FindLand asks the owner instead
    assert book_direct({**real, "bookUrl": "http://plain.example"}) is None


async def test_a_plan_tips_and_weather_each_have_their_card_and_one_line() -> None:
    from findland_mcp.fixtures import FakeUpstream

    f = FindLand(FakeUpstream())
    plan = await f.call("plan_weekend", {"arrival": "2026-12-05T16:00", "departure": "2026-12-06T18:00", "people": 2, "child_ages": [6]})
    assert plan.ok and plan.type == "plan"
    assert plan.say == "A plan for 2 days in Rovaniemi: 4 things, activities about 450 euro to 528 euro for 2. Nothing is booked yet."
    tips = await f.call("local_tips", {"question": "is a husky safari worth it", "topic": "husky"})
    assert tips.ok and tips.type == "tips" and tips.say.startswith("Travellers say: Two hours")
    weather = await f.call("local_conditions", {"days": 3})
    assert weather.ok and weather.type == "weather" and weather.say == "Rovaniemi, Friday, -11 to -4 °C, sun 10:24 to 13:49."
    bad = await f.call("local_tips", {"question": "x?", "topic": "politics"})
    assert not bad.ok


async def test_the_plan_sends_the_apps_own_argument_names() -> None:
    up = Recorder({"days": []})
    await FindLand(up).call("plan_weekend", {"arrival": "2026-12-05", "departure": "2026-12-07", "child_ages": [4], "budget": "low"})
    assert up.sent == [("plan_weekend", {"arrival": "2026-12-05", "departure": "2026-12-07", "childAges": [4], "budget": "low"}, False)]


async def test_every_app_tool_is_offered_with_its_own_hints() -> None:
    from findland_mcp.fixtures import FakeUpstream

    up = FakeUpstream()
    f = FindLand(up)
    extras = {x["name"]: x for x in await f.extras()}
    assert sorted(extras) == ["book_for_me", "findland_pass", "local_events"]
    assert extras["local_events"]["read_only"] is True and extras["book_for_me"]["read_only"] is False
    assert extras["findland_pass"]["read_only"] is True
    await f.call("book_for_me", {"business": "door-demo-aurora"})
    assert up.calls[-1][0] == "book_for_me" and up.calls[-1][2] is True  # a write is sent once, never retried
    env = await f.call("local_events", {"days": 3})
    assert env.ok and env.type == "board" and env.say == "3 events in the next 3 days."  # a card-less app tool gets a board
    about = await f.call("findland_pass", {})
    assert about.ok and about.say == "No code given." and up.calls[-1] == ("findland_pass", {}, False)
    huge = await f.call("local_events", {"x": "a" * 20_000})
    assert not huge.ok


async def test_a_pass_code_reaches_the_app_but_never_the_log_the_card_or_the_text(monkeypatch: Any) -> None:
    from findland_mcp import tools
    from findland_mcp.fixtures import FakeUpstream
    from findland_mcp.tools import text_answer

    logged: list[tuple[str, dict[str, Any]]] = []
    monkeypatch.setattr(tools, "emit", lambda event, attrs=None: logged.append((event, dict(attrs or {}))))
    up = FakeUpstream()
    f = FindLand(up)
    await f.extras()
    for code in ("FL-SMPL-0001", "fl wrong code 99"):  # samples, not real codes
        env = await f.call("findland_pass", {"pass": code})
        assert env.ok and up.calls[-1] == ("findland_pass", {"pass": code}, False)  # sent as given, once
        assert code not in json.dumps(env.model_dump(), ensure_ascii=False) and code not in text_answer(env)
        assert env.data is not None and "code" not in env.data and env.data["pass"]["url"] == "https://findland.app/pass"
    assert env.say == "The code is not known or has ended."

    says = Recorder({"error": 'Error: pass "FL-SMPL-0003" could not be read'})  # an app error that echoes the code
    says.call = lambda tool, args, *, write: _error(says.answer)  # type: ignore[method-assign]
    g = FindLand(says)
    g.extra = {"findland_pass": {"name": "findland_pass", "read_only": True}}
    bad = await g.call("findland_pass", {"pass": "FL-SMPL-0003"})
    assert not bad.ok and "FL-SMPL" not in json.dumps(bad.model_dump())
    assert ("tool.called", {"tool": "findland_pass"}) in [(e, {"tool": a.get("tool")}) for e, a in logged]
    assert "FL-SMPL" not in json.dumps(logged) and "wrong code" not in json.dumps(logged)


async def test_the_traveller_and_the_tour_choice_reach_the_app() -> None:
    up = Recorder({"summary": "ok"})
    f = FindLand(up)
    me = {"adults": 2, "children": [6], "budget": "mid"}
    await f.call("compare_offers", {"kind": "husky safari", "traveller": me})
    await f.call("check_availability", {"business_id": "door-kuura", "date": "2026-12-05", "people": 2, "offer": "husky safari"})
    assert up.sent[0][1] == {"kind": "husky safari", "traveller": me}
    assert up.sent[1][1]["offer"] == "husky safari"


async def test_a_booking_run_is_drawn_with_the_run_card_and_says_its_status() -> None:
    from findland_mcp.cards import tool_meta
    from findland_mcp.fixtures import FakeUpstream
    from findland_mcp.server import extra_tool
    from findland_mcp.tools import run_sentence

    up = FakeUpstream()
    f = FindLand(up)
    extras = {x["name"]: x for x in await f.extras()}
    sample = "sample-team-code"  # not a real code
    env = await f.call("book_for_me", {"business": "door-demo-husky", "pass": sample})
    assert env.type == "run" and up.calls[-1][1].get("pass") == sample and up.calls[-1][2] is True  # sent once, as given
    tool = extra_tool(extras["book_for_me"])
    assert tool.meta == tool_meta("run") and tool.annotations is not None and tool.annotations.read_only_hint is False
    assert run_sentence({"status": "needs_your_yes", "nextStep": "Show needsYourYes and ask."}).startswith("The browser stopped")
    assert run_sentence({"status": "booked", "confirmation": {"confirmationNumber": "HK-1"}}) == "Booked, confirmation HK-1."
    assert run_sentence({"status": "private_testing", "message": "Team only."}) == "Team only."


def test_recommend_and_aurora_spot_have_cards_and_only_a_coarse_place_goes_on() -> None:
    from types import SimpleNamespace

    from findland_mcp.server import location_hint
    from findland_mcp.tools import EXTRA_CARDS

    assert EXTRA_CARDS["recommend"] == "pick" and EXTRA_CARDS["aurora_spot"] == "spot" and EXTRA_CARDS["book_for_me"] == "run"
    meta = {
        "openai/userLocation": {"city": "Rovaniemi", "latitude": "66.5039", "longitude": 25.7294, "region": "Lapland"},
        "openai/subject": "v1/x",
    }
    assert location_hint(SimpleNamespace(meta=meta)) == {"latitude": 66.504, "longitude": 25.729, "city": "Rovaniemi"}
    assert location_hint(SimpleNamespace(meta={"openai/userLocation": {"latitude": "x"}})) is None
    assert location_hint(SimpleNamespace(meta=None)) is None


def test_a_day_in_plain_words_is_read_as_finnish_time() -> None:
    from datetime import UTC, datetime

    from findland_mcp.tools import plain_dates

    now = datetime(2026, 12, 4, 10, 0, tzinfo=UTC)  # Friday 4 December, 12:00 in Rovaniemi
    assert plain_dates({"when": "Friday evening"}, now) == {"when": "2026-12-04T18:00"}  # later today
    assert plain_dates({"when": "Friday morning"}, now) == {"when": "2026-12-11T10:00"}  # this morning has passed
    assert plain_dates({"when": "next Friday at 14"}, now) == {"when": "2026-12-11T14:00"}
    assert plain_dates({"when": "tomorrow 6pm"}, now) == {"when": "2026-12-05T18:00"}
    assert plain_dates({"date": "Saturday evening", "people": 2}, now) == {"date": "2026-12-05", "people": 2}
    assert plain_dates({"arrival": "Saturday", "departure": "Sunday at 18:30"}, now) == {
        "arrival": "2026-12-05",
        "departure": "2026-12-06T18:30",
    }
    assert plain_dates({"when": "2026-12-05T10:00"}, now) == {"when": "2026-12-05T10:00"}  # the format itself is kept
    assert plain_dates({"when": "soonish"}, now) == {"when": "soonish"}  # no day named: refused with the format


async def _error(data: dict[str, Any]) -> Any:
    from findland_mcp.upstream import Reply

    return Reply(data=data, is_error=True, text="")


async def test_a_wrong_date_says_the_format_and_an_engine_error_is_not_called_a_booking() -> None:
    env = await FindLand(Recorder({"x": 1})).call("check_availability", {"business_id": "door-x", "date": "whenever", "people": 2})
    assert env.refusal is not None and "YYYY-MM-DD" in env.refusal.next_step.hint

    says = Recorder({"error": "traveller.adults: Expected number, received string"})
    says.call = lambda tool, args, *, write: _error(says.answer)  # type: ignore[method-assign]
    bad = await FindLand(says).call("compare_offers", {"kind": "husky safari"})
    assert bad.refusal is not None and "booking" not in bad.say and "traveller.adults" in bad.say and "Expected" not in bad.say


async def test_a_finished_booking_run_that_is_gone_is_not_found() -> None:
    gone = Recorder({"error": "No booking run with this runId. Runs are kept for 3 days."})
    gone.call = lambda tool, args, *, write: _error(gone.answer)  # type: ignore[method-assign]
    env = await FindLand(gone).call("get_booking", {"id": "req_0123456789abcdef"})
    assert env.refusal is not None and env.refusal.code == Code.NOT_FOUND


def test_an_app_tool_that_moves_money_is_never_offered_but_the_pass_check_is() -> None:
    from findland_mcp.tools import forwardable

    hints = {"readOnlyHint": False}
    for name in ("pay_listing", "buy_pass", "charge_card", "wallet_top_up", "checkout_order", "refund_booking", "save_card"):
        assert forwardable({"name": name, "description": "x", "inputSchema": {"type": "object"}, "annotations": hints}) is None, name
    assert forwardable(
        {"name": "findland_pass", "description": "x", "inputSchema": {"type": "object"}, "annotations": {"readOnlyHint": True}}
    )


async def test_a_read_the_app_turns_down_says_why_in_our_own_words() -> None:
    from findland_mcp.upstream import Reply

    out = Recorder({"error": "No outdoor places known for Oulu yet. Rovaniemi has them."})
    out.call = lambda tool, args, *, write: _error(out.answer)  # type: ignore[method-assign]
    env = await FindLand(out).call("find_outdoor_places", {"query": "lean-to", "town": "Oulu"})  # not one of our 20 towns
    assert env.refusal is not None and env.say.startswith("Refused: FindLand knows free outdoor places for Rovaniemi only for now.")
    assert "sights_near" in env.refusal.next_step.hint

    choice = 'Input validation error: Invalid arguments for tool town_signals: near: Invalid option: expected one of "airport"|"town"|"south"|"north"|"west"|"east"|"ranua"'

    async def text_error(tool: str, args: Any, *, write: bool) -> Any:
        return Reply(data={}, is_error=True, text=choice)

    from findland_mcp.fixtures import FakeUpstream

    enum = FakeUpstream()
    f = FindLand(enum)
    await f.extras()  # an app tool the connector forwards as it is (the way town_signals is live)
    enum.call = text_error  # type: ignore[method-assign]
    bad = await f.call("local_events", {"near": "Levi"})
    assert bad.refusal is not None
    assert bad.say.startswith("Refused: near must be one of: airport, town, south, north, west, east, ranua.")
    assert "booking" not in bad.say


def test_an_answer_about_another_town_or_none_says_so_first() -> None:
    from findland_mcp.tools import pass_sentence

    rovaniemi_only = {"covered": False, "note": "This covers Rovaniemi only for now.", "town": "Levi"}
    assert pass_sentence("aurora_spot", rovaniemi_only, {"near": "Levi"}) == (
        "This covers Rovaniemi only for now, so FindLand holds nothing here for Levi yet."
    )
    tips = {"town": "Rovaniemi", "tips": [{"tip": "Book the husky ride early."}]}
    assert pass_sentence("local_tips", tips, {"town": "Levi"}) == (
        "FindLand holds this for Rovaniemi only for now, not Levi. Travellers say: Book the husky ride early."
    )
    assert pass_sentence("local_tips", tips, {"town": "rovaniemi"}) == "Travellers say: Book the husky ride early."
    assert pass_sentence("local_tips", tips, {}) == "Travellers say: Book the husky ride early."


async def test_tips_asked_for_another_town_say_they_are_about_rovaniemi() -> None:
    up = Recorder({"town": "Rovaniemi", "tips": [{"tip": "Book the husky ride early."}]})
    env = await FindLand(up).call("local_tips", {"question": "best husky safari", "town": "Paris"})
    assert up.sent[-1] == ("local_tips", {"question": "best husky safari", "town": "Paris"}, False)
    assert env.ok and env.say == "FindLand holds this for Rovaniemi only for now, not Paris. Travellers say: Book the husky ride early."


async def test_a_town_a_rovaniemi_only_tool_cannot_take_is_left_out_and_said() -> None:
    from findland_mcp.fixtures import FakeUpstream

    up = Recorder({"summary": "Your weekend in Rovaniemi."})
    env = await FindLand(up).call("plan_weekend", {"arrival": "2026-12-12", "departure": "2026-12-13", "people": 2, "town": "Paris"})
    assert "town" not in up.sent[-1][1]
    assert env.ok and env.say == "FindLand holds this for Rovaniemi only for now, not Paris. Your weekend in Rovaniemi."
    same = await FindLand(up).call("plan_weekend", {"arrival": "2026-12-12", "departure": "2026-12-13", "people": 2, "town": "Rovaniemi"})
    assert same.ok and same.say == "Your weekend in Rovaniemi."

    app = FakeUpstream()
    f = FindLand(app)
    await f.extras()
    f.extra["local_events"]["input_schema"] = {"type": "object", "properties": {"days": {"type": "integer"}}}
    told = await f.call("local_events", {"days": 3, "town": "Levi"})  # an app tool with no town field
    assert "town" not in app.calls[-1][1]
    assert told.ok and told.say.startswith("FindLand holds this for Rovaniemi only for now, not Levi. ")


async def test_a_rovaniemi_only_tool_asked_about_another_town_answers_with_what_findland_holds_there() -> None:
    up = Recorder({"businesses": []})
    env = await FindLand(up).call("compare_offers", {"kind": "husky safari", "town": "Levi"})
    assert up.sent[-1][0] == "find_businesses" and up.sent[-1][1] == {"query": "husky safari", "town": "Levi"}
    assert env.ok and env.type == "comparison"
    assert env.say.startswith("FindLand's price comparisons cover Rovaniemi only for now. For Levi, here is what it holds: ")
    assert env.data is not None and env.data["covers"] == {"rovaniemi_only": "price comparisons", "town": "Levi"}


def test_aurora_spot_near_another_town_is_asked_at_its_position_and_trips_name_its_airport() -> None:
    from findland_mcp.tools import at_town_position, nearest_airport
    from findland_mcp.towns import town_of

    levi = town_of("Levi")
    assert levi is not None
    assert at_town_position("aurora_spot", {"near": "Levi", "hasCar": True}) == {"hasCar": True, "lat": levi.lat, "lng": levi.lng}
    assert at_town_position("aurora_spot", {"near": "Rovaniemi"}) == {"near": "Rovaniemi"}
    assert "Kittilä Airport (KTT)" in nearest_airport("Levi")
    assert nearest_airport("Paris") == ""


async def test_a_child_in_another_town_keeps_the_traveller_and_says_age_limits_are_not_on_record() -> None:
    up = Recorder({"businesses": []})
    baby = {"adults": 2, "children": [0]}
    env = await FindLand(up).call("compare_offers", {"kind": "snowmobile safari", "town": "Levi", "traveller": baby})
    assert up.sent[-1][1] == {"query": "snowmobile safari", "town": "Levi", "traveller": baby}  # the search still filters
    assert env.ok and env.say.endswith(
        "Age limits are not on record for most operators in Levi yet: with a child of 0, ask each one before booking."
    )


async def test_read_only_offers_and_runs_nothing_that_books() -> None:
    from findland_mcp.fixtures import FakeUpstream
    from findland_mcp.server import listed_tools

    names = {t.name for t in listed_tools(read_only=True)}
    assert "find_businesses" in names and not names & {"request_booking", "answer_offer", "cancel_booking"}
    assert {"request_booking", "cancel_booking"} <= {t.name for t in listed_tools()}

    up = FakeUpstream()
    f = FindLand(up, read_only=True)
    assert "book_for_me" not in {x["name"] for x in await f.extras()}  # the app's booking run is not offered either
    for name, args in (
        (
            "request_booking",
            {
                "business_id": "door-northwind-huskies",
                "what": "Husky safari",
                "when": "2026-12-11T09:00",
                "party_size": 2,
                "guest_name": "Aino",
            },
        ),
        ("book_for_me", {"business": "door-demo-aurora"}),
    ):
        before = len(up.calls)
        env = await f.call(name, args)
        assert env.refusal is not None and env.refusal.code == Code.RULE_BLOCKED, name
        assert env.say.startswith("Refused: FindLand is read-only for now") and len(up.calls) == before, name  # nothing sent
    found = await f.call("find_businesses", {"query": "husky safari", "town": "Rovaniemi"})
    assert found.ok


def test_the_instructions_never_guess_a_booking_and_say_read_only_when_it_is() -> None:
    from findland_mcp.server import INSTRUCTIONS, instructions

    assert "assume" not in INSTRUCTIONS and "never guess" in INSTRUCTIONS
    told = instructions(read_only=True)
    assert "read-only for now" in told and "request_booking" not in told and "book_for_me" not in told
    assert instructions(read_only=False) == INSTRUCTIONS
