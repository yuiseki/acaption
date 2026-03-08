from __future__ import annotations

import json
import socket
import threading
from pathlib import Path
from typing import Any, Callable


def build_overlay_ipc_line(payload: dict[str, Any]) -> bytes:
    return (json.dumps(payload, ensure_ascii=False) + "\n").encode("utf-8")


class OverlayWaitHandle:
    def __init__(self, thread: threading.Thread) -> None:
        self._thread = thread

    def wait(self, timeout: float | None = None) -> None:
        self._thread.join(timeout=timeout)


class AcaptionIpcClient:
    def __init__(
        self,
        *,
        enabled: bool,
        host: str,
        port: int,
        timeout_sec: float,
        logger: Callable[[str], None],
    ) -> None:
        self.enabled = enabled
        self.host = host
        self.port = int(port)
        self.timeout_sec = float(timeout_sec)
        self.log = logger

    @property
    def endpoint(self) -> str:
        return f"{self.host}:{self.port}"

    def prepare(self) -> None:
        if not self.enabled:
            return
        self.log(f"caption overlay IPC enabled: {self.endpoint} timeoutSec={self.timeout_sec:.1f}")

    def _request(self, payload: dict[str, Any], *, timeout_sec: float | None = None) -> dict[str, Any]:
        if not self.enabled:
            raise RuntimeError("caption overlay IPC disabled")
        timeout = float(timeout_sec if timeout_sec is not None else self.timeout_sec)
        with socket.create_connection((self.host, self.port), timeout=timeout) as sock:
            sock.settimeout(timeout)
            sock.sendall(build_overlay_ipc_line(payload))
            sock.shutdown(socket.SHUT_WR)
            chunks: list[bytes] = []
            while True:
                try:
                    part = sock.recv(4096)
                except socket.timeout as exc:
                    raise RuntimeError(
                        f"overlay IPC timeout waiting response from {self.endpoint}"
                    ) from exc
                if not part:
                    break
                chunks.append(part)
                if b"\n" in part:
                    break
        raw = b"".join(chunks).strip()
        if not raw:
            raise RuntimeError("overlay IPC empty response")
        try:
            response = json.loads(raw.decode("utf-8"))
        except Exception as exc:  # pragma: no cover - defensive decode error path
            raise RuntimeError(f"overlay IPC invalid JSON response: {raw[:200]!r}") from exc
        if not bool(response.get("ok", False)):
            message = response.get("error") or "unknown overlay IPC error"
            raise RuntimeError(f"overlay IPC request failed: {message}")
        return response

    def speak(self, *, text: str, wav_path: Path, wait: bool = False) -> OverlayWaitHandle | None:
        payload = {
            "type": "speak",
            "text": str(text),
            "wav_path": str(wav_path),
            "wait": True,
        }
        timeout = max(self.timeout_sec, 45.0)
        if wait:
            self._request(payload, timeout_sec=timeout)
            return None

        def _runner() -> None:
            try:
                self._request(payload, timeout_sec=timeout)
            except Exception as exc:  # pragma: no cover - environment dependent
                self.log(f"overlay speak request error: {exc}")

        thread = threading.Thread(target=_runner, name="caption-overlay-ipc-speak", daemon=True)
        thread.start()
        return OverlayWaitHandle(thread)

    def notify(self, *, text: str, duration_ms: int) -> None:
        payload = {
            "type": "notify",
            "text": str(text),
            "duration_ms": max(300, int(duration_ms)),
        }
        self._request(payload, timeout_sec=max(self.timeout_sec, 5.0))
