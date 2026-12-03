
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import ClassVar


@dataclass(frozen=True)
class CallStart:

    call_id: str
    stream_id: str | None
    inbound_encoding: str
    inbound_rate: int
    outbound_encoding: str
    outbound_rate: int
    custom: dict[str, str]


@dataclass(frozen=True)
class InboundMedia:

    payload: bytes


@dataclass(frozen=True)
class Dtmf:
    digit: str


@dataclass(frozen=True)
class CallStop:
    reason: str | None = None


@dataclass(frozen=True)
class CarrierNoop:

    kind: str = ""


CarrierEvent = CallStart | InboundMedia | Dtmf | CallStop | CarrierNoop


class CarrierSerializer(ABC):

    name: ClassVar[str]

    @abstractmethod
    def parse(self, raw: str | bytes) -> CarrierEvent:
        pass

    @abstractmethod
    def media(self, payload: bytes) -> str:
        pass

    @abstractmethod
    def clear(self) -> str | None:
        pass

    def mark(self, name: str) -> str | None:
        return None

    def hangup(self) -> str | None:
        return None

    def transcript(self, role: str, text: str, final: bool) -> str | None:
        return None
