# acaption

Electron + React + TypeScript で実装した caption-only overlay です。

## Current Scope

- `tmp/tauri-caption-overlay-poc` の caption 表示のみを移植
- lock screen 機能は非搭載
- 互換 TCP IPC は `speak` / `notify` のみサポート
- 開発中の既定ポートは `127.0.0.1:47842`

## Commands

```bash
npm install
npm test
npm run build
npm run dev
npm run demo
```

`npm run demo` は desktop session の `DISPLAY` / `XAUTHORITY` を自動検出し、build 後に demo 音声を 1 回表示して自動で終了します。

明示指定したい場合:

```bash
CAPTION_OVERLAY_DISPLAY=:0 \
CAPTION_OVERLAY_XAUTHORITY=/run/user/1000/gdm/Xauthority \
npm run demo
```

## IPC

1 行 JSON を TCP で送ります。

### `speak`

```json
{"type":"speak","text":"承知しました","wav_path":"/tmp/ack.wav","wait":true}
```

- `wav_path` の WAV を Electron renderer で再生します
- caption 表示は 500ms pre-roll / 500ms post-roll を維持します
- `wait: true` の場合、再生完了までレスポンスを返しません

### `notify`

```json
{"type":"notify","text":"完了","duration_ms":2400}
```

- duration は `600ms` から `15000ms` に clamp されます

## Notes

- `lock_screen_show` / `lock_screen_hide` は意図的に拒否します
- 実 display 上での透明ウィンドウ、GPU、always-on-top は手動検証が必要です
- 既存系との切り替えは E2E 段階で `CAPTION_OVERLAY_IPC_PORT` を差し替える想定です
