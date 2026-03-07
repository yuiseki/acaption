import { app } from 'electron';

import { AcaptionRuntime } from './runtime';
import { loadRuntimeOptions } from './runtime-options';

app.commandLine.appendSwitch(
  'autoplay-policy',
  'no-user-gesture-required',
);
app.commandLine.appendSwitch('no-sandbox');

let runtime: AcaptionRuntime | null = null;
const runtimeOptions = loadRuntimeOptions();

async function bootstrap(): Promise<void> {
  runtime = new AcaptionRuntime();
  await runtime.init();
  await runtime.startServer();
  if (runtimeOptions.autoDemo) {
    try {
      await runtime.playDemo();
    } finally {
      if (runtimeOptions.demoExit) {
        app.quit();
      }
    }
  }
}

app.whenReady().then(() => {
  void bootstrap().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    app.exit(1);
  });
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('before-quit', () => {
  if (runtime) {
    void runtime.stop();
  }
});
