import type {
  OverlayJobFailedPayload,
  OverlayJobStatusPayload,
  OverlayRendererCommand,
} from './events';

export type OverlayApi = {
  onCommand: (
    listener: (command: OverlayRendererCommand) => void,
  ) => () => void;
  rendererReady: () => Promise<{ ok: boolean }>;
  completeJob: (
    payload: OverlayJobStatusPayload,
  ) => Promise<{ ok: boolean }>;
  failJob: (
    payload: OverlayJobFailedPayload,
  ) => Promise<{ ok: boolean }>;
  playDemo: () => Promise<{ ok: boolean }>;
};
