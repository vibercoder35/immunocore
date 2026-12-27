import type { RegisterSWOptions } from 'vite-plugin-pwa/types';

export type { RegisterSWOptions };

export interface UpdateServiceWorkerCall {
  reloadPage: boolean | undefined;
}

export interface PwaRegisterMockState {
  registerCalls: RegisterSWOptions[];
  lastOptions: RegisterSWOptions | null;
  updateCalls: UpdateServiceWorkerCall[];
}

const state: PwaRegisterMockState = {
  registerCalls: [],
  lastOptions: null,
  updateCalls: [],
};

let updateImplementation:
  | ((reloadPage?: boolean) => Promise<void> | void)
  | null = null;

export function registerSW(
  options: RegisterSWOptions = {},
): (reloadPage?: boolean) => Promise<void> {
  state.registerCalls.push(options);
  state.lastOptions = options;

  return async (reloadPage?: boolean): Promise<void> => {
    state.updateCalls.push({ reloadPage });
    if (updateImplementation) {
      await updateImplementation(reloadPage);
    }
  };
}

export function getPwaRegisterMockState(): Readonly<PwaRegisterMockState> {
  return state;
}

export function setUpdateServiceWorkerImplementation(
  fn: ((reloadPage?: boolean) => Promise<void> | void) | null,
): void {
  updateImplementation = fn;
}

export function triggerNeedRefresh(): void {
  state.lastOptions?.onNeedRefresh?.();
}

export function triggerOfflineReady(): void {
  state.lastOptions?.onOfflineReady?.();
}

export function triggerNeedReload(): void {
  state.lastOptions?.onNeedReload?.();
}

export function triggerRegisteredSW(
  swScriptUrl = '/sw.js',
  registration?: ServiceWorkerRegistration,
): void {
  if (state.lastOptions?.onRegisteredSW) {
    state.lastOptions.onRegisteredSW(swScriptUrl, registration);
  } else {
    state.lastOptions?.onRegistered?.(registration);
  }
}

export function triggerRegisterError(error: unknown): void {
  state.lastOptions?.onRegisterError?.(error);
}

export function resetPwaRegisterMock(): void {
  state.registerCalls.length = 0;
  state.lastOptions = null;
  state.updateCalls.length = 0;
  updateImplementation = null;
}
