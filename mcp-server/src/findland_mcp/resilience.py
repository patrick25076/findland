"""A circuit breaker for our calls to the FindLand app, so a failing service is left alone, then tried again.

closed: calls go through. After `threshold` failures in a row the circuit opens for `cooldown` seconds. open:
nothing is sent; callers are told how long to wait. After the cooldown one call goes through (half-open):
success closes the circuit, failure opens it again. `clock` is for tests.
"""

import time
from collections.abc import Callable
from typing import Literal

State = Literal["closed", "open", "half_open"]


class CircuitBreaker:
    def __init__(self, *, threshold: int = 3, cooldown: float = 30.0, clock: Callable[[], float] = time.monotonic) -> None:
        self.threshold = threshold
        self.cooldown = cooldown
        self._clock = clock
        self._failures = 0
        self._opened_until = 0.0
        self._probing = False
        self._probe_at = 0.0

    @property
    def state(self) -> State:
        if self._failures < self.threshold:
            return "closed"
        return "half_open" if self._clock() >= self._opened_until else "open"

    def retry_in(self) -> float:
        return max(0.0, self._opened_until - self._clock())

    def allow(self) -> bool:
        s = self.state
        if s == "closed":
            return True
        if s == "half_open" and (not self._probing or self._clock() - self._probe_at > self.cooldown):
            self._probing = True  # one call tests the service; a probe never answered is replaced after a cooldown
            self._probe_at = self._clock()
            return True
        return False

    def success(self) -> None:
        self._failures = 0
        self._probing = False

    def failure(self, retry_after: float | None = None) -> None:
        self._failures += 1
        self._probing = False
        if self._failures >= self.threshold:
            self._opened_until = self._clock() + max(self.cooldown, retry_after or 0.0)
