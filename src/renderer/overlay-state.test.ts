import { describe, expect, it } from 'vitest';

import {
  createInitialOverlayState,
  overlayReducer,
} from './overlay-state';

describe('overlayReducer', () => {
  it('shows a speak caption and marks the overlay busy', () => {
    const initialState = createInitialOverlayState();

    const nextState = overlayReducer(initialState, {
      type: 'caption/show',
      text: '動作確認をしています',
      mode: 'speak',
    });

    expect(nextState.visible).toBe(true);
    expect(nextState.busy).toBe(true);
    expect(nextState.text).toBe('動作確認をしています');
    expect(nextState.mode).toBe('speak');
  });

  it('hides the caption and clears transient state', () => {
    const visibleState = overlayReducer(createInitialOverlayState(), {
      type: 'caption/show',
      text: '通知',
      mode: 'notify',
    });

    const nextState = overlayReducer(visibleState, {
      type: 'caption/hide',
    });

    expect(nextState.visible).toBe(false);
    expect(nextState.busy).toBe(false);
    expect(nextState.level).toBe(0);
  });

  it('converts errors into visible overlay text', () => {
    const nextState = overlayReducer(createInitialOverlayState(), {
      type: 'caption/error',
      message: 'wav not found',
    });

    expect(nextState.visible).toBe(true);
    expect(nextState.busy).toBe(false);
    expect(nextState.text).toBe('ERROR: wav not found');
    expect(nextState.mode).toBe('error');
  });
});
