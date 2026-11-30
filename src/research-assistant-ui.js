import { localAI } from './ai.js';
import { showAIReadiness } from './ai-readiness-ui.js';
import {
  researchSources,
  researchPrompt,
  attributedAnswer,
  citationNotice,
} from './research-assistant.js';
import { renderMarkdown } from './markup.js';
import { dialog, esc, toast } from './ui.js';
import { api } from './api.js';

export function renderCitedAnswer(output, answer, sources, openSource) {
  output.innerHTML = renderMarkdown(answer);
  const known = new Map(sources.map((source) => [source.label, source]));
  const walker = output.ownerDocument.createTreeWalker(output, 4);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    if (node.parentElement.closest('a,code,pre,button')) continue;
    const matches = [...node.textContent.matchAll(/\[(S\d+)\]/g)];
    if (!matches.length) continue;
    const fragment = output.ownerDocument.createDocumentFragment();
    let at = 0;
    for (const match of matches) {
      fragment.append(node.textContent.slice(at, match.index));
      const source = known.get(match[1]);
      if (source) {
        const button = output.ownerDocument.createElement('button');
        button.type = 'button';
        button.className = 'ghost small';
        button.textContent = match[0];
        button.title = source.page.title;
        button.setAttribute('aria-label', `Open source ${source.label}: ${source.page.title}`);
        button.onclick = () => openSource(source);
        fragment.append(button);
      } else fragment.append(match[0]);
      at = match.index + match[0].length;
    }
    fragment.append(node.textContent.slice(at));
    node.replaceWith(fragment);
  }
}

export function openResearchAssistant({
  mode = 'ask',
  pages,
  highlights,
  openSource,
  refresh,
  collection = '',
  includePageText = false,
}) {
  const title =
    mode === 'compare'
      ? 'Compare highlights'
      : mode === 'brief'
        ? `Research brief${collection ? ': ' + collection : ''}`
        : 'Ask with sources';
  const noteURL = 'local://note/' + crypto.randomUUID();
  let savedQuestion = '',
    saving = false;
  let result = '',
    sources = [],
    running = false,
    controller;
  const modal = dialog({
    title,
    submit: 'Save as note',
    body: `${mode === 'ask' ? '<label class="field">Question<input name="question" maxlength="1000" required placeholder="What does the evidence say?"></label>' : ''}
    ${mode === 'compare' ? `<p>Select 2 - 8 highlights.</p><div style="max-height:220px;overflow:auto">${highlights.map((h) => `<label><input type="checkbox" data-compare-id="${esc(h.id)}"> ${esc(h.text.slice(0, 180))}</label>`).join('')}</div>` : ''}
    <p class="muted small" data-research-readiness role="status"></p><button type="button" data-research-generate>Generate locally</button> <button type="button" data-research-stop hidden>Stop generation</button>
    <p role="status" data-research-status></p><div class="note-preview" data-research-result></div><p class="muted small">AI references point to supplied excerpts. Check that each excerpt supports the claim before using the result.</p>`,
    onSubmit: async () => {
      if (running || saving || !result) return false;
      saving = true;
      modal.querySelectorAll('input').forEach((input) => (input.disabled = true));
      generate.disabled = true;
      try {
        await api('save-page', {
          url: noteURL,
          type: 'note',
          title,
          collection,
          note:
            (savedQuestion ? `### Question\n\n${savedQuestion}\n\n### Answer\n\n` : '') +
            attributedAnswer(result, sources),
        });
        await Promise.resolve()
          .then(refresh)
          .catch(() => toast('Note saved. Reopen the library to refresh the list.'));
        toast('Research draft saved as a note');
      } finally {
        saving = false;
        modal.querySelectorAll('input').forEach((input) => (input.disabled = false));
        generate.disabled = false;
      }
    },
  });
  const status = modal.querySelector('[data-research-status]');
  const output = modal.querySelector('[data-research-result]');
  const generate = modal.querySelector('[data-research-generate]');
  const stop = modal.querySelector('[data-research-stop]');
  const save = modal.querySelector('[type=submit]');
  save.disabled = true;
  showAIReadiness(modal.querySelector('[data-research-readiness]'));
  modal.addEventListener('close', () => controller?.abort(), { once: true });
  stop.onclick = () => {
    controller?.abort();
    stop.disabled = true;
    status.textContent = 'Generation stopped.';
  };
  generate.onclick = async () => {
    if (running || saving || !modal.open) return;
    const question = modal.querySelector('[name=question]')?.value.trim() || '';
    const ids =
      mode === 'compare'
        ? new Set(
            [...modal.querySelectorAll('[data-compare-id]:checked')].map(
              (el) => el.dataset.compareId,
            ),
          )
        : undefined;
    if (mode === 'ask' && !question) {
      status.textContent = 'Enter a question first.';
      return;
    }
    if (ids && (ids.size < 2 || ids.size > 8)) {
      status.textContent = 'Select 2 - 8 highlights to compare.';
      return;
    }
    const prepared = researchSources(pages, highlights, { ids, includePageText });
    sources = prepared.sources;
    if (!sources.length) {
      status.textContent = 'Save highlights, article text, or notes first.';
      return;
    }
    const coverage = `${sources.length} excerpts supplied${prepared.omitted ? `; ${prepared.omitted} omitted to fit the local model` : ''}${prepared.truncated ? '; long excerpts shortened' : ''}.`;
    running = true;
    result = '';
    output.textContent = '';
    save.disabled = true;
    generate.disabled = true;
    stop.hidden = false;
    stop.disabled = false;
    controller = new AbortController();
    const signal = controller.signal;
    modal.querySelectorAll('input').forEach((input) => (input.disabled = true));
    status.textContent = coverage + ' Working locally…';
    try {
      const answer = await localAI(
        'research',
        researchPrompt(mode, sources, question),
        'Follow the research task above and cite its source labels.',
        (message) => {
          if (!signal.aborted) status.textContent = coverage + ' ' + message;
        },
        signal,
        globalThis,
        {
          onChunk: (text) => {
            if (!signal.aborted) output.textContent = text;
          },
        },
      );
      signal.throwIfAborted();
      result = answer;
      savedQuestion = question;
      renderCitedAnswer(output, answer, sources, (source) => {
        modal.close();
        Promise.resolve(openSource(source)).catch((error) => toast(error.message));
      });
      status.textContent = coverage + ' ' + citationNotice(result, sources);
      save.disabled = false;
    } catch (error) {
      result = '';
      if (!signal.aborted) status.textContent = error.message;
    } finally {
      running = false;
      modal.querySelectorAll('input').forEach((input) => (input.disabled = false));
      showAIReadiness(modal.querySelector('[data-research-readiness]'));
      stop.hidden = true;
      if (modal.open) generate.disabled = false;
    }
  };
  modal.addEventListener('input', (event) => {
    if (!event.target.matches('input') || running || saving || !result) return;
    result = '';
    save.disabled = true;
    output.textContent = '';
    status.textContent = 'Question or selection changed. Generate a new answer before saving.';
  });
  return modal;
}
