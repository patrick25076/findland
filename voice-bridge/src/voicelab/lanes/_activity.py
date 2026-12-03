
import os
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass
from typing import ClassVar

SpeechDetectorFactory = Callable[[], Callable[[bytes], float]]

FRAME_MS = 32
SILENCE_MS = int(os.getenv("VOICELAB_CLIENT_VAD_SILENCE_MS", "800") or 800)
QUIET_FRAMES = max(1, round(SILENCE_MS / FRAME_MS))


@dataclass(frozen=True)
class ActivityBoundary:
    kind: str
    speech_ms: float = 0


class ClientActivity:
    frame_bytes = 1024
    settings: ClassVar[dict[str, str | float]] = {
        "mode": "client",
        "frame_ms": FRAME_MS,
        "speech_start_ms": 64,
        "silence_ms": QUIET_FRAMES * FRAME_MS,
        "prefix_ms": 416,
        "threshold": 0.5,
    }

    def __init__(self, detector: Callable[[bytes], float]) -> None:
        self.detector = detector
        self._buffer = bytearray()
        self._prefix: deque[bytes] = deque(maxlen=13)
        self._active = False
        self._speech = 0
        self._quiet = 0
        self._voiced_frames = 0

    def process(self, pcm: bytes) -> list[bytes | ActivityBoundary]:
        self._buffer.extend(pcm)
        messages: list[bytes | ActivityBoundary] = []
        while len(self._buffer) >= self.frame_bytes:
            frame = bytes(self._buffer[: self.frame_bytes])
            del self._buffer[: self.frame_bytes]
            voiced = bool(self.detector(frame) >= 0.5)
            self._speech = self._speech + 1 if voiced else 0
            if not self._active:
                self._prefix.append(frame)
                if self._speech >= 2:
                    self._active = True
                    self._quiet = 0
                    self._voiced_frames = self._speech
                    messages.extend((ActivityBoundary("start"), *self._prefix))
                    self._prefix.clear()
            else:
                messages.append(frame)
                self._voiced_frames += int(voiced)
                self._quiet = 0 if voiced else self._quiet + 1
                if self._quiet >= QUIET_FRAMES:
                    messages.append(ActivityBoundary("end", self._voiced_frames * FRAME_MS))
                    self._active = False
                    self._speech = 0
                    self._prefix.clear()
        return messages
