
from __future__ import annotations

import asyncio
import contextlib
import time
from collections.abc import Callable
from types import TracebackType


class ResponseWatchdog:

    def __init__(self, timeout_s: float, on_hang: Callable[[], None]) -> None:
        if timeout_s <= 0:
            raise ValueError(f"watchdog timeout must be positive, got {timeout_s}")
        self.timeout_s = timeout_s
        self._on_hang = on_hang
        self.hangs = 0
        self.armed_at: float | None = None
        self._deadline: float | None = None
        self._wake = asyncio.Event()
        self._task: asyncio.Task[None] | None = None
        self._closing = False


    @property
    def armed(self) -> bool:
        return self._deadline is not None

    def expect_response(self) -> None:
        now = time.monotonic()
        self.armed_at = now
        self._deadline = now + self.timeout_s
        self._wake.set()

    def got_response(self) -> None:
        self._deadline = None
        self._wake.set()


    async def start(self) -> None:
        if self._task is None or self._task.done():
            self._closing = False
            self._task = asyncio.create_task(self._run(), name="voicelab-watchdog")

    async def aclose(self) -> None:
        self._closing = True
        self._deadline = None
        self._wake.set()
        task, self._task = self._task, None
        if task is not None and not task.done():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)

    async def __aenter__(self) -> ResponseWatchdog:
        await self.start()
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        await self.aclose()


    async def _run(self) -> None:
        while not self._closing:
            deadline = self._deadline
            if deadline is None:
                await self._wake.wait()
                self._wake.clear()
                continue

            remaining = deadline - time.monotonic()
            if remaining > 0:
                try:
                    await asyncio.wait_for(self._wake.wait(), remaining)
                except TimeoutError:
                    pass
                else:
                    self._wake.clear()
                    continue

            current = self._deadline
            if current is not None and time.monotonic() >= current:
                self._deadline = None
                self._fire()

    def _fire(self) -> None:
        self.hangs += 1
        with contextlib.suppress(Exception):
            self._on_hang()
