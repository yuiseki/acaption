import type { BrowserWindowConstructorOptions } from 'electron';

export function buildOverlayWindowOptions(): BrowserWindowConstructorOptions {
  return {
    width: 3400,
    height: 360,
    x: 348,
    y: 1700,
    resizable: false,
    maximizable: false,
    minimizable: false,
    closable: true,
    fullscreen: false,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    show: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: '',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
      backgroundThrottling: false,
    },
  };
}
