import { describe, expect, it } from 'vitest';

import { buildOverlayWindowOptions } from './window';

describe('buildOverlayWindowOptions', () => {
  it('matches the existing overlay geometry and transparency defaults', () => {
    const options = buildOverlayWindowOptions();

    expect(options.width).toBe(3400);
    expect(options.height).toBe(360);
    expect(options.x).toBe(348);
    expect(options.y).toBe(1700);
    expect(options.transparent).toBe(true);
    expect(options.frame).toBe(false);
    expect(options.skipTaskbar).toBe(true);
    expect(options.focusable).toBe(false);
  });
});
