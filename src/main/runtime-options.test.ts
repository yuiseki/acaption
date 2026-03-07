import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadRuntimeOptions } from './runtime-options';

describe('loadRuntimeOptions', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('defaults demo mode off', () => {
    const options = loadRuntimeOptions();

    expect(options.autoDemo).toBe(false);
    expect(options.demoExit).toBe(false);
  });

  it('enables auto demo and exit from environment flags', () => {
    vi.stubEnv('CAPTION_OVERLAY_AUTODEMO', '1');
    vi.stubEnv('CAPTION_OVERLAY_DEMO_EXIT', 'true');

    const options = loadRuntimeOptions();

    expect(options.autoDemo).toBe(true);
    expect(options.demoExit).toBe(true);
  });
});
