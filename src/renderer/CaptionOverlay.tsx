import type { RefObject } from 'react';

import type { OverlayState } from './overlay-state';

type CaptionOverlayProps = {
  state: OverlayState;
  canvasRef?: RefObject<HTMLCanvasElement | null>;
  shellRef?: RefObject<HTMLDivElement | null>;
  onReplay?: () => void;
};

export function CaptionOverlay({
  state,
  canvasRef,
  shellRef,
  onReplay,
}: CaptionOverlayProps) {
  return (
    <main className="overlay-root">
      <div
        ref={shellRef}
        id="caption-shell"
        data-testid="caption-shell"
        className={`caption-shell${state.visible ? '' : ' hidden'}`}
        aria-live="polite"
      >
        <canvas
          ref={canvasRef}
          id="audio-visualizer"
          className="audio-visualizer"
          width={1400}
          height={96}
        />
        <p id="caption-line" className="caption-line">
          {state.text || '動作確認をしています'}
        </p>
      </div>

      <button
        id="replay-btn"
        className="debug-replay"
        type="button"
        onClick={onReplay}
        disabled={state.busy}
      >
        {state.busy ? 'Playing…' : 'Replay Sync Demo'}
      </button>
    </main>
  );
}
