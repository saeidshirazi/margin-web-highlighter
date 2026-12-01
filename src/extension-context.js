import { extension } from './platform.js';

export const EXTENSION_UPDATED_MESSAGE =
  'Margin was updated or reloaded. Refresh this page to reconnect. Your saved notes have not been removed.';
export const isInvalidatedContextError = (error) =>
  /extension context invalidated/i.test(String(error?.message || error));

export function createExtensionContext(readRuntime) {
  let originalId;
  try {
    originalId = readRuntime()?.id;
  } catch {
    /* checked before the first operation */
  }
  let invalidated = false;
  const listeners = new Set();
  const invalidate = () => {
    if (invalidated) return;
    invalidated = true;
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        /* continue cleanup */
      }
    }
    listeners.clear();
  };
  const check = () => {
    if (invalidated) return false;
    try {
      const runtime = readRuntime();
      if (
        !runtime ||
        typeof runtime.sendMessage !== 'function' ||
        (originalId && runtime.id !== originalId)
      ) {
        invalidate();
        return false;
      }
    } catch {
      invalidate();
      return false;
    }
    return true;
  };
  const subscribe = (listener) => {
    if (invalidated) listener();
    else listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const watch = () => {
    const timer = setInterval(check, 800);
    const unsubscribe = subscribe(() => clearInterval(timer));
    check();
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  };
  return { check, invalidate, subscribe, watch };
}
export const extensionContext = createExtensionContext(() => extension?.runtime);
export function updatedContextError() {
  const error = new Error(EXTENSION_UPDATED_MESSAGE);
  error.code = 'EXTENSION_UPDATED';
  return error;
}
