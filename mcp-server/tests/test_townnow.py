"""Rovaniemi right now: daylight worked out here, trains and the road camera read from Digitraffic, fail-soft."""

from datetime import UTC, date, datetime
from typing import Any

import httpx

from findland_mcp import cards
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.tools import FindLand
from findland_mcp.townnow import Digitraffic, FakeLive, daylight, trains_view


def minutes(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def test_daylight_matches_the_met_institutes_times_within_ten_minutes() -> None:
    dec4, dec21 = daylight(date(2026, 12, 4)), daylight(date(2026, 12, 21))
    assert abs(minutes(dec4["sunrise"]) - minutes("10:24")) <= 10 and abs(minutes(dec4["sunset"]) - minutes("13:49")) <= 10
    assert abs(minutes(dec21["sunrise"]) - minutes("11:07")) <= 10 and abs(minutes(dec21["sunset"]) - minutes("13:22")) <= 10
    assert daylight(date(2026, 12, 21), lat=69.9)["sunrise"] is None  # Utsjoki: the sun stays down


def test_trains_show_the_next_arrivals_with_their_delay_and_skip_arrived_or_cancelled() -> None:
    def train(n: int, sched: str, est: str | None = None, late: int | None = None, **kw: Any) -> dict[str, Any]:
        here = {"stationShortCode": "ROI", "type": "ARRIVAL", "scheduledTime": sched, "liveEstimateTime": est, "differenceInMinutes": late}
        return {"trainType": "IC", "trainNumber": n, "timeTableRows": [{"stationShortCode": "HKI", "type": "DEPARTURE"}, {**here, **kw}]}

    raw = [
        train(23, "2026-12-04T14:46:00.000Z", "2026-12-04T14:52:00.000Z", 6),
        train(35, "2026-12-04T12:41:00.000Z"),
        train(21, "2026-12-04T08:00:00.000Z", actualTime="2026-12-04T08:01:00.000Z"),
        {**train(25, "2026-12-04T18:23:00.000Z"), "cancelled": True},
    ]
    assert trains_view(raw) == [
        {"train": "IC 35", "from": "Helsinki", "at": "14:41", "expected": "14:41", "late_minutes": 0},
        {"train": "IC 23", "from": "Helsinki", "at": "16:46", "expected": "16:52", "late_minutes": 6},
    ]


async def test_a_feed_that_is_down_is_named_in_missing_and_the_rest_still_shows() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if "rata." in str(request.url):
            raise httpx.ConnectTimeout("slow", request=request)
        if "weathercam" in str(request.url):
            return httpx.Response(200, json={"presets": [{"id": "C1456801", "measuredTime": "2026-12-04T08:52:12Z"}]})
        return httpx.Response(200, json={"sensorValues": [{"name": "ILMA", "value": -10.2, "measuredTime": "2026-12-04T08:55:46Z"}]})

    live = Digitraffic(transport=httpx.MockTransport(handler), clock=lambda: datetime(2026, 12, 4, 9, 0, tzinfo=UTC))
    d = await live.now()
    assert d["missing"] == ["trains"] and d["road"]["air_c"] == -10.2
    assert d["camera"]["image"] == "https://weathercam.digitraffic.fi/C1456801.jpg?t=202612040852"
    assert d["camera"]["image"].startswith(cards.CAMERAS[0])


async def test_town_now_has_its_card_and_says_the_day_in_one_line() -> None:
    env = await FindLand(FakeUpstream(), live=FakeLive()).call("town_now", {})
    assert env.ok and env.type == "now" and env.mode == "fixture"
    assert env.say.startswith("Rovaniemi, 11:00; -10.2 °C; daylight 10:")
    assert "next train in: IC 35 at 14:41, on time" in env.say
    other = await FindLand(FakeUpstream(), live=FakeLive()).call("town_now", {"place": "Helsinki"})
    assert not other.ok and other.refusal is not None and other.refusal.code == "INPUT_INVALID"
