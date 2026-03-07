import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type Server, type Socket } from 'node:net';
import { join } from 'node:path';

import {
  BrowserWindow,
  app,
  ipcMain,
  type BrowserWindowConstructorOptions,
} from 'electron';

import type {
  OverlayJobFailedPayload,
  OverlayJobStatusPayload,
  OverlayRendererCommand,
} from '../shared/events';
import {
  DEFAULT_OVERLAY_PORT,
  parseOverlayRequestLine,
  type OverlayRequest,
} from '../shared/ipc';

import { isRequestSupportedByAcaption } from './ipc-runtime';
import { shouldUseRendererDevServer } from './runtime-options';
import { buildOverlayWindowOptions } from './window';

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
};

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((nextResolve, nextReject) => {
    resolve = nextResolve;
    reject = nextReject;
  });
  return { promise, resolve, reject };
}

class SequentialJobQueue {
  private tail: Promise<void> = Promise.resolve();

  enqueue<T>(job: () => Promise<T>): Promise<T> {
    const next = this.tail.then(job, job);
    this.tail = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }
}

export class AcaptionRuntime {
  private readonly isDev = shouldUseRendererDevServer(process.env);
  private readonly queue = new SequentialJobQueue();
  private readonly pendingJobs = new Map<
    string,
    {
      deferred: Deferred<void>;
      timeout: NodeJS.Timeout;
    }
  >();
  private readonly rendererReady = createDeferred<void>();
  private readonly overlayWindow: BrowserWindow;
  private server: Server | null = null;

  constructor() {
    const preloadPath = join(__dirname, '../preload/index.js');
    const options = buildOverlayWindowOptions();
    this.overlayWindow = new BrowserWindow({
      ...options,
      webPreferences: {
        ...options.webPreferences,
        preload: preloadPath,
      },
    } satisfies BrowserWindowConstructorOptions);

    this.overlayWindow.setAlwaysOnTop(true, 'screen-saver');
    this.overlayWindow.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
    });
    this.overlayWindow.webContents.on('did-start-loading', () => {
      // The preload bridge signals readiness again after each reload.
      if (!this.rendererReadySettled) {
        return;
      }
    });
  }

  private rendererReadySettled = false;

  async init(): Promise<void> {
    this.registerIpcHandlers();
    if (this.isDev) {
      const rendererUrl = process.env.VITE_DEV_SERVER_URL;
      if (!rendererUrl) {
        throw new Error('missing VITE_DEV_SERVER_URL');
      }
      await this.overlayWindow.loadURL(rendererUrl);
    } else {
      await this.overlayWindow.loadFile(
        join(__dirname, '../renderer/index.html'),
      );
    }
  }

  async playDemo(): Promise<void> {
    const request: OverlayRequest = {
      type: 'speak',
      text: '動作確認をしています',
      wavPath: this.resolveDemoWavPath(),
      wait: true,
    };
    await this.queue.enqueue(async () => {
      await this.dispatchRequest(request);
    });
  }

  async startServer(): Promise<void> {
    if (this.server) {
      return;
    }

    const host = process.env.CAPTION_OVERLAY_IPC_HOST ?? '127.0.0.1';
    const port = Number.parseInt(
      process.env.CAPTION_OVERLAY_IPC_PORT ?? String(DEFAULT_OVERLAY_PORT),
      10,
    );

    this.server = createServer((socket) => {
      void this.handleSocket(socket);
    });

    await new Promise<void>((resolve, reject) => {
      this.server?.once('error', reject);
      this.server?.listen(port, host, () => {
        this.server?.off('error', reject);
        resolve();
      });
    });
  }

  async stop(): Promise<void> {
    for (const { timeout } of this.pendingJobs.values()) {
      clearTimeout(timeout);
    }
    this.pendingJobs.clear();

    await new Promise<void>((resolve) => {
      if (!this.server) {
        resolve();
        return;
      }
      this.server.close(() => resolve());
      this.server = null;
    });
  }

  private registerIpcHandlers(): void {
    ipcMain.removeHandler('overlay:renderer-ready');
    ipcMain.removeHandler('overlay:job-complete');
    ipcMain.removeHandler('overlay:job-failed');
    ipcMain.removeHandler('overlay:play-demo');

    ipcMain.handle('overlay:renderer-ready', async () => {
      if (!this.rendererReadySettled) {
        this.rendererReady.resolve();
        this.rendererReadySettled = true;
      }
      return { ok: true };
    });

    ipcMain.handle(
      'overlay:job-complete',
      async (_event, payload: OverlayJobStatusPayload) => {
        this.resolvePendingJob(payload.jobId);
        return { ok: true };
      },
    );

    ipcMain.handle(
      'overlay:job-failed',
      async (_event, payload: OverlayJobFailedPayload) => {
        this.rejectPendingJob(payload.jobId, payload.message);
        return { ok: true };
      },
    );

    ipcMain.handle('overlay:play-demo', async () => {
      await this.playDemo();
      return { ok: true };
    });
  }

  private resolveDemoWavPath(): string {
    if (this.isDev) {
      return join(app.getAppPath(), 'public/assets/demo-voice.wav');
    }
    return join(app.getAppPath(), 'dist/renderer/assets/demo-voice.wav');
  }

  private async handleSocket(socket: Socket): Promise<void> {
    socket.setEncoding('utf8');
    socket.setTimeout(5000);

    let buffer = '';
    let handled = false;

    const finalize = async (line: string): Promise<void> => {
      if (handled) {
        return;
      }
      handled = true;
      try {
        const request = parseOverlayRequestLine(line);
        if (!isRequestSupportedByAcaption(request)) {
          throw new Error(
            'acaption is caption-only; lock screen requests are unsupported',
          );
        }

        const queued = this.queue.enqueue(async () => {
          await this.dispatchRequest(request);
        });

        if (request.type === 'speak' && request.wait) {
          await queued;
        } else {
          void queued.catch((error: unknown) => {
            const message =
              error instanceof Error ? error.message : String(error);
            void this.showError(message);
          });
        }

        this.writeSocketResponse(socket, {
          ok: true,
          queued: true,
          error: null,
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : String(error);
        this.writeSocketResponse(socket, {
          ok: false,
          queued: false,
          error: message,
        });
      }
    };

    socket.on('data', (chunk) => {
      buffer += chunk;
      const newlineIndex = buffer.indexOf('\n');
      if (newlineIndex >= 0) {
        socket.pause();
        void finalize(buffer.slice(0, newlineIndex));
      }
    });

    socket.on('end', () => {
      if (!handled && buffer.trim()) {
        void finalize(buffer);
      }
    });

    socket.on('timeout', () => {
      if (!handled) {
        this.writeSocketResponse(socket, {
          ok: false,
          queued: false,
          error: 'overlay IPC timeout waiting request',
        });
      }
    });

    socket.on('error', () => {
      socket.destroy();
    });
  }

  private writeSocketResponse(
    socket: Socket,
    payload: {
      ok: boolean;
      queued: boolean;
      error: string | null;
    },
  ): void {
    if (socket.destroyed) {
      return;
    }
    socket.end(`${JSON.stringify(payload)}\n`);
  }

  private async dispatchRequest(request: OverlayRequest): Promise<void> {
    if (request.type === 'speak') {
      await this.dispatchSpeak(request);
      return;
    }

    if (request.type === 'notify') {
      await this.dispatchNotify(request);
      return;
    }

    throw new Error(
      'acaption is caption-only; lock screen requests are unsupported',
    );
  }

  private async dispatchSpeak(
    request: Extract<OverlayRequest, { type: 'speak' }>,
  ): Promise<void> {
    const audioBase64 = (await readFile(request.wavPath)).toString('base64');
    const jobId = randomUUID();
    const completion = this.createPendingJob(jobId, 90000);

    await this.showOverlayWindow();
    await this.sendCommand({
      kind: 'speak',
      jobId,
      text: request.text,
      audioBase64,
    });

    await completion;
    this.hideOverlayWindow();
  }

  private async dispatchNotify(
    request: Extract<OverlayRequest, { type: 'notify' }>,
  ): Promise<void> {
    const jobId = randomUUID();
    const completion = this.createPendingJob(
      jobId,
      request.durationMs + 10000,
    );

    await this.showOverlayWindow();
    await this.sendCommand({
      kind: 'notify',
      jobId,
      text: request.text,
      durationMs: request.durationMs,
    });

    await completion;
    this.hideOverlayWindow();
  }

  private async sendCommand(command: OverlayRendererCommand): Promise<void> {
    await this.rendererReady.promise;
    this.overlayWindow.webContents.send('overlay:command', command);
  }

  private async showOverlayWindow(): Promise<void> {
    await this.rendererReady.promise;
    this.overlayWindow.setAlwaysOnTop(true, 'screen-saver');
    this.overlayWindow.showInactive();
    this.overlayWindow.moveTop();
  }

  private hideOverlayWindow(): void {
    this.overlayWindow.hide();
  }

  private createPendingJob(jobId: string, timeoutMs: number): Promise<void> {
    const deferred = createDeferred<void>();
    const timeout = setTimeout(() => {
      this.rejectPendingJob(jobId, 'renderer job timed out');
    }, timeoutMs);
    this.pendingJobs.set(jobId, { deferred, timeout });
    return deferred.promise;
  }

  private resolvePendingJob(jobId: string): void {
    const pending = this.pendingJobs.get(jobId);
    if (!pending) {
      return;
    }
    clearTimeout(pending.timeout);
    this.pendingJobs.delete(jobId);
    pending.deferred.resolve();
  }

  private rejectPendingJob(jobId: string, message: string): void {
    const pending = this.pendingJobs.get(jobId);
    if (!pending) {
      return;
    }
    clearTimeout(pending.timeout);
    this.pendingJobs.delete(jobId);
    pending.deferred.reject(new Error(message));
  }

  private async showError(message: string): Promise<void> {
    await this.showOverlayWindow();
    await this.sendCommand({
      kind: 'error',
      message,
    });
    setTimeout(() => {
      this.hideOverlayWindow();
    }, 3200);
  }
}
