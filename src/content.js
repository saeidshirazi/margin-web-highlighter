import { extensionContext, EXTENSION_UPDATED_MESSAGE } from './extension-context.js';
import { showExtensionUpdateNotice } from './extension-update-notice.js';
import { extension } from './platform.js';
import { Readability } from '@mozilla/readability';
import DOMPurify from 'dompurify';
import { api } from './api.js';
import { createAnnotator } from './annotator.js';
let currentUrl = location.href,
  controller,
  disabled = false,
  generation = 0,
  urlTimer,
  stopContextWatch;
function article() {
  const clone = document.cloneNode(true);
  clone.querySelectorAll('[data-margin-ui]').forEach((n) => n.remove());
  const parsed = new Readability(clone).parse();
  const content = DOMPurify.sanitize(
    parsed?.content ||
      document.querySelector('article,main')?.innerHTML ||
      '<p>' + DOMPurify.sanitize(document.body.innerText) + '</p>',
    {
      ALLOWED_TAGS: [
        'p',
        'div',
        'span',
        'h1',
        'h2',
        'h3',
        'h4',
        'ul',
        'ol',
        'li',
        'blockquote',
        'pre',
        'code',
        'em',
        'strong',
        'b',
        'i',
        'br',
        'hr',
        'table',
        'thead',
        'tbody',
        'tr',
        'th',
        'td',
        'a',
      ],
      ALLOWED_ATTR: [],
    },
  );
  return {
    article: content,
    text:
      parsed?.textContent ||
      document.querySelector('article,main')?.innerText ||
      document.body.innerText,
    byline: parsed?.byline || '',
  };
}
function transcript() {
  if (!/(^|\.)youtube\.com$/.test(location.hostname)) return [];
  return [...document.querySelectorAll('ytd-transcript-segment-renderer')]
    .map((el) => ({
      time: el.querySelector('.segment-timestamp')?.textContent.trim() || '',
      text: el.querySelector('.segment-text')?.textContent.trim() || '',
    }))
    .filter((x) => x.text);
}
async function save(bookmarked, reader = false) {
  const segments = transcript();
  return api('save-page', {
    url: location.href,
    title: document.title,
    ...(bookmarked ? { bookmarked: true } : {}),
    ...(reader ? article() : {}),
    ...(segments.length
      ? {
          type: 'youtube',
          transcript: segments,
          text: segments.map((x) => x.time + ' ' + x.text).join('\n'),
        }
      : {}),
  });
}
async function start() {
  const version = ++generation;
  const data = await api('page-data', { url: location.href });
  if (version !== generation || !extensionContext.check()) return;
  disabled = data.settings.disabledSites.includes(location.hostname);
  controller?.dispose();
  controller = null;
  if (disabled) return;
  controller = createAnnotator({
    load: () => api('page-data', { url: location.href }),
    create: async (input) => {
      const page = await save();
      return api('add-highlight', { ...input, pageId: page.id });
    },
    update: (id, patch, draftToken) => api('update-highlight', { id, patch, draftToken }),
    repair: (id, input) => api('repair-highlight', { id, ...input }),
    remove: (id) => api('delete-highlight', { id }),
    restore: (item) => api('restore-highlight', { item }),
    onLibrary: async (privateTarget = {}) => {
      const { page } = await api('page-data', { url: location.href });
      await api('open-library', { id: page?.id, ...privateTarget });
    },
    onReader: async () => {
      const p = await save(false, true);
      await api('open-reader', { id: p.id });
    },
    onPanel: () => api('open-panel'),
    onColor: (color) => api('set-color', { color }),
    onProofread: (text) => api('proofread-note', { text }),
    onNoteDraft: (id, draft) => api('note-draft', { id, ...draft }),
    onCapture: (mode, item) =>
      api('open-capture', { mode, title: document.title, highlightId: item?.id }),
  });
}
const onMessage = (message, _sender, reply) => {
  const safeReply = (response) => {
    try {
      reply(response);
    } catch {
      /* the receiver may have reloaded */
    }
  };
  if (!extensionContext.check()) {
    safeReply({ ok: false, error: EXTENSION_UPDATED_MESSAGE });
    return false;
  }
  (async () => {
    if (message.action === 'status') return { disabled, url: location.href, title: document.title };
    if (message.action === 'video-status' || message.action === 'video-seek') {
      if (!/(^|\.)youtube\.com$/.test(location.hostname)) return null;
      const video = document.querySelector('video');
      if (message.action === 'video-seek' && video && Number.isFinite(message.seconds))
        video.currentTime = Math.max(0, message.seconds);
      return {
        url: location.href,
        currentTime: video?.currentTime || 0,
        playing: video ? !video.paused : false,
      };
    }
    if (message.action === 'bookmark') {
      const page = await save(true);
      controller?.toast('Page saved to your library');
      return page;
    }
    if (message.action === 'reader') {
      const page = await save(false, true);
      await api('open-reader', { id: page.id });
      return page;
    }
    if (message.action === 'capture') {
      return save(false, true);
    }
    if (message.action === 'focus') {
      controller?.focus(message.id);
      return true;
    }
    if (message.action === 'repair') {
      if (!controller)
        throw new Error('Reload this source and resume Margin before repairing a highlight.');
      return controller.startRepair(message.id);
    }
    if (disabled) throw new Error('Margin is paused on this site. Resume it in the popup.');
    await controller?.action(message.action);
    return true;
  })()
    .then((data) => safeReply({ ok: true, data }))
    .catch((e) => safeReply({ ok: false, error: e.message }));
  return true;
};
const onStorage = (changes) => {
  if (!extensionContext.check()) return;
  if (changes.revision) {
    api('page-data', { url: location.href })
      .then((data) => {
        if (!extensionContext.check()) return;
        const now = data.settings.disabledSites.includes(location.hostname);
        if (now !== disabled) return start();
        return controller?.refresh();
      })
      .catch(() => {});
  }
};
extensionContext.subscribe(() => {
  generation++;
  const draft = controller?.annotationDraft() || '';
  controller?.dispose();
  controller = null;
  clearInterval(urlTimer);
  stopContextWatch?.();
  try {
    extension.runtime.onMessage.removeListener(onMessage);
  } catch {
    /* revoked context */
  }
  try {
    extension.storage.onChanged.removeListener(onStorage);
  } catch {
    /* revoked context */
  }
  showExtensionUpdateNotice(draft);
});
if (extensionContext.check()) {
  extension.runtime.onMessage.addListener(onMessage);
  extension.storage.onChanged.addListener(onStorage);
}
stopContextWatch = extensionContext.watch();
// Handles single-page navigation while keeping highlights tied to the current URL.
if (extensionContext.check())
  urlTimer = setInterval(() => {
    if (!extensionContext.check()) return;
    if (currentUrl !== location.href) {
      currentUrl = location.href;
      start().catch(() => {});
    }
  }, 800);
start().catch(() => {});
