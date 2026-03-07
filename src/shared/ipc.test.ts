import { describe, expect, it } from 'vitest';

import {
  DEFAULT_NOTIFY_DURATION_MS,
  DEFAULT_OVERLAY_PORT,
  parseOverlayRequestLine,
} from './ipc';

describe('parseOverlayRequestLine', () => {
  it('parses speak requests', () => {
    const result = parseOverlayRequestLine(
      '{"type":"speak","text":"承知しました","wav_path":"/tmp/ack.wav","wait":true}',
    );

    expect(result).toEqual({
      type: 'speak',
      text: '承知しました',
      wavPath: '/tmp/ack.wav',
      wait: true,
    });
  });

  it('clamps notify duration', () => {
    const result = parseOverlayRequestLine(
      '{"type":"notify","text":"完了","duration_ms":999999}',
    );

    expect(result).toEqual({
      type: 'notify',
      text: '完了',
      durationMs: 15000,
    });
  });

  it('uses default notify duration when omitted', () => {
    const result = parseOverlayRequestLine('{"type":"notify","text":"完了"}');

    expect(result).toEqual({
      type: 'notify',
      text: '完了',
      durationMs: DEFAULT_NOTIFY_DURATION_MS,
    });
  });

  it('rejects blank speak text', () => {
    expect(() =>
      parseOverlayRequestLine('{"type":"speak","text":" ","wav_path":"/tmp/a.wav"}'),
    ).toThrowError('speak request missing text');
  });

  it('keeps lock screen requests parseable for compatibility', () => {
    const result = parseOverlayRequestLine('{"type":"lock_screen_hide"}');

    expect(result).toEqual({
      type: 'lock_screen_hide',
    });
  });
});

describe('overlay defaults', () => {
  it('uses an alternate port while acaption is under development', () => {
    expect(DEFAULT_OVERLAY_PORT).toBe(47842);
  });
});
