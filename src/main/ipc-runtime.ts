import type { OverlayRequest } from '../shared/ipc';

export function isRequestSupportedByAcaption(request: OverlayRequest): boolean {
  return request.type === 'speak' || request.type === 'notify';
}
