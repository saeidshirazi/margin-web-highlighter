import { duplicateHighlight } from './research-assistant.js';
import { showAIReadiness } from './ai-readiness-ui.js';
import { captureAnchor, paintHighlights, locateAnchor } from './anchor.js';
import { escapeHtml as esc } from './core.js';
import { api } from './api.js';
import { icon } from './ui.js';
import { addSelectionSpeech } from './selection-speech.js';
import { addProofreading } from './proofreading-ui.js';
import { createDictation, speechAvailability } from './speech.js';
import { localAI, hasLocalAI, createAISession } from './ai.js';
const css = `:host{all:initial;font-family:system-ui,sans-serif;color:#202c28;font-size:13px;line-height:1.5}*{box-sizing:border-box}button,input,textarea{font:inherit}button{cursor:pointer;border:1px solid #dce4df;border-radius:8px;background:white;padding:7px 10px;color:#253d33}button:hover{background:#f1f6f3}button:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid #4b9172;outline-offset:2px}.box{position:fixed;z-index:2147483647;background:#fff;border:1px solid #dce4df;border-radius:13px;box-shadow:0 8px 35px #10291e33;padding:9px;max-width:calc(100vw - 20px)}.row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.swatch{width:27px;height:27px;padding:0;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px #b9c6bc}.swatch[aria-pressed=true]{box-shadow:0 0 0 2px #204c3b}.editor{width:330px}label{display:block;margin-top:10px;font-size:12px;font-weight:600}textarea,input[type=text]{width:100%;padding:8px;border:1px solid #d3ddd6;border-radius:7px;background:#fff;color:#202c28}textarea{height:100px;resize:vertical}input[type=color]{width:29px;height:29px;border:0;padding:0;background:none;cursor:pointer}.muted{color:#69786f;font-size:11px}.toast{bottom:20px;left:20px;max-width:440px}.quick{bottom:20px;right:20px}.danger{color:#a53635}.quote{max-height:80px;overflow:auto;margin:8px 0;padding:8px;background:#f3f7f3;border-radius:6px;white-space:pre-wrap}.tools button{padding:3px 8px;font-size:12px}.dictate-btn{display:inline-flex;align-items:center;justify-content:center;padding:3px 7px;vertical-align:middle}.dictate-btn.recording{background:#fee2e2;border-color:#ef4444;color:#b91c1c;animation:margin-mic-pulse 1.3s infinite ease-in-out}.dictate-btn svg{display:block;pointer-events:none}@keyframes margin-mic-pulse{0%,100%{box-shadow:0 0 0 0 rgba(239,68,68,0.45)}50%{box-shadow:0 0 0 5px rgba(239,68,68,0)}}.small-btn{padding:2px 6px;font-size:11px}.ai-assist-box{margin:10px 0 4px;padding:8px 10px;border:1px solid #bbf7d0;border-radius:9px;background:#f0fdf4}.ai-assist-header{display:flex;align-items:center;justify-content:space-between;font-size:11px;color:#166534;margin-bottom:0;cursor:pointer;user-select:none}.ai-assist-header svg{display:block;pointer-events:none}.ai-assist-actions{display:flex;gap:5px;margin-top:7px;flex-wrap:wrap}.ai-action-btn{display:inline-flex;align-items:center;gap:3px;padding:3px 9px;font-size:11px;border:1px solid #bbf7d0;border-radius:7px;background:#f0fdf4;color:#166534;cursor:pointer}.ai-action-btn:hover{background:#dcfce7}.ai-action-btn svg{display:block;pointer-events:none}.ai-action-btn:disabled{opacity:0.55;cursor:not-allowed}.ai-status{margin:5px 0 0;font-size:11px;color:#166534;min-height:0}.ai-status:empty{display:none}.ai-result-box{margin-top:7px;padding:8px;border:1px solid #bbf7d0;border-radius:7px;background:#fff;font-size:11px;line-height:1.6;max-height:130px;overflow:auto;white-space:pre-wrap;color:#202c28}.ai-result-actions{display:flex;gap:5px;margin-top:5px}.ai-result-actions button{padding:2px 7px;font-size:11px;border:1px solid #dce4df;border-radius:6px;background:#fff;color:#253d33;cursor:pointer}.ai-result-actions button:hover{background:#f1f6f3}`;
export function createAnnotator({
  root = document.body,
  load,
  create,
  update,
  remove,
  restore,
  onLibrary,
  onReader,
  onPanel,
  onColor,
  extraAnchor,
  onCapture,
  onProofread,
  onNoteDraft,
  repair,
  onAI,
}) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const host = doc.createElement('div');
  host.dataset.marginUi = 'true';
  host.style.cssText = 'position:fixed;z-index:2147483647;top:0;left:0;';
  doc.documentElement.append(host);
  const shadow = host.attachShadow({ mode: 'closed' });
  const style = doc.createElement('style');
  style.textContent =
    css +
    '.editor,.selection-box{max-height:calc(100vh - 20px);overflow:auto}.repair{bottom:16px;left:16px;width:360px}.repair .quote{max-height:55px}.language-button{display:grid;place-items:center;width:30px;height:30px;padding:0}.selection-speech{width:270px;max-width:100%;margin-top:8px}.selection-speech select{max-width:100%;font:inherit}.selection-speech p{margin:6px 0;overflow-wrap:anywhere}' +
    '.speech-playback{display:grid;grid-template-columns:7em minmax(0,1fr);align-items:center;gap:8px;margin-top:6px}.speech-playback p{margin:0}' +
    '.proofreading{margin:6px 0;font-size:12px}.proofreading summary{cursor:pointer;color:#204c3b;font-weight:600}.proofreading p{margin:4px 0}.proofreading p:empty{display:none}.proofreading ul{list-style:none;margin:0;padding:0;max-height:130px;overflow:auto;overscroll-behavior:contain}.proofreading li{border-top:1px solid #dce4df;padding:4px 0}.proofreading button{padding:3px 6px;text-align:start;overflow-wrap:anywhere}.proofreading li>button{margin-bottom:4px}';
  shadow.append(style);
  const layer = doc.createElement('div');
  shadow.append(layer);
  let data = {
      highlights: [],
      settings: { colors: ['#ffe08a'], color: '#ffe08a', selectionToolbar: true },
    },
    painted,
    pending,
    quick = false,
    box,
    toastTimer,
    lastDeleted,
    refreshTimer,
    focusTimer;
  let repairing, stopSelectionSpeech, stopProofreading, stopDictation, stopAI;
  function cancelRepair() {
    repairing = null;
    delete host.dataset.marginMode;
    pending = null;
    shadow.querySelector('.repair')?.remove();
    close();
  }
  async function startRepair(id) {
    if (!repair) throw new Error('Open the source from your library to repair this highlight.');
    await refresh();
    const item = data.highlights.find((h) => h.id === id);
    if (!item) throw new Error('This highlight is no longer available on this source.');
    if (item.noteLock) {
      onLibrary?.({ privateId: item.id, kind: 'highlights' });
      return;
    }
    if (item.anchor.page)
      throw new Error('Location repair currently supports websites and saved articles.');
    cancelRepair();
    if (quick) toggleQuick(false);
    repairing = item;
    const bar = doc.createElement('div');
    bar.className = 'box repair';
    bar.setAttribute('role', 'status');
    bar.innerHTML = `<strong>Repair highlight location</strong><div class="quote">${esc(item.text)}</div><p class="muted">Select the replacement passage, then review and save. Your notes and study cards stay attached.</p><button data-cancel-repair>Cancel repair · Esc</button>`;
    bar.querySelector('button').onclick = cancelRepair;
    layer.append(bar);
    host.dataset.marginMode = 'repair';
    return true;
  }
  function repairPreview(range) {
    close();
    const item = repairing,
      replacement = pending;
    box = doc.createElement('div');
    box.className = 'box editor';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Confirm replacement passage');
    box.innerHTML = `<strong>Use this replacement passage?</strong><div class="muted">Previous quote</div><div class="quote">${esc(item.text)}</div><div class="muted">Replacement</div><div class="quote">${esc(replacement.text)}</div><p class="muted">Existing notes, colors, tags, flashcards and audio are kept. The original quotation remains in your library.</p><div class="row"><button data-save-repair>Save new location</button><button data-choose-again>Choose again</button><button data-cancel-repair>Cancel repair</button></div><p class="muted" role="alert" data-repair-error></p>`;
    const modal = box;
    modal.querySelector('[data-choose-again]').onclick = close;
    modal.querySelector('[data-cancel-repair]').onclick = cancelRepair;
    modal.querySelector('[data-save-repair]').onclick = async () => {
      const button = modal.querySelector('[data-save-repair]');
      button.disabled = true;
      try {
        await repair(item.id, { ...replacement, expectedUpdatedAt: item.updatedAt });
        cancelRepair();
        win.getSelection()?.removeAllRanges();
        await refresh();
        toast('Highlight location repaired. Your notes and study cards were kept.');
      } catch (e) {
        modal.querySelector('[data-repair-error]').textContent = e.message;
        button.disabled = false;
      }
    };
    modal.onmousedown = (e) => e.preventDefault();
    layer.append(modal);
    const rect = range.getBoundingClientRect();
    position(modal, rect.left, rect.bottom);
    modal.querySelector('[data-save-repair]').focus({ preventScroll: true });
  }
  const error = (e) => toast(e.message || String(e));
  function toast(text, undo = false) {
    shadow.querySelector('.toast')?.remove();
    const el = doc.createElement('div');
    el.className = 'box toast';
    el.setAttribute('role', 'status');
    el.textContent = text;
    if (undo) {
      const b = doc.createElement('button');
      b.textContent = 'Undo';
      b.onclick = async () => {
        try {
          await restore(lastDeleted);
          el.remove();
          await refresh();
        } catch (e) {
          error(e);
        }
      };
      el.append(' ', b);
    }
    layer.append(el);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.remove(), 6000);
  }
  function close() {
    stopSelectionSpeech?.();
    stopSelectionSpeech = undefined;
    stopProofreading?.();
    stopProofreading = undefined;
    stopDictation?.();
    stopDictation = undefined;
    stopAI?.();
    stopAI = undefined;
    box?.remove();
    box = null;
  }
  function position(el, x, y) {
    el.style.left = '10px';
    const { width, height } = el.getBoundingClientRect();
    el.style.left = Math.max(10, Math.min(x, win.innerWidth - width - 10)) + 'px';
    el.style.top = Math.max(10, Math.min(y + 10, win.innerHeight - height - 10)) + 'px';
  }
  function palette(parent, selected, action) {
    for (const c of data.settings.colors) {
      const b = doc.createElement('button');
      b.className = 'swatch';
      b.style.background = c;
      b.title = 'Highlight ' + c;
      b.setAttribute('aria-label', 'Highlight ' + c);
      b.setAttribute('aria-pressed', String(c === selected));
      b.onclick = () => action(c);
      parent.append(b);
    }
    const picker = doc.createElement('input');
    picker.type = 'color';
    picker.value = selected;
    picker.title = 'Custom highlight color';
    picker.setAttribute('aria-label', 'Custom highlight color');
    picker.onchange = () => action(picker.value);
    parent.append(picker);
  }
  let generation = 0,
    disposed = false;
  async function refresh() {
    const version = ++generation;
    const next = await load();
    if (disposed || version !== generation) return next;
    data = next;
    painted?.dispose();
    painted = paintHighlights(root, data.highlights, (h, e) => {
      if (!repairing) editor(h, e.clientX, e.clientY);
    });
    return data;
  }
  async function highlight(c = data.settings.color, edit = false, allowDuplicate = false) {
    if (!pending) return;
    const duplicate =
      !allowDuplicate && duplicateHighlight(data.highlights, pending.text, pending.anchor);
    if (duplicate) {
      close();
      box = doc.createElement('div');
      box.className = 'box editor';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-label', 'Passage already saved');
      box.innerHTML = `<strong>Passage already saved</strong><p>This quote is already in this source. Open its note to extend it, or save this occurrence separately.</p><blockquote>${esc(duplicate.text.slice(0, 300))}</blockquote><div class="row"><button data-open-existing>Open existing note</button><button data-save-separate>Save separately</button><button data-cancel-duplicate>Cancel</button></div>`;
      box.querySelector('[data-open-existing]').onclick = () => {
        pending = null;
        editor(duplicate, win.innerWidth / 2 - 160, 100);
      };
      box.querySelector('[data-save-separate]').onclick = () => highlight(c, edit, true);
      box.querySelector('[data-cancel-duplicate]').onclick = () => {
        pending = null;
        close();
      };
      layer.append(box);
      position(box, win.innerWidth / 2 - 160, 100);
      return;
    }
    try {
      const item = await create({ ...pending, color: c });
      pending = null;
      close();
      win.getSelection()?.removeAllRanges();
      await refresh();
      if (edit) editor(item, win.innerWidth / 2 - 160, Math.min(160, win.innerHeight / 3));
      else toast('Highlight saved on this device');
    } catch (e) {
      error(e);
    }
  }
  function selection() {
    const sel = win.getSelection();
    if (!sel?.rangeCount || sel.isCollapsed) return false;
    const range = sel.getRangeAt(0);
    if (
      !root.contains(range.commonAncestorContainer) ||
      range.startContainer.parentElement?.closest(
        'input,textarea,[contenteditable=true],[data-margin-ui]',
      )
    )
      return false;
    const anchor = captureAnchor(root, range);
    if (!anchor) return false;
    const extra = extraAnchor?.(range);
    if (extra === false) return false;
    pending = { text: anchor.exact, anchor: { ...anchor, ...extra } };
    return range;
  }
  function selectionToolbar(range) {
    close();
    const rect = range.getBoundingClientRect();
    box = doc.createElement('div');
    box.className = 'box selection-box';
    box.setAttribute('role', 'toolbar');
    box.setAttribute('aria-label', 'Highlight selection');
    const row = doc.createElement('div');
    row.className = 'row';
    palette(row, data.settings.color, (c) => highlight(c));
    const text = pending.text;
    const language = range.startContainer.parentElement?.closest('[lang]');
    const sourceLanguage =
      language !== doc.documentElement ||
      ['https:', 'http:', 'file:'].includes(win.location.protocol)
        ? language?.lang
        : '';
    const speaker = doc.createElement('button');
    speaker.className = 'language-button';
    speaker.title = 'Pronounce selection';
    speaker.setAttribute('aria-label', speaker.title);
    speaker.innerHTML = icon('speaker', 16);
    const translate = doc.createElement('button');
    translate.className = 'language-button';
    translate.title = 'Translate selection';
    translate.setAttribute('aria-label', translate.title);
    translate.innerHTML = icon('languages', 16);
    translate.onclick = () => {
      translate.disabled = true;
      api('open-translation', { text })
        .catch(error)
        .finally(() => (translate.disabled = false));
    };
    row.append(speaker, translate);
    const note = doc.createElement('button');
    note.textContent = '+ Note';
    note.onclick = () => highlight(data.settings.color, true);
    row.append(note);
    box.append(row);
    stopSelectionSpeech = addSelectionSpeech(box, speaker, {
      text,
      context: [pending.anchor.prefix, text, pending.anchor.suffix].join(' '),
      sourceLanguage,
      preferredVoice: data.settings.voiceLanguage,
      reposition: () => position(box, rect.left, rect.bottom),
    });
    box.onmousedown = (e) => {
      if (!e.target.matches('input[type=color],select')) e.preventDefault();
    };
    layer.append(box);
    position(box, rect.left, rect.bottom);
  }
  function editor(item, x, y) {
    close();
    box = doc.createElement('div');
    box.className = 'box editor';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Edit highlight');
    box.innerHTML = `<div class="row"><strong style="flex:1">Your annotation</strong><button data-close aria-label="Close annotation">×</button></div><div class="quote">${esc(item.noteLock ? 'Private quote' : item.text)}</div><div class="row" data-palette></div><label>Note <span class="muted">· Markdown supported</span><textarea data-note placeholder="What makes this worth keeping?">${esc(item.note)}</textarea></label><div class="row tools"><button data-format="**">Bold</button><button data-format="*">Italic</button><button data-format="\n- ">List</button><button data-format="&#96;">Code</button><button type="button" data-dictate class="dictate-btn" title="Voice to text" aria-label="Voice to text">${icon('mic', 13)}</button></div><div class="ai-assist-box"><div class="ai-assist-header" data-ai-toggle role="button" tabindex="0" aria-expanded="false" aria-controls="ai-assist-body">${icon('spark', 13)}<strong style="flex:1;margin-left:5px">AI Assistant</strong><span class="muted" style="font-size:10px">on-device · private</span></div><div id="ai-assist-body" hidden><div class="ai-assist-actions"><button type="button" data-ai="explain" class="ai-action-btn">${icon('spark', 11)} Explain</button><button type="button" data-ai="summary" class="ai-action-btn">${icon('spark', 11)} Summarize</button></div><p class="muted" data-ai-readiness role="status"></p><button type="button" data-ai-stop hidden>Stop generation</button><p class="ai-status" data-ai-status role="status"></p><div data-ai-result hidden><div class="ai-result-box" data-ai-result-text></div><div class="ai-result-actions"><button type="button" data-ai-add-to-note>Add to note</button><button type="button" data-ai-copy>Copy</button></div></div></div></div><div class="row between" style="margin-top:10px"><label style="margin:0">Tags <span class="muted">· separated by commas</span></label><button type="button" data-ai="tags" class="ai-action-btn" style="font-size:11px;padding:3px 8px" title="Suggest tags with on-device AI" aria-label="Suggest tags">${icon('spark', 11)} Auto-tags</button></div><input data-tags type="text" value="${esc(item.tags.join(', '))}" placeholder="research, idea"><div class="row" style="margin-top:12px"><button data-save>Save note</button><button data-library>Library</button><button data-delete class="danger">Delete</button></div>`;
    let chosen = item.color;
    palette(box.querySelector('[data-palette]'), chosen, async (c) => {
      chosen = c;
      try {
        await update(item.id, { color: c });
        await refresh();
      } catch (e) {
        error(e);
      }
    });
    box.querySelector('[data-close]').onclick = close;
    const editorBox = box;
    const field = editorBox.querySelector('[data-note]');
    field.value = item.note || '';
    if (item.noteLock) {
      field.disabled = true;
      field.placeholder = 'Locked note. Open the library to unlock it with your master password.';
      const privacy = doc.createElement('div');
      privacy.className = 'row';
      privacy.innerHTML = `${icon('lock', 16)}<strong>Private note</strong><button type="button" data-private-library>Unlock in library</button>`;
      privacy.querySelector('button').onclick = () =>
        onLibrary?.({ privateId: item.id, kind: 'highlights' });
      field.closest('label').before(privacy);
      editorBox.querySelectorAll('[data-format]').forEach((button) => {
        button.disabled = true;
      });
    }
    let draftToken;
    if (onNoteDraft && !item.noteLock) {
      const prompt = doc.createElement('div');
      prompt.className = 'tools';
      prompt.hidden = true;
      prompt.innerHTML =
        '<p role="status">Unsaved note draft found on this browser.</p><div class="row"><button data-restore-draft>Restore draft</button><button data-discard-draft>Discard draft</button></div>';
      field.closest('label').after(prompt);
      const restoredInput = new win.Event('input', { bubbles: true });
      field.addEventListener('input', (event) => {
        if (event === restoredInput) return;
        prompt.hidden = true;
        const previousToken = draftToken;
        draftToken = win.crypto.getRandomValues(new Uint32Array(4)).join('-');
        onNoteDraft(item.id, {
          action: 'write',
          token: draftToken,
          previousToken,
          text: field.value,
        }).catch(error);
      });
      onNoteDraft(item.id, { action: 'get' })
        .then((draft) => {
          if (!draft || !editorBox.isConnected || draftToken || draft.text === field.value) return;
          const restore = prompt.querySelector('[data-restore-draft]');
          const discard = prompt.querySelector('[data-discard-draft]');
          prompt.hidden = false;
          restore.onclick = () => {
            field.value = draft.text;
            draftToken = draft.token;
            prompt.hidden = true;
            field.dispatchEvent(restoredInput);
            field.focus();
          };
          discard.onclick = async () => {
            restore.disabled = discard.disabled = true;
            try {
              await onNoteDraft(item.id, { action: 'discard', token: draft.token });
              prompt.hidden = true;
            } catch (e) {
              error(e);
            } finally {
              restore.disabled = discard.disabled = false;
            }
          };
        })
        .catch(error);
    }
    if (onProofread && !item.noteLock) {
      const dispose = addProofreading(field, editorBox, { checkDraft: onProofread, compact: true });
      const observer = new win.ResizeObserver(() => position(editorBox, x, y));
      observer.observe(editorBox);
      stopProofreading = () => {
        observer.disconnect();
        dispose();
      };
    }
    box.querySelectorAll('[data-format]').forEach(
      (b) =>
        (b.onclick = () => {
          const { selectionStart: a, selectionEnd: z } = field;
          const m = b.dataset.format;
          field.setRangeText(m + field.value.slice(a, z) + (m === '\n- ' ? '' : m), a, z, 'end');
          field.dispatchEvent(new win.Event('input', { bubbles: true }));
          field.focus();
        }),
    );
    const dictateBtn = box.querySelector('[data-dictate]');
    if (item.noteLock) dictateBtn.disabled = true;
    const speechSupported = !!(win.SpeechRecognition || win.webkitSpeechRecognition);
    if (!speechSupported) {
      dictateBtn.title =
        'Voice to text is not supported in this browser. You can type or attach audio.';
      dictateBtn.setAttribute('aria-disabled', 'true');
    }
    let dictation;
    const toggleDictation = async () => {
      if (!speechSupported) {
        toast(
          'Dictation is not available in this browser. You can type your note or use voice note.',
        );
        return;
      }
      if (!dictation) {
        dictation = createDictation({
          field,
          env: win,
          onState: (state) => {
            if (state.active) {
              dictateBtn.classList.add('recording');
              dictateBtn.setAttribute('aria-pressed', 'true');
              dictateBtn.title = state.message || 'Listening… Click microphone to stop';
            } else {
              dictateBtn.classList.remove('recording');
              dictateBtn.setAttribute('aria-pressed', 'false');
              dictateBtn.title = 'Voice to text';
              if (state.status === 'error') toast(state.message);
            }
          },
        });
        stopDictation = () => {
          dictation?.dispose();
          dictation = undefined;
        };
      }
      if (dictation.active) {
        await dictation.stop();
      } else {
        try {
          if (win.navigator.mediaDevices?.getUserMedia) {
            const stream = await win.navigator.mediaDevices.getUserMedia({ audio: true });
            stream.getTracks().forEach((track) => track.stop());
          }
          const lang = data.settings.voiceLanguage || 'en-US';
          let mode = 'local';
          try {
            const avail = await speechAvailability(lang, win);
            if (!avail.ready) mode = 'browser';
          } catch {
            mode = 'browser';
          }
          await dictation.start({ language: lang, mode, onlineConsent: true });
        } catch (e) {
          toast(e.message);
        }
      }
    };
    dictateBtn.onclick = () => toggleDictation().catch((e) => toast(e.message));
    const aiToggle = box.querySelector('[data-ai-toggle]');
    const aiBody = box.querySelector('#ai-assist-body');

    // Pre-warm sessions in the background as soon as the editor opens,
    // so they are ready by the time the user clicks Explain / Summarize.
    // sessions[kind] holds a Promise<session|null> that resolves quickly on the second call.
    const aiSessions = {};
    const aiLifetime = new win.AbortController();
    const warmSession = (kind) => {
      if (
        !onAI &&
        !aiLifetime.signal.aborted &&
        !aiSessions[kind] &&
        hasLocalAI(kind === 'summary' ? 'summary' : 'text', win)
      ) {
        aiSessions[kind] = createAISession(
          kind === 'summary' ? 'summary' : 'text',
          () => {},
          aiLifetime.signal,
          win,
        );
      }
    };
    // Start warming the text session immediately (most common use: Explain).
    warmSession('explain');

    const destroyAISessions = () => {
      aiLifetime.abort();
      for (const p of Object.values(aiSessions)) {
        p?.then((s) => s?.destroy?.()).catch(() => {});
      }
    };

    aiToggle.addEventListener('click', () => {
      const expanded = aiBody.hidden === false;
      aiBody.hidden = expanded;
      aiToggle.setAttribute('aria-expanded', String(!expanded));
      if (!expanded) {
        // Also warm up summary session when user opens the card.
        warmSession('summary');
      }
    });
    aiToggle.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        aiToggle.click();
      }
    });

    const aiStatus = box.querySelector('[data-ai-status]');
    const aiReadinessStatus = box.querySelector('[data-ai-readiness]');
    showAIReadiness(aiReadinessStatus, win);
    const aiStop = box.querySelector('[data-ai-stop]');
    aiStop.onclick = () => {
      aiController?.abort();
      aiStatus.textContent = 'Generation stopped. You can try again.';
      aiStop.disabled = true;
    };
    const aiButtons = box.querySelectorAll('[data-ai]');
    const aiResultBox = box.querySelector('[data-ai-result]');
    const aiResultText = box.querySelector('[data-ai-result-text]');
    let aiController;
    let currentAIResult = '';
    stopAI = () => {
      aiController?.abort();
      aiController = undefined;
      destroyAISessions();
    };

    const runAnnotationAI = async (kind) => {
      const sessionKind = kind === 'summary' ? 'summary' : 'text';
      if (!onAI && !hasLocalAI(sessionKind, win)) {
        toast('On-device AI is unavailable in this browser. Use Chrome with Gemini Nano.');
        return;
      }
      // Expand card if triggered from the Auto-tags button outside the card.
      if (kind !== 'tags' && aiBody.hidden) {
        aiBody.hidden = false;
        aiToggle.setAttribute('aria-expanded', 'true');
      }
      if (aiController || aiLifetime.signal.aborted) return;
      aiController = new win.AbortController();
      const signal = aiController.signal;
      aiStop.hidden = false;
      aiStop.disabled = false;
      aiButtons.forEach((b) => (b.disabled = true));
      if (aiStatus)
        aiStatus.textContent = kind === 'tags' ? 'Generating tags…' : 'Working locally…';
      currentAIResult = '';
      box
        .querySelectorAll('[data-ai-add-to-note], [data-ai-copy]')
        .forEach((b) => (b.disabled = true));
      if (kind !== 'tags' && aiResultBox) {
        aiResultBox.hidden = true;
        if (aiResultText) aiResultText.textContent = '';
      }

      let preWarmedSession;
      try {
        // Try to get the pre-warmed session (may already be ready).
        const warmKey = kind === 'summary' ? 'summary' : 'explain';
        const pendingSession = aiSessions[warmKey];
        // Clear the slot so the next call creates a fresh session.
        delete aiSessions[warmKey];
        preWarmedSession = pendingSession ? await pendingSession : null;
        signal.throwIfAborted();

        const res = onAI
          ? await onAI(kind, item.noteLock ? '' : item.text, signal)
          : await localAI(
              kind,
              item.noteLock ? '' : item.text,
              '',
              (s) => {
                if (!signal.aborted && aiStatus && s) aiStatus.textContent = s;
              },
              signal,
              win,
              {
                session: preWarmedSession,
                // Stream output live into the result box so text appears word-by-word.
                onChunk:
                  kind !== 'tags' && aiResultText
                    ? (chunk) => {
                        if (signal.aborted) return;
                        currentAIResult = chunk.trim();
                        aiResultText.textContent = currentAIResult;
                        if (aiResultBox) aiResultBox.hidden = false;
                        if (aiStatus) aiStatus.textContent = '';
                      }
                    : undefined,
              },
            );

        if (signal.aborted) return;

        if (kind === 'tags') {
          const tagsInput = box.querySelector('[data-tags]');
          const existing = tagsInput.value
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);
          const suggested = String(res || '')
            .split(',')
            .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
            .filter(Boolean);
          const combined = Array.from(new Set([...existing, ...suggested]));
          tagsInput.value = combined.join(', ');
          tagsInput.dispatchEvent(new win.Event('input', { bubbles: true }));
          toast('Tags suggested');
        } else {
          // Finalise result (streaming may have already set it; non-streaming sets it here).
          currentAIResult = String(res || '').trim();
          if (aiResultText) aiResultText.textContent = currentAIResult;
          if (aiResultBox) aiResultBox.hidden = false;
          box
            .querySelectorAll('[data-ai-add-to-note], [data-ai-copy]')
            .forEach((b) => (b.disabled = !currentAIResult || !!item.noteLock));
        }
        if (aiStatus) aiStatus.textContent = '';

        // Pre-warm a fresh session for the next button press.
        warmSession(kind === 'summary' ? 'summary' : 'explain');
      } catch (err) {
        if (!signal.aborted) {
          if (aiStatus) aiStatus.textContent = '';
          toast(err.message);
        }
      } finally {
        preWarmedSession?.destroy?.();
        aiStop.hidden = true;
        if (!aiLifetime.signal.aborted) showAIReadiness(aiReadinessStatus, win);
        if (aiController?.signal === signal) aiController = undefined;
        if (!aiLifetime.signal.aborted) {
          aiButtons.forEach((b) => (b.disabled = false));
        }
      }
    };

    aiButtons.forEach((b) => {
      b.onclick = () => runAnnotationAI(b.dataset.ai);
    });

    const aiAddToNote = box.querySelector('[data-ai-add-to-note]');
    const aiCopy = box.querySelector('[data-ai-copy]');
    if (aiAddToNote) {
      aiAddToNote.onclick = () => {
        if (item.noteLock) {
          toast('Open the locked note in the library to edit it.');
          return;
        }
        if (!currentAIResult) return;
        field.value = field.value.trim() ? field.value + '\n\n' + currentAIResult : currentAIResult;
        field.dispatchEvent(new win.Event('input', { bubbles: true }));
        toast('AI result added to note');
        field.focus();
      };
    }
    if (aiCopy) {
      aiCopy.onclick = async () => {
        if (!currentAIResult) return;
        try {
          await win.navigator.clipboard.writeText(currentAIResult);
          toast('Copied to clipboard');
        } catch {
          toast('Copy failed — try selecting and copying the text manually.');
        }
      };
    }
    box.querySelector('[data-save]').onclick = async () => {
      aiController?.abort();
      if (dictation?.active) {
        await dictation.stop().catch(() => {});
      }
      const patch = {
        ...(item.noteLock ? {} : { note: field.value }),
        tags: box.querySelector('[data-tags]').value,
        color: chosen,
      };
      try {
        const savedDraftToken = draftToken;
        await update(item.id, patch, savedDraftToken);
        if (box === editorBox && draftToken === savedDraftToken) close();
        await refresh();
        toast('Note saved');
      } catch (e) {
        error(e);
      }
    };
    box.querySelector('[data-library]').onclick = () => onLibrary?.();
    if (onCapture) {
      const voice = doc.createElement('button');
      voice.textContent = 'Voice note';
      voice.onclick = async () => {
        try {
          await update(
            item.id,
            { note: field.value, tags: editorBox.querySelector('[data-tags]').value },
            draftToken,
          );
          await onCapture('voice', item);
        } catch (e) {
          error(e);
        }
      };
      box.querySelector('[data-library]').after(voice);
    }
    box.querySelector('[data-delete]').onclick = async () => {
      aiController?.abort();
      try {
        lastDeleted = await remove(item.id);
        if (box === editorBox) close();
        await refresh();
        toast('Highlight deleted', true);
      } catch (e) {
        error(e);
      }
    };
    layer.append(box);
    position(box, x, y);
  }
  function quickBar() {
    shadow.querySelector('.quick')?.remove();
    if (!quick) return;
    const bar = doc.createElement('div');
    bar.className = 'box quick row';
    const label = doc.createElement('strong');
    label.textContent = 'Quick highlight';
    bar.append(label);
    palette(bar, data.settings.color, async (c) => {
      data.settings.color = c;
      await onColor?.(c);
      quickBar();
    });
    const stop = doc.createElement('button');
    stop.textContent = 'Stop · Esc';
    stop.onclick = () => toggleQuick(false);
    bar.append(stop);
    layer.append(bar);
  }
  function toggleQuick(value = !quick) {
    quick = value;
    close();
    quickBar();
    toast(
      quick
        ? 'Quick highlight on · select text to save · keys 1–5 change color'
        : 'Quick highlight off',
    );
  }
  const mouseup = (e) => {
    if (e.composedPath().includes(host)) return;
    setTimeout(() => {
      const range = selection();
      if (!range) return;
      if (repairing) repairPreview(range);
      else if (quick) highlight();
      else if (data.settings.selectionToolbar) selectionToolbar(range);
    }, 15);
  };
  const keydown = (e) => {
    if (e.key === 'Escape' && repairing) {
      cancelRepair();
      e.preventDefault();
      return;
    }
    if (e.key === 'Escape' && e.composedPath().includes(host)) close();
    if (
      e.composedPath().includes(host) ||
      e.target.closest?.('input,textarea,[contenteditable=true]')
    )
      return;
    if (e.key === 'Escape') {
      close();
      if (quick) toggleQuick(false);
    }
    if (quick && /^[1-9]$/.test(e.key)) {
      const c = data.settings.colors[+e.key - 1];
      if (c) {
        data.settings.color = c;
        onColor?.(c);
        quickBar();
      }
    }
  };
  const outside = (e) => {
    if (!e.composedPath().includes(host)) close();
  };
  doc.addEventListener('mouseup', mouseup);
  const keyup = (e) => {
    if (
      e.composedPath().includes(host) ||
      e.target.closest?.('input,textarea,[contenteditable=true]')
    )
      return;
    if (e.key === 'Shift') {
      const range = selection();
      if (range && repairing) repairPreview(range);
      else if (range && data.settings.selectionToolbar) selectionToolbar(range);
    }
  };
  doc.addEventListener('keyup', keyup);
  doc.addEventListener('keydown', keydown);
  doc.addEventListener('mousedown', outside);
  win.addEventListener('scroll', close, { passive: true });
  // Re-anchor when client-rendered articles arrive or change, without altering their DOM.
  const observer = new MutationObserver((mutations) => {
    if (
      !mutations.some(
        (m) =>
          !m.target.parentElement?.closest('[data-margin-ui],#margin-highlight-styles') &&
          m.target.id !== 'margin-highlight-styles',
      )
    )
      return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => refresh().catch(error), 600);
  });
  observer.observe(root, { childList: true, characterData: true, subtree: true });
  refresh().catch(error);
  return {
    annotationDraft() {
      const field = box?.querySelector('[data-note]');
      return field && !field.disabled ? field.value : '';
    },
    refresh,
    toast,
    startRepair,
    async action(action) {
      if (action === 'highlight') {
        if (selection()) await highlight();
        else toast('Select some page text first');
      }
      if (action === 'quick') toggleQuick();
      if (action === 'library') onLibrary?.();
      if (action === 'reader') onReader?.();
      if (action === 'panel') onPanel?.();
    },
    focus(id) {
      clearTimeout(focusTimer);
      const h = data.highlights.find((h) => h.id === id);
      if (h?.noteLock) {
        onLibrary?.({ privateId: h.id, kind: 'highlights' });
        return;
      }
      const range = h && locateAnchor(root, h.anchor);
      if (range) {
        range.startContainer.parentElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
        focusTimer = setTimeout(() => {
          const r = range.getBoundingClientRect();
          editor(h, r.left, r.bottom);
        }, 300);
      } else {
        toast('This quote could not be found. It is still saved in your library.');
        if (h && repair && !h.anchor.page) {
          const button = doc.createElement('button');
          button.textContent = 'Repair location';
          button.onclick = () => startRepair(id).catch(error);
          shadow.querySelector('.toast')?.append(' ', button);
        }
      }
    },
    dispose() {
      disposed = true;
      close();
      clearTimeout(focusTimer);
      clearTimeout(refreshTimer);
      clearTimeout(toastTimer);
      painted?.dispose();
      observer.disconnect();
      host.remove();
      doc.removeEventListener('mouseup', mouseup);
      doc.removeEventListener('keydown', keydown);
      doc.removeEventListener('keyup', keyup);
      doc.removeEventListener('mousedown', outside);
      win.removeEventListener('scroll', close);
    },
  };
}
