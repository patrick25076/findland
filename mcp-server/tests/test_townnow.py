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
        {"train": "InterCity 35", "from": "Helsinki", "at": "14:41", "expected": "14:41", "late_minutes": 0, "on": "2026-12-04"},
        {"train": "InterCity 23", "from": "Helsinki", "at": "16:46", "expected": "16:52", "late_minutes": 6, "on": "2026-12-04"},
    ]


def test_train_codes_read_as_words() -> None:
    from findland_mcp.townnow import train_label

    assert train_label("PYO", 269) == "Night train 269" and train_label("P", 265) == "Night train 265"
    assert train_label("IC", 35) == "InterCity 35" and train_label("S", 35) == "Pendolino 35" and train_label("H", 35) == "Train 35"
    assert train_label("HDM", 7) == "Train 7" and train_label(None, 7) == "Train 7"
    here = {"stationShortCode": "ROI", "type": "ARRIVAL", "scheduledTime": "2026-12-04T07:00:00Z"}
    assert trains_view([{"trainType": "PYO", "trainNumber": 269, "timeTableRows": [here]}])[0]["train"] == "Night train 269"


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
    assert "next train in: InterCity 35 at 14:41, on time" in env.say
    other = await FindLand(FakeUpstream(), live=FakeLive()).call("town_now", {"place": "Helsinki"})
    assert not other.ok and other.refusal is not None and other.refusal.code == "INPUT_INVALID"


def test_the_oval_is_cut_to_lapland_rows_north_to_south_and_reads_rovaniemi() -> None:
    from findland_mcp.townnow import BOX, oval_view

    coords = [[lng, lat, 30 if (lng, lat) == (26, 67) else 0] for lng in range(360) for lat in range(-90, 91)]
    o = oval_view({"coordinates": coords, "Forecast Time": "2026-12-04T19:35:00Z"})
    assert o is not None and o["here"] == 30 and o["at"] == "21:35"
    assert len(o["rows"]) == BOX["north"] - BOX["south"] + 1 and len(o["rows"][0]) == BOX["east"] - BOX["west"] + 1
    assert o["rows"][BOX["north"] - 67][26 - BOX["west"]] == 30
    assert oval_view({"coordinates": []}) is None


async def test_the_aurora_answer_carries_the_heat_map_and_a_trip_has_one_line() -> None:
    from findland_mcp.townnow import FakeSky

    f = FindLand(FakeUpstream(), sky=FakeSky())
    aurora = await f.call("aurora_outlook", {})
    assert aurora.ok and aurora.data is not None and len(aurora.data["oval"]["rows"]) == 23
    trip = await f.call("get_there", {"origin": "London", "date": "2026-12-10", "people": 2})
    assert trip.ok and trip.type == "trip"
    assert trip.say == "London to Rovaniemi on 2026-12-10: cheapest flight 260 euro for 2, 06:45, 1 change; 4 direct trains from Helsinki."


def test_west_of_greenwich_is_read_from_noaas_0_to_359_longitudes() -> None:
    from findland_mcp.townnow import BOX, oval_view

    coords = [[lng, lat, 20 if (lng, lat) == (357, 70) else 0] for lng in range(360) for lat in range(-90, 91)]
    o = oval_view({"coordinates": coords})
    assert o is not None and o["rows"][BOX["north"] - 70][-3 - BOX["west"]] == 20


def test_by_day_the_card_shows_tonights_band_from_the_kp_forecast() -> None:
    from findland_mcp.tools import tonight_band
    from findland_mcp.townnow import kp_oval, lapland_peak

    empty = {**kp_oval(0.0), "rows": [[0] * 61 for _ in range(23)], "estimate": False}
    data = {"nights": [{"numbers": {"kp": 3.7}}]}
    band = tonight_band(empty, data)
    assert band is not None and band["estimate"] is True and band["kp"] == 3.7
    assert lapland_peak(band) >= 40 and band["here"] >= 30  # a clear band over Lapland at Kp 3.7
    assert lapland_peak(kp_oval(0.0)) < lapland_peak(kp_oval(3.0))
    live = {**empty, "rows": [[40] * 61 for _ in range(23)]}
    assert tonight_band(live, data) is live  # NOAA's own "now" wins when it shows something
    assert tonight_band(empty, {"nights": []}) is empty


def test_the_space_view_is_last_nights_pass() -> None:
    from datetime import UTC, datetime

    from findland_mcp.townnow import SPACE_LAYER, space_view

    assert space_view(datetime(2026, 12, 4, 10, 0, tzinfo=UTC))["date"] == "2026-12-04"
    assert space_view(datetime(2026, 12, 4, 3, 0, tzinfo=UTC))["date"] == "2026-12-03"  # tonight's pass is not in yet
    assert space_view(datetime(2026, 12, 4, 10, 0, tzinfo=UTC))["layer"] == SPACE_LAYER


async def test_the_now_and_aurora_answers_carry_an_owners_live_camera() -> None:
    from findland_mcp.fixtures import FakeUpstream
    from findland_mcp.tools import FindLand
    from findland_mcp.townnow import FakeLive, FakeSky

    f = FindLand(FakeUpstream(), live=FakeLive(), sky=FakeSky())
    now, sky = await f.call("town_now", {}), await f.call("aurora_outlook", {})
    for env in (now, sky):
        live = (env.data or {})["live"]
        assert len(live["video"]) == 11 and live["url"].endswith(live["video"]) and live["by"]


def test_the_timelapse_keeps_every_picture_of_the_last_three_hours_oldest_first() -> None:
    from findland_mcp.townnow import CAMERA_IMAGE, timelapse_view

    history = [
        {"lastModified": f"2026-12-04T{h:02d}:{m:02d}:00Z", "imageUrl": f"{CAMERA_IMAGE}?versionId=v{h:02d}{m:02d}abcdef"}
        for h in range(24)
        for m in (2, 12, 22, 32, 42, 52)
    ]
    history.append({"lastModified": "2026-12-04T23:59:00Z", "imageUrl": "https://evil.example/x.jpg"})
    raw = {"presets": [{"id": "C1456801", "history": history}, {"id": "C1456802", "history": history}]}
    frames = timelapse_view(raw)
    assert len(frames) == 18 and frames[-1]["image"].endswith("v2352abcdef") and frames[-2]["image"].endswith("v2342abcdef")
    assert all("evil" not in f["image"] for f in frames) and frames[0]["image"] < frames[-1]["image"]  # oldest first
    assert timelapse_view(None) == [] and timelapse_view({"presets": []}) == []
