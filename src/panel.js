import { privateNotePlaceholder, noteProtectionButton } from './note-privacy-view.js';
import {
  bindNoteProtection,
  openPrivateNote,
  watchPlainNoteEditor,
  lockPrivateNotes,
} from './note-vault-ui.js';
import {
  researchSources,
  researchPrompt,
  attributedAnswer,
  citationNotice,
} from './research-assistant.js';
import { renderCitedAnswer } from './research-assistant-ui.js';
import { showAIReadiness } from './ai-readiness-ui.js';
import { extension } from './platform.js';
import { renderMarkdown } from './markup.js';
import { api } from './api.js';
import { icon, esc, toast, dialog, field, applyTheme } from './ui.js';
import { toMarkdown } from './core.js';
import { renderAudioNotes } from './audio-notes.js';
import { openReadAloud } from './read-aloud.js';
import { createDictation, speechAvailability } from './speech.js';
import { localAI, hasLocalAI } from './ai.js';
let releaseAudio = () => {};
let quickDictation;
let panelAIController;
const root = document.querySelector('#app');
let tab;
let renderVersion = 0;
const quickDrafts = new Map();
async function send(action, id) {
  try {
    return await extension.tabs.sendMessage(tab.id, { action, id });
  } catch {
    throw new Error('Reload this web page to activate Margin.');
  }
}
async function render() {
  const version = ++renderVersion;
  releaseAudio();
  quickDictation?.dispose();
  quickDictation = null;
  panelAIController?.abort();
  panelAIController = null;
  [tab] = await extension.tabs.query({ active: true, currentWindow: true });
  let url = tab?.url;
  try {
    url = (await send('status'))?.data?.url || url;
  } catch {}
  if (!url || !/^https?:|^file:/.test(url)) {
    root.innerHTML =
      '<div class="panel"><h2>Your page sidebar</h2><p class="muted">Open a website to view its highlights here. PDFs and saved articles have their own viewer in the library.</p><button id="library">Open library</button></div>';
    root.querySelector('#library').onclick = () => api('open-library');
    return;
  }
  const data = await api('page-data', { url });
  if (version !== renderVersion) return;
  applyTheme(data.settings.theme);
  root.innerHTML = `<div class="panel"><div class="row between"><div class="brand">${icon('logo', 24)}margin</div><button class="icon-btn" id="library" aria-label="Open library">${icon('external')}</button></div><h1>${esc(data.page?.title || tab.title || 'This page')}</h1><p class="muted small">${data.highlights.length} highlights · saved on your device</p><div class="row wrap"><button id="save">${icon('bookmark', 15)}Save</button><button id="reader">${icon('book', 15)}Reader</button><button id="quick">${icon('flash', 15)}Quick</button><button id="note">+ Page note</button><button id="copy">Copy</button></div><section class="quick-inline"><label class="field">Quick note<textarea id="quick-note-text" rows="3" placeholder="Capture a thought while highlighting…" dir="auto">${esc(quickDrafts.get(url) || '')}</textarea></label><div class="row wrap"><button id="quick-note-save" class="primary">Save quick note</button><button id="quick-dictate" type="button" class="quick-mic-btn" title="Voice to text" aria-label="Voice to text">${icon('mic', 15)} <span>Dictate</span></button><button id="record-voice">Record / dictate</button><button id="read-aloud">Read aloud</button></div><p id="quick-status" class="muted small" role="status"></p></section><section class="ai-panel-section"><div class="row between"><strong class="small" style="display:flex;align-items:center;gap:5px">${icon('spark', 14)} On-Device AI</strong><button id="ai-page-summary" type="button" class="ghost small ai-btn" title="Summarize current page with local AI">${icon('spark', 12)} Summary</button></div><div class="ai-prompt-row row" style="margin-top:8px"><input id="ai-page-query" type="text" placeholder="Ask about this page…" dir="auto" style="flex:1" /><button id="ai-page-ask" type="button" class="primary small" style="min-width:48px">Ask</button></div><p id="ai-readiness" class="muted small" role="status"></p><button id="ai-stop" type="button" hidden>Stop generation</button><p id="ai-panel-status" class="muted small" role="status" style="margin:4px 0 0 0"></p><div id="ai-panel-output" class="ai-panel-card" hidden><div class="row between" style="margin-bottom:6px"><strong class="muted small" id="ai-output-title">Answer</strong><div class="row" style="gap:4px"><button id="ai-copy-output" class="ghost small">Copy</button><button id="ai-save-output" class="ghost small">Save to note</button></div></div><div id="ai-output-content" class="note-preview small"></div></div></section><div id="page-audio"></div>${data.page ? `<section class="annotation"><div class="row between"><strong>Page note</strong>${data.page.noteLock ? '' : noteProtectionButton(data.page, 'pages')}</div><div class="note-preview">${data.page.noteLock ? privateNotePlaceholder(data.page, 'pages') : renderMarkdown(data.page.note || '')}</div></section>` : ''}${data.highlights.map((h) => `<article class="annotation" style="--highlight:${h.color}"><blockquote>${esc(h.noteLock ? 'Private quote' : h.text)}</blockquote><div class="note-preview">${h.noteLock ? privateNotePlaceholder(h, 'highlights') : renderMarkdown(h.note || '')}</div><div class="tags">${h.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div><div class="row" style="margin-top:10px"><button class="ghost small" data-focus="${esc(h.id)}">Find on page</button><button class="ghost small" data-edit="${esc(h.id)}">${h.noteLock ? 'Unlock note' : 'Edit'}</button>${h.noteLock ? '' : noteProtectionButton(h, 'highlights')}</div></article>`).join('')}${data.highlights.length ? '' : '<div class="empty" style="margin-top:25px;padding:20px;min-height:210px"><h3>A thought worth keeping?</h3><p class="small">Select text on this page and choose a color. It will appear here automatically.</p></div>'}</div>`;
  bindNoteProtection(root, render);
  root.querySelector('#library').onclick = () => api('open-library', { id: data.page?.id });
  root.querySelector('#quick-note-text').oninput = (e) => quickDrafts.set(url, e.target.value);
  const speechSupported = !!(globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition);
  const quickDictateBtn = root.querySelector('#quick-dictate');
  if (!speechSupported) {
    quickDictateBtn.disabled = true;
    quickDictateBtn.title =
      'Dictation is not available in this browser. Use Record / dictate instead.';
  } else {
    quickDictateBtn.onclick = async () => {
      const field = root.querySelector('#quick-note-text');
      const status = root.querySelector('#quick-status');
      if (!quickDictation) {
        quickDictation = createDictation({
          field,
          onState: (state) => {
            quickDictateBtn.classList.toggle('recording', state.active);
            quickDictateBtn.setAttribute('aria-pressed', state.active ? 'true' : 'false');
            quickDictateBtn.querySelector('span').textContent = state.active ? 'Stop' : 'Dictate';
            quickDictateBtn.title = state.active ? 'Listening… Click to stop' : 'Voice to text';
            status.textContent = state.message;
          },
        });
      }
      if (quickDictation.active) {
        await quickDictation.stop();
      } else {
        try {
          if (navigator.mediaDevices?.getUserMedia) {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            stream.getTracks().forEach((track) => track.stop());
          }
          const lang = data.settings.voiceLanguage || 'en-US';
          let mode = 'local';
          try {
            const avail = await speechAvailability(lang);
            if (!avail.ready) mode = 'browser';
          } catch {
            mode = 'browser';
          }
          await quickDictation.start({ language: lang, mode, onlineConsent: true });
        } catch (e) {
          status.textContent = e.message;
        }
      }
    };
  }
  root.querySelector('#quick-note-save').onclick = async () => {
    await quickDictation?.stop().catch(() => {});
    const text = root.querySelector('#quick-note-text').value;
    if (!text.trim()) return;
    try {
      const p = data.page || (await api('save-page', { url, title: tab.title || url }));
      await api('append-note', { pageId: p.id, text });
      quickDrafts.delete(url);
      await render();
    } catch (e) {
      root.querySelector('#quick-status').textContent = e.message;
    }
  };
  root.querySelector('#record-voice').onclick = () =>
    api('open-capture', {
      pageId: data.page?.id,
      url,
      title: data.page?.title || tab.title,
      tabId: tab.id,
      mode: 'voice',
    }).catch((e) => toast(e.message));
  root.querySelector('#read-aloud').onclick = () =>
    openReadAloud(
      data.page?.text ||
        data.highlights
          .filter((h) => !h.noteLock)
          .map((h) => h.text)
          .join('\n'),
    );
  if (data.page)
    renderAudioNotes(root.querySelector('#page-audio'), { pageId: data.page.id })
      .then((fn) => (releaseAudio = fn))
      .catch((e) => toast(e.message));
  const aiSummaryBtn = root.querySelector('#ai-page-summary');
  const aiAskBtn = root.querySelector('#ai-page-ask');
  const aiQueryInput = root.querySelector('#ai-page-query');
  const aiStatus = root.querySelector('#ai-panel-status');
  const aiOutput = root.querySelector('#ai-panel-output');
  const aiOutputTitle = root.querySelector('#ai-output-title');
  const aiOutputContent = root.querySelector('#ai-output-content');
  const aiCopyBtn = root.querySelector('#ai-copy-output');
  const aiSaveBtn = root.querySelector('#ai-save-output');
  showAIReadiness(root.querySelector('#ai-readiness'));
  const aiStop = root.querySelector('#ai-stop');
  aiStop.onclick = () => {
    panelAIController?.abort();
    aiStatus.textContent = 'Generation stopped. You can try again.';
    aiStop.disabled = true;
  };
  let currentAIResult = '';
  let currentAITitle = '';
  let currentSources = [];

  const getPageText = async () => {
    if (data.page?.text) return data.page.text;
    try {
      const res = await send('capture');
      if (res?.data?.text) return res.data.text;
      if (res?.text) return res.text;
    } catch {}
    const highlightText = data.highlights
      .filter((h) => !h.noteLock)
      .map((h) => h.text)
      .join('\n\n');
    if (highlightText) return highlightText;
    throw new Error('Save this page or select text first to use On-Device AI.');
  };

  const runPanelAI = async (kind, question = '') => {
    if (!hasLocalAI(kind === 'summary' ? 'summary' : 'text')) {
      aiStatus.textContent =
        'On-device AI is unavailable in this browser. Use Chrome with Gemini Nano.';
      return;
    }
    if (panelAIController || version !== renderVersion) return;
    panelAIController = new AbortController();
    const controller = panelAIController;
    const signal = controller.signal;
    aiStop.hidden = false;
    aiStop.disabled = false;
    aiSummaryBtn.disabled = true;
    aiAskBtn.disabled = true;
    aiStatus.textContent = kind === 'summary' ? 'Summarizing page locally…' : 'Thinking locally…';
    currentAIResult = '';
    aiCopyBtn.disabled = true;
    aiSaveBtn.disabled = true;
    aiOutput.hidden = true;
    aiOutputContent.textContent = '';
    currentAITitle = kind === 'summary' ? 'Page Summary' : `Q: ${question}`;
    aiOutputTitle.textContent = currentAITitle;
    try {
      const pageText = await getPageText();
      signal.throwIfAborted();
      currentSources =
        kind === 'chat'
          ? researchSources(
              [data.page || { id: 'current', title: tab.title || url, url, text: pageText }],
              data.highlights,
              { includePageText: true },
            ).sources
          : [];
      const res = await localAI(
        kind === 'chat' ? 'research' : kind,
        kind === 'chat' ? researchPrompt('ask', currentSources, question) : pageText,
        question,
        (s) => {
          // Show progress only when output hasn't started streaming yet.
          if (!signal.aborted && aiOutput.hidden) aiStatus.textContent = s;
        },
        signal,
        globalThis,
        {
          // Stream text into the output card word-by-word so users see it immediately.
          onChunk: (chunk) => {
            if (signal.aborted) return;
            currentAIResult = chunk.trim();
            aiOutputContent.innerHTML = renderMarkdown(currentAIResult);
            aiOutput.hidden = false;
            aiStatus.textContent = '';
          },
        },
      );
      if (signal.aborted) return;
      // Finalise (non-streaming path sets result here; streaming already set it).
      currentAIResult = (res || '').trim();
      if (kind === 'chat')
        renderCitedAnswer(aiOutputContent, currentAIResult, currentSources, (source) => {
          if (source.highlight) send('focus', source.highlight.id).catch((e) => toast(e.message));
          else if (data.page)
            extension.tabs
              .create({
                url:
                  extension.runtime.getURL('reader.html') +
                  '?' +
                  new URLSearchParams({ id: data.page.id, query: source.text.slice(0, 80) }),
              })
              .catch((e) => toast(e.message));
          else send('reader').catch((e) => toast(e.message));
        });
      else aiOutputContent.innerHTML = renderMarkdown(currentAIResult);
      aiOutput.hidden = false;
      aiStatus.textContent = kind === 'chat' ? citationNotice(currentAIResult, currentSources) : '';
      aiCopyBtn.disabled = !currentAIResult;
      aiSaveBtn.disabled = !currentAIResult;
    } catch (err) {
      if (!signal.aborted) {
        aiStatus.textContent = err.message;
      }
    } finally {
      if (panelAIController === controller) panelAIController = null;
      if (version === renderVersion) {
        showAIReadiness(root.querySelector('#ai-readiness'));
        aiStop.hidden = true;
        aiSummaryBtn.disabled = false;
        aiAskBtn.disabled = false;
      }
    }
  };

  aiSummaryBtn.onclick = () => runPanelAI('summary').catch((e) => toast(e.message));
  aiAskBtn.onclick = () => {
    const q = aiQueryInput.value.trim();
    if (!q) return;
    runPanelAI('chat', q).catch((e) => toast(e.message));
  };
  aiQueryInput.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      aiAskBtn.click();
    }
  };
  aiCopyBtn.onclick = async () => {
    if (!currentAIResult) return;
    await navigator.clipboard.writeText(currentAIResult);
    toast('Copied to clipboard');
  };
  aiSaveBtn.onclick = async () => {
    if (!currentAIResult) return;
    try {
      const p = data.page || (await api('save-page', { url, title: tab.title || url }));
      await api('append-note', {
        pageId: p.id,
        text: `### ${currentAITitle}\n\n${currentSources.length ? attributedAnswer(currentAIResult, currentSources) : currentAIResult}`,
      });
      toast('Saved to page note');
      await render();
    } catch (e) {
      toast(e.message);
    }
  };
  for (const [id, action] of [
    ['save', 'bookmark'],
    ['reader', 'reader'],
    ['quick', 'quick'],
  ])
    root.querySelector('#' + id).onclick = () =>
      send(action)
        .then((r) => {
          if (!r.ok) throw new Error(r.error);
          if (id === 'save') render();
        })
        .catch((e) => toast(e.message));
  root.querySelector('#copy').onclick = async () => {
    if (!data.page) return toast('Save this page first');
    await navigator.clipboard.writeText(toMarkdown([data.page], data.highlights));
    toast('Markdown copied');
  };
  root.querySelector('#note').onclick = () => {
    if (data.page?.noteLock)
      return openPrivateNote('pages', data.page.id, render).catch((e) => {
        if (e.name !== 'AbortError') toast(e.message);
      });
    const modal = dialog({
      title: 'Page note',
      body: `<label class="field">Note · Markdown<textarea name="note">${esc(data.page?.note || '')}</textarea></label>${field('Tags', 'tags', data.page?.tags.join(', ') || '')}`,
      onSubmit: async (f) => {
        const saved = await api('save-page', {
          url,
          title: data.page?.title || tab.title,
          ...Object.fromEntries(f),
        });
        await render();
        return { pageId: saved.id };
      },
    });
    if (data.page) watchPlainNoteEditor(modal, 'pages', data.page.id, render);
  };
  root
    .querySelectorAll('[data-focus]')
    .forEach((b) => (b.onclick = () => send('focus', b.dataset.focus)));
  root.querySelectorAll('[data-edit]').forEach(
    (b) =>
      (b.onclick = () => {
        const h = data.highlights.find((item) => item.id === b.dataset.edit);
        if (h?.noteLock)
          return openPrivateNote('highlights', h.id, render).catch((e) => {
            if (e.name !== 'AbortError') toast(e.message);
          });
        return api('open-library', { id: data.page.id });
      }),
  );
}
extension.tabs.onActivated.addListener(() => {
  lockPrivateNotes();
  render().catch((e) => toast(e.message));
});
extension.tabs.onUpdated.addListener((_id, info) => {
  if (info.status === 'loading') lockPrivateNotes();
  if (info.status === 'complete') render().catch(() => {});
});
extension.storage.onChanged.addListener((c) => {
  if (c.revision) render().catch(() => {});
});
render().catch((e) => (root.innerHTML = `<p class="panel">${esc(e.message)}</p>`));
