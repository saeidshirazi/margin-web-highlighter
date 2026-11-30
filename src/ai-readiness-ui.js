import { aiReadiness } from './ai.js';

const probes = new WeakMap();

// Probe only: never download or create a session without a user action.
export function showAIReadiness(element, win = globalThis) {
  if (!element) return;
  const probe = (probes.get(element) || 0) + 1;
  probes.set(element, probe);
  element.textContent = 'Checking local AI…';
  Promise.all([aiReadiness('text', win), aiReadiness('summary', win)]).then(([text, summary]) => {
    if (element.isConnected && probes.get(element) === probe)
      element.textContent = `Text: ${text} · Summary: ${summary}`;
  });
}
