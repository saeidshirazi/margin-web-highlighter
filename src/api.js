import {
  extensionContext,
  isInvalidatedContextError,
  updatedContextError,
} from './extension-context.js';
import { extension } from './platform.js';
export async function api(type, payload = {}) {
  if (!extensionContext.check()) throw updatedContextError();
  let response;
  try {
    response = await extension.runtime.sendMessage({ type, payload });
  } catch (error) {
    if (isInvalidatedContextError(error) || !extensionContext.check()) {
      extensionContext.invalidate();
      throw updatedContextError();
    }
    throw error;
  }
  if (!response?.ok)
    throw new Error(
      response?.error === 'Unknown request'
        ? 'This action is unavailable in the running version of Margin. Reload Margin on your browser’s extensions page, then refresh this tab.'
        : response?.error ||
            'Margin could not connect. Reload this tab after updating the extension.',
    );
  return response.data;
}
export function download(name, data, type = 'text/plain') {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
