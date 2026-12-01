import { privateNotePlaceholder } from './note-privacy-view.js';
import { bindNoteProtection } from './note-vault-ui.js';
import { extension } from './platform.js';
import { api } from './api.js';
import { icon, esc, toast, applyTheme } from './ui.js';
import { enhanceNotes } from './note-tools.js';
import { renderAudioNotes } from './audio-notes.js';
import { safeUrl } from './core.js';
import { openTranslation } from './translation-ui.js';
const query = new URL(location.href).searchParams,
  id = query.get('id'),
  highlightId = query.get('highlight') || '',
  sourceTab = Number(query.get('tab')) || 0;
const root = document.querySelector('#app');
let audioCleanup = () => {};
async function initTranslation(id) {
  const text = await api('take-translation', { id });
  const settings = await api('preferences');
  applyTheme(settings.theme);
  document.title = 'Translate a selection — Margin';
  root.innerHTML = `<header class="reader-bar"><div class="brand">${icon('logo', 30)}margin</div></header><main class="capture-page"><h1>Translate a selection</h1><p>Choose an output language and translation provider. Your selection stays on this device until you start an online translation.</p><button type="button" class="primary" id="translate-selection">Open translation</button></main>`;
  const open = () => openTranslation({ text });
  root.querySelector('#translate-selection').onclick = () =>
    open().catch((error) => toast(error.message));
  await open();
}
async function init() {
  if (query.has('translate')) return initTranslation(query.get('translate'));
  audioCleanup();
  const state = await api('snapshot'),
    page = state.pages.find((p) => p.id === id);
  if (!page) throw new Error('This source no longer exists. Open a new quick note.');
  applyTheme(state.settings.theme);
  document.title = 'Quick note — ' + page.title;
  root.innerHTML = `<header class="reader-bar"><div class="brand">${icon('logo', 30)}margin <span class="muted small">/ quick notes</span></div><button id="source">Back to source</button><button id="library">Library</button></header><main class="capture-page"><span class="eyebrow">Keep reading. Capture an idea.</span><h1>${esc(page.title)}</h1><p class="muted small">${highlightId ? 'Attached to the selected highlight.' : 'Notes and audio are attached to this source.'} Keep this tab open while recording; you can switch back and highlight the source.</p><form id="quick-form"><div class="modal-body"><label class="field">Quick note<textarea name="note" dir="auto" rows="5" placeholder="Type a thought, record your voice, or dictate…"></textarea></label></div><div class="row wrap"><button type="submit" class="primary">Save note & audio</button><span id="save-status" class="muted small" role="status"></span></div></form><div class="section-label">Saved voice notes</div><div id="saved-audio"></div></main>`;
  const form = root.querySelector('form');
  const target = highlightId ? state.highlights.find((h) => h.id === highlightId) : page;
  const showProtection = () => {
    if (root.querySelector('[data-capture-private]')) return;
    form.querySelector('[name=note]').value = '';
    form.hidden = true;
    const locked = document.createElement('section');
    locked.dataset.capturePrivate = '';
    locked.innerHTML = privateNotePlaceholder(target, highlightId ? 'highlights' : 'pages');
    form.before(locked);
    bindNoteProtection(locked, init);
  };
  if (target?.noteLock) showProtection();
  enhanceNotes(form);
  if (query.get('mode') === 'voice' && !target?.noteLock)
    form.querySelector('.note-assist').open = true;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const b = form.querySelector('[type=submit]');
    b.disabled = true;
    try {
      let tasks = [];
      form.dispatchEvent(new CustomEvent('margin-before-submit', { detail: { tasks } }));
      await Promise.all(tasks);
      const field = form.querySelector('[name=note]');
      const note = field.value;
      if (note.trim()) await api('append-note', { pageId: id, highlightId, text: note });
      field.value = '';
      field.dispatchEvent(new Event('input', { bubbles: true }));
      tasks = [];
      form.dispatchEvent(
        new CustomEvent('margin-save-attachments', {
          detail: { tasks, target: { pageId: id, highlightId } },
        }),
      );
      await Promise.all(tasks);
      root.querySelector('#save-status').textContent = 'Saved locally. You can keep adding notes.';
      await loadAudio();
    } catch (error) {
      root.querySelector('#save-status').textContent = error.message;
    } finally {
      b.disabled = false;
    }
  };
  root.querySelector('#library').onclick = () => api('open-library', { id });
  root.querySelector('#source').onclick = async () => {
    if (sourceTab) {
      try {
        await extension.tabs.update(sourceTab, { active: true });
        return;
      } catch {}
    }
    if (safeUrl(page.url)) await extension.tabs.create({ url: page.url });
    else toast('This is a standalone note. Open the library to read it.');
  };
  await loadAudio();
}
async function loadAudio() {
  audioCleanup();
  audioCleanup = await renderAudioNotes(root.querySelector('#saved-audio'), {
    pageId: id,
    highlightId,
  });
}
extension.storage.onChanged.addListener((changes) => {
  if (!changes.revision || query.has('translate')) return;
  api('note-protection-status', {
    kind: highlightId ? 'highlights' : 'pages',
    id: highlightId || id,
  })
    .then((status) => {
      const masked = !!root.querySelector('[data-capture-private]');
      if (status.locked !== masked) init().catch((error) => toast(error.message));
    })
    .catch(() => {});
});
window.addEventListener('pagehide', () => audioCleanup(), { once: true });
init().catch((e) => (root.innerHTML = `<p class="loading">${esc(e.message)}</p>`));
