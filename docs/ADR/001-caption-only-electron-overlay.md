# ADR 001: Caption-Only Electron Overlay

## Status

Accepted

## Context

- `tmp/tauri-caption-overlay-poc` は lock screen と caption overlay を同居させていた
- caption overlay 側は GPU 利用の都合で Tauri/WebKitGTK から Electron/Chromium へ移したい
- lock screen 側は既存 bridge を継続利用するため、`acaption` では一切扱わない

## Decision

- `repos/acaption` を Electron + React + TypeScript で新規実装する
- caption UI レイアウトと visualizer 表現は `tauri-caption-overlay-poc` を踏襲する
- caption IPC は newline-delimited JSON over TCP を維持する
- 既定ポートは移行期間中だけ `47842` を使う
- `lock_screen_show` / `lock_screen_hide` は parse はできても実行は拒否する

## Consequences

- `voice_command_loop` 側の caption 呼び出し契約はほぼ維持できる
- lock screen の既存運用へ影響を与えない
- 透明ウィンドウ、Chromium の GPU 使用、always-on-top の実動確認は GUI 上の手動検証が必要
