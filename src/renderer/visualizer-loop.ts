type EnsureVisualizerFrameArgs = {
  rafId: number;
  requestFrame: (callback: FrameRequestCallback) => number;
  drawFrame: FrameRequestCallback;
};

export function ensureVisualizerFrame({
  rafId,
  requestFrame,
  drawFrame,
}: EnsureVisualizerFrameArgs): number {
  if (rafId) {
    return rafId;
  }
  return requestFrame(drawFrame);
}
