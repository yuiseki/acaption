export type OverlayMode = 'idle' | 'speak' | 'notify' | 'error';

export type OverlayState = {
  visible: boolean;
  busy: boolean;
  text: string;
  level: number;
  mode: OverlayMode;
};

export type OverlayAction =
  | {
      type: 'caption/show';
      text: string;
      mode: Exclude<OverlayMode, 'idle' | 'error'>;
    }
  | {
      type: 'caption/hide';
    }
  | {
      type: 'caption/error';
      message: string;
    }
  | {
      type: 'caption/level';
      level: number;
    };

export function createInitialOverlayState(): OverlayState {
  return {
    visible: false,
    busy: false,
    text: '',
    level: 0,
    mode: 'idle',
  };
}

export function overlayReducer(
  state: OverlayState,
  action: OverlayAction,
): OverlayState {
  switch (action.type) {
    case 'caption/show':
      return {
        visible: true,
        busy: true,
        text: action.text,
        level: 0,
        mode: action.mode,
      };
    case 'caption/hide':
      return {
        ...state,
        visible: false,
        busy: false,
        level: 0,
        mode: 'idle',
      };
    case 'caption/error':
      return {
        visible: true,
        busy: false,
        text: `ERROR: ${action.message}`,
        level: 0,
        mode: 'error',
      };
    case 'caption/level':
      return {
        ...state,
        level: Math.max(0, Math.min(1, action.level)),
      };
    default:
      return state;
  }
}
