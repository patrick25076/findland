"""Upcoming events: facts and a link read from Visit Rovaniemi's listing, picked by days and words, fail-soft."""

from datetime import date
from typing import Any

import httpx
import pytest

from findland_mcp import events
from findland_mcp.events import EVENTS_SOURCE, FakeEvents, VisitRovaniemi, events_view, window

# Two cards of the real listing (4 Dec 2026), trimmed: descriptions and pictures replaced, the markup kept.
SAMPLE = """
<p class="faceted_search__search_results__amount js-faceted-search-results-amount"><span class="js-total-results">48</span> events</p>
<a data-terms="all" class="link_collection__link js-link-collection-link -cards-side-by-side-hybrid -post-type-event"
   href="https://www.visitrovaniemi.fi/event/christmas-at-grandmas-house/" target>
  <div class="link_collection__link__image_wrapper"><div class="post__meta -tag -post-type-event">Event</div>
    <img class src="https://www.visitrovaniemi.fi/wp-content/uploads/picture.jpg" alt="PICTURE TEXT"></div>
  <div class="link_collection__link__text_wrapper -cards-side-by-side-hybrid -post-type-event">
    <h3 class="link_collection__link__header -primary -cards-side-by-side-hybrid">
        Christmas at Grandma&#8217;s House                        </h3>
    <div class="post__meta -plain -post-type-event"><div class="post__meta__location">Valtakatu 8</div><div class="post__meta__timetable"><span class="screen-reader-text">Date</span><time datetime="2026-12-06">06.12.2026</time></div></div>
    <div class="link_collection__link__description -cards-side-by-side-hybrid"><p>DESCRIPTION TEXT</p></div>
    <div class="button__link -text-with-arrow" href="https://www.visitrovaniemi.fi/event/christmas-at-grandmas-house/" target="_self">
      <span class="button__inline_container">Read more</span></div>
  </div>
</a>
<a data-terms="all" class="link_collection__link js-link-collection-link -cards-side-by-side-hybrid -post-type-event"
   href="https://www.visitrovaniemi.fi/event/lions-club-rovaniemi-napapiiri-arctic-circle-traditional-christmas-market/" target>
  <h3 class="link_collection__link__header -primary -cards-side-by-side-hybrid">Lions Club Rovaniemi/Napapiiri (Arctic Circle) Traditional Christmas Market</h3>
  <div class="post__meta -plain -post-type-event"><div class="post__meta__location">Hiihtomajantie 2</div><div class="post__meta__timetable"><span class="screen-reader-text">Date</span><time datetime="2026-12-05">05.12.2026</time> &#8211; <time datetime="2026-12-06">06.12.2026</time></div></div>
  <div class="link_collection__link__description"><p>DESCRIPTION TEXT</p></div>
</a>
"""


def card(url: str, name: str, *times: str, place: str | None = "Korundi") -> str:
    where = f'<div class="post__meta__location">{place}</div>' if place is not None else ""
    stamps = " &#8211; ".join(f'<time datetime="{t}">x</time>' for t in times)
    return (
        f'<a class="link_collection__link js-link-collection-link" href="{url}"><h3 class="link_collection__link__header">{name}</h3>'
        f'<div class="post__meta -plain">{where}<div class="post__meta__timetable">{stamps}</div></div>'
        "<div class='link_collection__link__description'><p>DESCRIPTION TEXT</p></div></a>"
    )


WORDS = {1: "Alpha", 2: "Bravo", 3: "Charlie"}


def page(total: int, cards: list[str]) -> str:
    return f'<span class="js-total-results">{total}</span>' + "".join(cards)


def test_the_view_keeps_only_name_dates_place_and_link() -> None:
    v = events_view(SAMPLE)
    assert v["total"] == 48
    assert v["events"] == [
        {
            "name": "Christmas at Grandma’s House",
            "start": "2026-12-06",
            "end": None,
            "place": "Valtakatu 8",
            "url": "https://www.visitrovaniemi.fi/event/christmas-at-grandmas-house/",
        },
        {
            "name": "Lions Club Rovaniemi/Napapiiri (Arctic Circle) Traditional Christmas Market",
            "start": "2026-12-05",
            "end": "2026-12-06",
            "place": "Hiihtomajantie 2",
            "url": "https://www.visitrovaniemi.fi/event/lions-club-rovaniemi-napapiiri-arctic-circle-traditional-christmas-market/",
        },
    ]
    assert "DESCRIPTION" not in str(v) and "PICTURE" not in str(v) and "wp-content" not in str(v)


def test_the_view_drops_foreign_links_and_cards_without_a_date_and_cleans_the_text() -> None:
    raw = page(
        5,
        [
            card("https://evil.example/event/x/", "Elsewhere", "2026-12-05"),
            card("https://www.visitrovaniemi.fi.evil.example/x/", "Look-alike", "2026-12-05"),
            card("https://www.visitrovaniemi.fi/event/no-date/", "No date", "soon"),
            card("https://www.visitrovaniemi.fi/event/bad-date/", "Bad date", "2026-13-40"),
            card("http://www.visitrovaniemi.fi/event/plain-http/", "Plain http", "2026-12-05"),
            card("https://www.visitrovaniemi.fi/event/x y/<script>", "Odd link", "2026-12-05"),
            card(
                "https://visitrovaniemi.fi/fi/tapahtuma/ok/",
                "<b>Joulu</b>&amp;konsertti‮\u0007 " + "x" * 200,
                "2026-12-05T18:00",
                "2026-12-05T20:30",
                place="Paikka " * 30,
            ),
        ],
    )
    (only,) = events_view(raw)["events"]
    assert only["url"] == "https://visitrovaniemi.fi/fi/tapahtuma/ok/"
    assert only["name"].startswith("Joulu&konsertti xxx") and len(only["name"]) == 120 and only["name"].endswith("…")
    assert only["start"] == "2026-12-05T18:00" and only["end"] == "2026-12-05T20:30"
    assert only["place"] is not None and len(only["place"]) == 80
    assert events_view(None) == {"events": [], "total": None}


def test_the_window_keeps_what_is_on_soonest_first_then_what_is_already_running() -> None:
    url = "https://www.visitrovaniemi.fi/event/"
    listed = [
        {"name": "Long exhibition", "start": "2026-11-01", "end": "2027-02-28", "place": None, "url": url + "a/"},
        {"name": "Closing soon", "start": "2026-10-21", "end": "2026-12-09", "place": None, "url": url + "b/"},
        {"name": "Ended", "start": "2026-11-01", "end": "2026-12-03", "place": None, "url": url + "c/"},
        {"name": "Concert", "start": "2026-12-10T19:00", "end": None, "place": None, "url": url + "d/"},
        {"name": "Market", "start": "2026-12-05", "end": "2026-12-06", "place": None, "url": url + "e/"},
        {"name": "Last day", "start": "2026-12-17", "end": None, "place": None, "url": url + "f/"},
        {"name": "Too late", "start": "2026-12-18", "end": None, "place": None, "url": url + "g/"},
    ]
    out = window(listed, date(2026, 12, 4), 14)
    assert (out["from"], out["to"], out["source"]) == ("2026-12-04", "2026-12-17", EVENTS_SOURCE)
    assert [e["name"] for e in out["events"]] == ["Market", "Concert", "Last day", "Closing soon", "Long exhibition"]
    many = [{"name": f"Gig {i:02d}", "start": f"2026-12-{5 + i % 10:02d}", "end": None, "place": None, "url": url} for i in range(30)]
    assert len(window(many, date(2026, 12, 4))["events"]) == 12
    assert window(listed, date(2026, 12, 4), days=0)["to"] == "2026-12-04"


def test_the_query_matches_every_word_in_the_name_any_case() -> None:
    url = "https://www.visitrovaniemi.fi/event/x/"
    listed = [
        {"name": "Christmas Market at the Square", "start": "2026-12-05", "end": None, "place": None, "url": url},
        {"name": "Christmas concert", "start": "2026-12-06", "end": None, "place": "Market Hall", "url": url},
        {"name": "Joulukonsertti", "start": "2026-12-07", "end": None, "place": None, "url": url},
    ]

    def names(q: str | None) -> list[str]:
        return [e["name"] for e in window(listed, date(2026, 12, 4), 14, q)["events"]]

    assert names("christmas") == ["Christmas Market at the Square", "Christmas concert"]
    assert names("MARKET") == ["Christmas Market at the Square"]  # the place is not searched
    assert names("christmas concert") == ["Christmas concert"]
    assert names("konsert") == ["Joulukonsertti"]
    assert names("  ") == names(None) and len(names(None)) == 3


async def test_the_live_listing_reads_up_to_three_pages_in_order_and_keeps_them_an_hour(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[dict[str, Any]] = []
    monkeypatch.setattr(events, "emit", lambda event, attrs=None: calls.append({"event": event, **(attrs or {})}))
    seen: list[httpx.URL] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request.url)
        n = int(request.url.params.get("override-page", "1"))
        cards = [
            card(f"https://www.visitrovaniemi.fi/event/p{n}-{i}/", f"{WORDS[n]} show {i}", f"2026-12-{5 + i % 10:02d}") for i in range(12)
        ]
        return httpx.Response(200, text=page(50, cards))

    live = VisitRovaniemi(delay=0, transport=httpx.MockTransport(handler))
    out = await live.upcoming(date(2026, 12, 4), 14, "CHARLIE")
    assert out is not None and out["source"] == EVENTS_SOURCE and (out["from"], out["to"]) == ("2026-12-04", "2026-12-17")
    assert len(out["events"]) == 12 and all(e["name"].startswith("Charlie show") for e in out["events"])
    assert len(seen) == 3  # 50 events would be 5 pages: only 3 are read
    assert [u.params.get("override-page") for u in seen] == [None, "2", "3"]
    assert seen[0].params["start-date"] == "04.12.2026" and seen[0].params["end-date"] == "17.12.2026"
    assert str(seen[0]).startswith("https://www.visitrovaniemi.fi/see-do/events/?")
    assert [(c["event"], c["service"], c["page"], c["outcome"]) for c in calls] == [
        ("live.call", "visitrovaniemi", n, "ok") for n in (1, 2, 3)
    ]
    again = await live.upcoming(date(2026, 12, 4), 14, "alpha")
    assert again is not None and again["events"][0]["name"] == "Alpha show 0" and len(seen) == 3  # from the hour's list
    await live.aclose()


async def test_a_short_window_stops_at_the_last_page() -> None:
    seen: list[httpx.URL] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request.url)
        return httpx.Response(200, text=page(2, [card("https://www.visitrovaniemi.fi/event/a/", "A", "2026-12-05")]))

    out = await VisitRovaniemi(delay=0, transport=httpx.MockTransport(handler)).upcoming(date(2026, 12, 4), 3)
    assert out is not None and [e["name"] for e in out["events"]] == ["A"] and len(seen) == 1


async def test_a_broken_listing_is_none_and_not_kept_and_a_broken_later_page_keeps_the_first(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[dict[str, Any]] = []
    monkeypatch.setattr(events, "emit", lambda event, attrs=None: calls.append(attrs or {}))
    state = {"down": True}

    def handler(request: httpx.Request) -> httpx.Response:
        if state["down"]:
            raise httpx.ConnectTimeout("slow", request=request)
        if request.url.params.get("override-page") == "2":
            return httpx.Response(503, text="busy")
        return httpx.Response(200, text=page(20, [card("https://www.visitrovaniemi.fi/event/a/", "A", "2026-12-05")]))

    live = VisitRovaniemi(delay=0, transport=httpx.MockTransport(handler))
    assert await live.upcoming(date(2026, 12, 4)) is None
    state["down"] = False
    out = await live.upcoming(date(2026, 12, 4))
    assert out is not None and [e["name"] for e in out["events"]] == ["A"]  # the failure was not kept
    assert [c["outcome"] for c in calls] == ["ConnectTimeout", "ok", "HTTP 503"]
    await live.upcoming(date(2026, 12, 4))
    assert len(calls) == 5  # a list cut short is not kept either: asked again
    assert (
        await VisitRovaniemi(
            delay=0, transport=httpx.MockTransport(lambda r: httpx.Response(200, text="<html>maintenance</html>"))
        ).upcoming(date(2026, 12, 4))
        is None
    )
    assert calls[-1]["outcome"] == "unreadable"


async def test_the_fake_has_a_december_of_events_with_site_links() -> None:
    out = await FakeEvents().upcoming(date(2026, 12, 4))
    assert out is not None and out["source"] == EVENTS_SOURCE and out["to"] == "2026-12-17"
    names = [e["name"] for e in out["events"]]
    assert names[0] == "Christmas market" and "Reindeer racing on the river ice" not in names
    assert names[-1] == "Northern lights photography exhibition"  # already running: after the ones that begin
    assert all(e["url"].startswith("https://www.visitrovaniemi.fi/") for e in out["events"])
    concerts = await FakeEvents().upcoming(date(2026, 12, 4), 14, "Concert")
    assert concerts is not None and [e["name"] for e in concerts["events"]] == [
        "Independence Day concert",
        "Chamber orchestra Christmas concert",
    ]
