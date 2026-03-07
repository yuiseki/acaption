import type { OverlayApi } from '@/shared/overlay-api';

declare global {
  interface Window {
    overlayApi: OverlayApi;
  }
}

export {};
