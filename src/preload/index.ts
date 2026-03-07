import { contextBridge, ipcRenderer } from 'electron';

import type {
  OverlayJobFailedPayload,
  OverlayJobStatusPayload,
  OverlayRendererCommand,
} from '../shared/events';
import type { OverlayApi } from '../shared/overlay-api';

const overlayApi: OverlayApi = {
  onCommand(listener) {
    const wrapped = (
      _event: Electron.IpcRendererEvent,
      payload: OverlayRendererCommand,
    ) => {
      listener(payload);
    };
    ipcRenderer.on('overlay:command', wrapped);
    return () => {
      ipcRenderer.removeListener('overlay:command', wrapped);
    };
  },
  rendererReady() {
    return ipcRenderer.invoke('overlay:renderer-ready');
  },
  completeJob(payload: OverlayJobStatusPayload) {
    return ipcRenderer.invoke('overlay:job-complete', payload);
  },
  failJob(payload: OverlayJobFailedPayload) {
    return ipcRenderer.invoke('overlay:job-failed', payload);
  },
  playDemo() {
    return ipcRenderer.invoke('overlay:play-demo');
  },
};

contextBridge.exposeInMainWorld('overlayApi', overlayApi);
