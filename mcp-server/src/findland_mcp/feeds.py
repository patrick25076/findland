"""The connector's own open-data feeds beyond townnow.py, in one bundle so the tools take one argument: FMI's
snow and magnetometers, Visit Rovaniemi's events (names, dates and links only), Wikidata sights, SYKE's protected
areas and Digitransit's buses. Each is optional: a feed that is None makes its tool say it is off."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import date
from typing import Any

from findland_mcp.events import Events, FakeEvents, VisitRovaniemi
from findland_mcp.fmi import FakeGround, FmiGround, Ground
from findland_mcp.nature import FakeNature, Nature, Syke
from findland_mcp.sights import FakeSights, Sights, Wikidata
from findland_mcp.transit import PLACES, Digitransit, FakeTransit, Transit


@dataclass(frozen=True)
class Feeds:
    ground: Ground | None = None
    events: Events | None = None
    sights: Sights | None = None
    nature: Nature | None = None
    transit: Transit | None = None

    @classmethod
    def live(cls, *, transit_key: str | None) -> Feeds:
        return cls(ground=FmiGround(), events=VisitRovaniemi(), sights=Wikidata(), nature=Syke(), transit=Digitransit(transit_key))

    @classmethod
    def fake(cls) -> Feeds:
        return cls(ground=FakeGround(), events=FakeEvents(), sights=FakeSights(), nature=FakeNature(), transit=FakeTransit())

    async def warm(self, today: date) -> None:
        """Read the slow feeds once at start, so the first person to ask does not wait for them. Failures stay quiet:
        the tool reads again when asked."""
        centre = PLACES["centre"]
        jobs: list[Any] = []
        if self.events is not None:
            jobs.append(self.events.upcoming(today, 7))
        if self.sights is not None:
            jobs.append(self.sights.near(float(centre["lat"]), float(centre["lng"])))
        if self.nature is not None:
            jobs.append(self.nature.near(float(centre["lat"]), float(centre["lng"]), km=150))
        await asyncio.gather(*jobs, return_exceptions=True)

    async def aclose(self) -> None:
        for feed in (self.ground, self.events, self.sights, self.nature, self.transit):
            close: Any = getattr(feed, "aclose", None)
            if close is not None:
                await close()


def is_fake(feed: object) -> bool:
    return type(feed).__name__.startswith("Fake")
