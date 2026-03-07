import { describe, expect, it } from 'vitest';

import { isRequestSupportedByAcaption } from './ipc-runtime';

describe('isRequestSupportedByAcaption', () => {
  it('supports speak and notify requests', () => {
    expect(
      isRequestSupportedByAcaption({
        type: 'speak',
        text: '承知しました',
        wavPath: '/tmp/ack.wav',
        wait: true,
      }),
    ).toBe(true);

    expect(
      isRequestSupportedByAcaption({
        type: 'notify',
        text: '完了',
        durationMs: 2400,
      }),
    ).toBe(true);
  });

  it('rejects lock screen requests because acaption is caption-only', () => {
    expect(
      isRequestSupportedByAcaption({
        type: 'lock_screen_show',
        text: 'SYSTEM LOCKED',
      }),
    ).toBe(false);
  });
});
