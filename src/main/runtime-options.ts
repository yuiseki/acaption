export type RuntimeOptions = {
  autoDemo: boolean;
  demoExit: boolean;
};

function readBooleanEnv(name: string): boolean {
  const value = process.env[name]?.trim().toLowerCase();
  return value === '1' || value === 'true' || value === 'yes' || value === 'on';
}

export function loadRuntimeOptions(): RuntimeOptions {
  return {
    autoDemo: readBooleanEnv('CAPTION_OVERLAY_AUTODEMO'),
    demoExit: readBooleanEnv('CAPTION_OVERLAY_DEMO_EXIT'),
  };
}
