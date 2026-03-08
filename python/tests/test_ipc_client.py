from __future__ import annotations

import json
import socket
import sys
from pathlib import Path
from unittest import mock

import pytest


ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
if str(SRC) not in sys.path:
    sys.path.insert(0, str(SRC))

from acaption.ipc_client import AcaptionIpcClient, OverlayWaitHandle, build_overlay_ipc_line


class _FakeSocket:
    def __init__(self, response: bytes) -> None:
        self.response = response
        self.sent = b""
        self.timeout: float | None = None
        self.shutdown_called = False

    def __enter__(self) -> "_FakeSocket":
        return self

    def __exit__(self, exc_type, exc, tb) -> None:  # noqa: ANN001
        return None

    def settimeout(self, timeout: float) -> None:
        self.timeout = timeout

    def sendall(self, data: bytes) -> None:
        self.sent += data

    def shutdown(self, how: int) -> None:
        assert how == socket.SHUT_WR
        self.shutdown_called = True

    def recv(self, _size: int) -> bytes:
        response, self.response = self.response, b""
        return response


def test_build_overlay_ipc_line_encodes_jsonl() -> None:
    line = build_overlay_ipc_line({"type": "notify", "text": "hello", "duration_ms": 1200})
    assert line.endswith(b"\n")
    assert json.loads(line.decode("utf-8")) == {
        "type": "notify",
        "text": "hello",
        "duration_ms": 1200,
    }


def test_request_sends_jsonl_and_parses_ok_response() -> None:
    fake_socket = _FakeSocket(b'{"ok": true, "queued": true}\n')

    with mock.patch("acaption.ipc_client.socket.create_connection", return_value=fake_socket):
        client = AcaptionIpcClient(
            enabled=True,
            host="127.0.0.1",
            port=47832,
            timeout_sec=2.0,
            logger=lambda _msg: None,
        )

        response = client._request({"type": "notify", "text": "done", "duration_ms": 900})

    assert response["ok"] is True
    assert fake_socket.timeout == 2.0
    assert fake_socket.shutdown_called is True
    assert json.loads(fake_socket.sent.decode("utf-8")) == {
        "type": "notify",
        "text": "done",
        "duration_ms": 900,
    }


def test_speak_async_forces_wait_true_and_returns_wait_handle() -> None:
    client = AcaptionIpcClient(
        enabled=True,
        host="127.0.0.1",
        port=47832,
        timeout_sec=1.0,
        logger=lambda _msg: None,
    )
    payloads: list[tuple[dict[str, object], float | None]] = []

    def fake_request(payload: dict[str, object], *, timeout_sec: float | None = None) -> dict[str, object]:
        payloads.append((payload, timeout_sec))
        return {"ok": True}

    with mock.patch.object(client, "_request", side_effect=fake_request):
        handle = client.speak(text="承知しました", wav_path=Path("/tmp/ack.wav"), wait=False)
        assert isinstance(handle, OverlayWaitHandle)
        handle.wait(timeout=1.0)

    assert payloads == [
        (
            {
                "type": "speak",
                "text": "承知しました",
                "wav_path": "/tmp/ack.wav",
                "wait": True,
            },
            45.0,
        )
    ]


def test_notify_uses_at_least_300ms_timeout_request() -> None:
    client = AcaptionIpcClient(
        enabled=True,
        host="127.0.0.1",
        port=47832,
        timeout_sec=1.0,
        logger=lambda _msg: None,
    )

    with mock.patch.object(client, "_request", return_value={"ok": True}) as request_mock:
        client.notify(text="短い通知", duration_ms=10)

    request_mock.assert_called_once_with(
        {
            "type": "notify",
            "text": "短い通知",
            "duration_ms": 300,
        },
        timeout_sec=5.0,
    )


def test_request_raises_on_error_response() -> None:
    fake_socket = _FakeSocket(b'{"ok": false, "error": "boom"}\n')

    with mock.patch("acaption.ipc_client.socket.create_connection", return_value=fake_socket):
        client = AcaptionIpcClient(
            enabled=True,
            host="127.0.0.1",
            port=47832,
            timeout_sec=2.0,
            logger=lambda _msg: None,
        )
        with pytest.raises(RuntimeError, match="overlay IPC request failed: boom"):
            client._request({"type": "notify", "text": "x", "duration_ms": 900})
