import { startTransition, useEffect, useReducer, useRef } from 'react';

import type { OverlayRendererCommand, SpeakCommand } from '@/shared/events';

import {
  LEVEL_FRAME_MS,
  POST_ROLL_MS,
  PRE_ROLL_MS,
  parseWavFile,
  toSpeakPlan,
} from './audio';
import { CaptionOverlay } from './CaptionOverlay';
import {
  createInitialOverlayState,
  overlayReducer,
} from './overlay-state';
import { ensureVisualizerFrame } from './visualizer-loop';

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes.buffer;
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function App() {
  const [state, dispatch] = useReducer(
    overlayReducer,
    undefined,
    createInitialOverlayState,
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const timerIdsRef = useRef<number[]>([]);
  const rafIdRef = useRef<number>(0);
  const runningRef = useRef(false);
  const currentLevelRef = useRef(0);
  const targetLevelRef = useRef(0);
  const drawVisualizerFrameRef = useRef<FrameRequestCallback | null>(null);

  const startVisualizer = () => {
    const drawFrame = drawVisualizerFrameRef.current;
    if (!drawFrame) {
      runningRef.current = true;
      return;
    }
    runningRef.current = true;
    rafIdRef.current = ensureVisualizerFrame({
      rafId: rafIdRef.current,
      requestFrame: window.requestAnimationFrame,
      drawFrame,
    });
  };

  const clearTimers = () => {
    for (const timerId of timerIdsRef.current) {
      window.clearTimeout(timerId);
    }
    timerIdsRef.current = [];
  };

  const clearAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current.load();
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  const clearVisualizer = () => {
    const canvas = canvasRef.current;
    const shell = shellRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (shell) {
      shell.style.setProperty('--pulse', '0');
    }
  };

  const stopVisualizer = () => {
    runningRef.current = false;
    targetLevelRef.current = 0;
  };

  const cancelPresentation = () => {
    clearTimers();
    stopVisualizer();
    clearAudio();
  };

  useEffect(() => {
    return () => {
      cancelPresentation();
      if (rafIdRef.current) {
        window.cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const resizeCanvas = () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    };

    const drawVisualizerFrame = () => {
      const canvas = canvasRef.current;
      const shell = shellRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !shell || !ctx) {
        rafIdRef.current = 0;
        return;
      }

      resizeCanvas();
      const width = canvas.width;
      const height = canvas.height;
      const midY = height / 2;

      ctx.clearRect(0, 0, width, height);

      currentLevelRef.current +=
        (targetLevelRef.current - currentLevelRef.current) * 0.35;
      const pulse = Math.min(
        1,
        Math.max(0, currentLevelRef.current * 1.8),
      );
      shell.style.setProperty('--pulse', String(pulse));

      ctx.fillStyle = 'rgba(30, 48, 100, 0.18)';
      ctx.fillRect(0, midY - 1.5, width, 3);

      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, 'rgba(61, 107, 191, 0.45)');
      gradient.addColorStop(0.35, 'rgba(122, 176, 240, 0.95)');
      gradient.addColorStop(0.7, 'rgba(180, 210, 255, 0.95)');
      gradient.addColorStop(1, 'rgba(61, 107, 191, 0.45)');

      ctx.strokeStyle = gradient;
      ctx.lineWidth = Math.max(2, Math.round(width / 600));
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();

      const points = 96;
      const stepX = width / (points - 1);
      const elapsedSec = performance.now() / 1000;
      for (let index = 0; index < points; index += 1) {
        const x = index * stepX;
        const phase = index * 0.45 + elapsedSec * 9;
        const envelope =
          0.25 + 0.75 * Math.sin((index / points) * Math.PI);
        const wiggle =
          Math.sin(phase) * 0.3 + Math.sin(phase * 0.37 + 1.2) * 0.2;
        const y =
          midY +
          wiggle *
            envelope *
            Math.max(0.05, currentLevelRef.current * 2.2) *
            (height * 0.38);
        if (index === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();

      const barWidth =
        width *
        Math.min(1, Math.max(0.03, currentLevelRef.current * 2.5));
      ctx.fillStyle = 'rgba(61, 107, 191, 0.35)';
      ctx.fillRect((width - barWidth) / 2, height - 8, barWidth, 4);

      if (runningRef.current || currentLevelRef.current > 0.005) {
        rafIdRef.current = window.requestAnimationFrame(
          drawVisualizerFrame,
        );
      } else {
        rafIdRef.current = 0;
        clearVisualizer();
      }
    };

    resizeCanvas();
    clearVisualizer();
    drawVisualizerFrameRef.current = drawVisualizerFrame;
    window.addEventListener('resize', resizeCanvas);
    rafIdRef.current = ensureVisualizerFrame({
      rafId: rafIdRef.current,
      requestFrame: window.requestAnimationFrame,
      drawFrame: drawVisualizerFrame,
    });

    return () => {
      window.removeEventListener('resize', resizeCanvas);
      drawVisualizerFrameRef.current = null;
      if (rafIdRef.current) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
    };
  }, []);

  const hideCaption = () => {
    stopVisualizer();
    startTransition(() => {
      dispatch({ type: 'caption/hide' });
    });
  };

  const runSpeakCommand = async (command: SpeakCommand) => {
    const audioBuffer = base64ToArrayBuffer(command.audioBase64);
    const parsed = parseWavFile(audioBuffer);
    const plan = toSpeakPlan(parsed);
    const objectUrl = URL.createObjectURL(
      new Blob([audioBuffer], { type: 'audio/wav' }),
    );
    const audio = new Audio(objectUrl);
    const completion = new Promise<void>((resolve, reject) => {
      const fail = (message: string) => {
        reject(new Error(message));
      };

      timerIdsRef.current.push(
        window.setTimeout(() => {
          void audio
            .play()
            .catch((error: unknown) => fail(toErrorMessage(error)));
        }, PRE_ROLL_MS),
      );

      plan.levels.forEach((level, index) => {
        timerIdsRef.current.push(
          window.setTimeout(() => {
            targetLevelRef.current = Math.max(0, Math.min(1, level));
          }, PRE_ROLL_MS + index * LEVEL_FRAME_MS),
        );
      });

      timerIdsRef.current.push(
        window.setTimeout(() => {
          fail('caption playback timed out');
        }, plan.visibleDurationMs + 5000),
      );

      audio.addEventListener(
        'ended',
        () => {
          timerIdsRef.current.push(
            window.setTimeout(() => {
              resolve();
            }, POST_ROLL_MS),
          );
        },
        { once: true },
      );

      audio.addEventListener(
        'error',
        () => {
          fail('audio playback failed');
        },
        { once: true },
      );
    });

    objectUrlRef.current = objectUrl;
    audioRef.current = audio;
    startVisualizer();

    startTransition(() => {
      dispatch({
        type: 'caption/show',
        text: command.text,
        mode: 'speak',
      });
    });

    await completion;
    hideCaption();
    clearTimers();
    clearAudio();
    await window.overlayApi.completeJob({ jobId: command.jobId });
  };

  const runNotifyCommand = async (
    command: Extract<OverlayRendererCommand, { kind: 'notify' }>,
  ) => {
    startTransition(() => {
      dispatch({
        type: 'caption/show',
        text: command.text,
        mode: 'notify',
      });
    });

    await new Promise<void>((resolve) => {
      timerIdsRef.current.push(
        window.setTimeout(() => {
          resolve();
        }, command.durationMs),
      );
    });

    hideCaption();
    clearTimers();
    await window.overlayApi.completeJob({ jobId: command.jobId });
  };

  const handleCommand = async (command: OverlayRendererCommand) => {
    cancelPresentation();

    try {
      if (command.kind === 'speak') {
        await runSpeakCommand(command);
        return;
      }

      if (command.kind === 'notify') {
        await runNotifyCommand(command);
        return;
      }

      startTransition(() => {
        dispatch({
          type: 'caption/error',
          message: command.message,
        });
      });
    } catch (error) {
      const message = toErrorMessage(error);
      startTransition(() => {
        dispatch({
          type: 'caption/error',
          message,
        });
      });
      if ('jobId' in command) {
        await window.overlayApi.failJob({
          jobId: command.jobId,
          message,
        });
      }
    }
  };

  useEffect(() => {
    void window.overlayApi.rendererReady();
    const unsubscribe = window.overlayApi.onCommand((command) => {
      void handleCommand(command);
    });
    return unsubscribe;
  }, []);

  return (
    <CaptionOverlay
      state={state}
      canvasRef={canvasRef}
      shellRef={shellRef}
      onReplay={() => {
        void window.overlayApi.playDemo();
      }}
    />
  );
}
