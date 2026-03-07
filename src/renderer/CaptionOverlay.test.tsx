// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CaptionOverlay } from './CaptionOverlay';
import type { OverlayState } from './overlay-state';

function buildState(overrides: Partial<OverlayState> = {}): OverlayState {
  return {
    visible: false,
    busy: false,
    text: '',
    level: 0,
    mode: 'idle',
    ...overrides,
  };
}

describe('CaptionOverlay', () => {
  it('renders a hidden caption shell while idle', () => {
    render(<CaptionOverlay state={buildState()} />);

    expect(screen.getByTestId('caption-shell')).toHaveClass('hidden');
  });

  it('renders the active caption text', () => {
    render(
      <CaptionOverlay
        state={buildState({
          visible: true,
          busy: true,
          text: '動作確認をしています',
          mode: 'speak',
        })}
      />,
    );

    expect(screen.getByText('動作確認をしています')).toBeInTheDocument();
    expect(screen.getByTestId('caption-shell')).not.toHaveClass('hidden');
  });
});
