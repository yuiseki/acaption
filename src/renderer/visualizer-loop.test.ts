import { describe, expect, it, vi } from 'vitest';

import { ensureVisualizerFrame } from './visualizer-loop';

describe('ensureVisualizerFrame', () => {
  it('schedules a frame when the loop is idle', () => {
    const requestFrame = vi.fn(() => 42);

    const rafId = ensureVisualizerFrame({
      rafId: 0,
      requestFrame,
      drawFrame: vi.fn(),
    });

    expect(rafId).toBe(42);
    expect(requestFrame).toHaveBeenCalledTimes(1);
  });

  it('does not schedule another frame when one is already pending', () => {
    const requestFrame = vi.fn(() => 42);

    const rafId = ensureVisualizerFrame({
      rafId: 9,
      requestFrame,
      drawFrame: vi.fn(),
    });

    expect(rafId).toBe(9);
    expect(requestFrame).not.toHaveBeenCalled();
  });
});
