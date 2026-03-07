export const DEFAULT_NOTIFY_DURATION_MS = 2400;
export const DEFAULT_OVERLAY_PORT = 47842;
export const NOTIFY_MIN_DURATION_MS = 600;
export const NOTIFY_MAX_DURATION_MS = 15000;

export type OverlayRequest =
  | {
      type: 'speak';
      text: string;
      wavPath: string;
      wait: boolean;
    }
  | {
      type: 'notify';
      text: string;
      durationMs: number;
    }
  | {
      type: 'lock_screen_show';
      text: string;
    }
  | {
      type: 'lock_screen_hide';
    };

type WireRequest = {
  type?: string;
  text?: string;
  wav_path?: string;
  wait?: boolean;
  duration_ms?: number;
};

function ensureString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function parseOverlayRequestLine(line: string): OverlayRequest {
  const trimmed = line.trim();
  if (!trimmed) {
    throw new Error('empty request');
  }

  let parsed: WireRequest;
  try {
    parsed = JSON.parse(trimmed) as WireRequest;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`invalid JSON request: ${reason}`);
  }

  switch (parsed.type) {
    case 'speak': {
      const text = ensureString(parsed.text);
      const wavPath = ensureString(parsed.wav_path);
      if (!text) {
        throw new Error('speak request missing text');
      }
      if (!wavPath) {
        throw new Error('speak request missing wav_path');
      }
      return {
        type: 'speak',
        text,
        wavPath,
        wait: parsed.wait ?? false,
      };
    }
    case 'notify': {
      const text = ensureString(parsed.text);
      if (!text) {
        throw new Error('notify request missing text');
      }
      const rawDuration = Number.isFinite(parsed.duration_ms)
        ? Number(parsed.duration_ms)
        : DEFAULT_NOTIFY_DURATION_MS;
      return {
        type: 'notify',
        text,
        durationMs: Math.min(
          NOTIFY_MAX_DURATION_MS,
          Math.max(NOTIFY_MIN_DURATION_MS, rawDuration),
        ),
      };
    }
    case 'lock_screen_show': {
      const text = ensureString(parsed.text);
      if (!text) {
        throw new Error('lock_screen_show request missing text');
      }
      return {
        type: 'lock_screen_show',
        text,
      };
    }
    case 'lock_screen_hide':
      return {
        type: 'lock_screen_hide',
      };
    default:
      throw new Error(`unsupported request type: ${String(parsed.type ?? '')}`);
  }
}
