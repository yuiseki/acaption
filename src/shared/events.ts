export type SpeakCommand = {
  kind: 'speak';
  jobId: string;
  text: string;
  audioBase64: string;
};

export type NotifyCommand = {
  kind: 'notify';
  jobId: string;
  text: string;
  durationMs: number;
};

export type ErrorCommand = {
  kind: 'error';
  message: string;
};

export type OverlayRendererCommand =
  | SpeakCommand
  | NotifyCommand
  | ErrorCommand;

export type OverlayJobStatusPayload = {
  jobId: string;
};

export type OverlayJobFailedPayload = {
  jobId: string;
  message: string;
};
