import { privateNotePlaceholder } from './note-privacy-view.js';
import { bindNoteProtection, openPrivateNote } from './note-vault-ui.js';
import { highlightReviewHistory, reviewHighlight } from './db.js';
import { neglectedHighlights } from './research-assistant.js';
import { dialog, esc, field, toast } from './ui.js';
import { api } from './api.js';

export async function openHighlightReview(state, openSource, refresh) {
  let history = await highlightReviewHistory(),
    archived = false,
    offset = 0;
  const pages = new Map(state.pages.map((p) => [p.id, p]));
  const modal = dialog({
    title: 'Review highlights',
    submit: 'Done',
    body: '<p class="muted small">Review history and queue archives stay on this browser. Archiving here keeps the highlight in your library.</p><button type="button" data-review-toggle>Show archived</button><div data-review-items></div>',
    onSubmit: () => {},
  });
  const list = modal.querySelector('[data-review-items]');
  const toggle = modal.querySelector('[data-review-toggle]');
  const render = () => {
    const items = (
      archived
        ? state.highlights.filter((h) => history[h.id]?.archived)
        : neglectedHighlights(state.highlights, history)
    ).filter((h) => pages.has(h.pageId));
    offset = Math.min(offset, Math.max(0, Math.floor((items.length - 1) / 20) * 20));
    list.innerHTML =
      `<p role="status">${items.length} ${archived ? 'archived' : 'ready to revisit'}</p>` +
      items
        .slice(offset, offset + 20)
        .map(
          (h) =>
            `<article class="annotation"><h3>${esc(pages.get(h.pageId).title)}</h3>${h.noteLock ? privateNotePlaceholder(h, 'highlights') : `<blockquote>${esc(h.text)}</blockquote>`}<div class="row wrap"><button type="button" data-review-open="${esc(h.id)}">Annotate</button>${archived ? `<button type="button" data-review-restore="${esc(h.id)}">Restore to review</button>` : `<button type="button" data-review-done="${esc(h.id)}">Mark reviewed</button><button type="button" data-review-card="${esc(h.id)}">Create flashcard</button><button type="button" data-review-archive="${esc(h.id)}">Archive from review</button>`}</div></article>`,
        )
        .join('') +
      (items.length > 20
        ? `<div class="row"><button type="button" data-review-previous ${offset === 0 ? 'disabled' : ''}>Previous</button><span>${offset + 1}-${Math.min(offset + 20, items.length)} of ${items.length}</span><button type="button" data-review-next ${offset + 20 >= items.length ? 'disabled' : ''}>Next</button></div>`
        : '');
    bindNoteProtection(list, refresh);
    for (const button of list.querySelectorAll('button:not([data-open-private])'))
      button.onclick = async () => {
        if (button.hasAttribute('data-review-previous')) {
          offset -= 20;
          render();
          return;
        }
        if (button.hasAttribute('data-review-next')) {
          offset += 20;
          render();
          return;
        }
        const [key, id] = Object.entries(button.dataset)[0];
        const h = state.highlights.find((h) => h.id === id);
        if (h?.noteLock && ['reviewOpen', 'reviewCard'].includes(key)) {
          try {
            await openPrivateNote('highlights', h.id, refresh);
          } catch (error) {
            if (error.name !== 'AbortError') toast(error.message);
          }
          return;
        }
        if (key === 'reviewOpen') {
          modal.close();
          Promise.resolve(openSource({ page: pages.get(h.pageId), highlight: h })).catch((error) =>
            toast(error.message),
          );
          return;
        }
        if (key === 'reviewCard') {
          dialog({
            title: 'Create flashcard',
            body:
              field('Question', 'question') +
              `<label class="field">Answer<textarea name="answer">${esc(h.text)}</textarea></label>`,
            onSubmit: async (form) => {
              await api('add-card', {
                pageId: h.pageId,
                highlightId: h.id,
                question: form.get('question'),
                answer: form.get('answer'),
              });
              try {
                history = await reviewHighlight(id, 'review');
                render();
              } catch {
                toast('Flashcard saved. The review queue could not be updated.');
              }
              await Promise.resolve()
                .then(refresh)
                .catch(() => toast('Flashcard saved. Reopen the library to refresh the list.'));
            },
          });
          return;
        }
        button.disabled = true;
        try {
          history = await reviewHighlight(
            id,
            key === 'reviewDone' ? 'review' : key === 'reviewArchive' ? 'archive' : 'restore',
          );
          render();
        } catch (error) {
          toast(error.message);
          button.disabled = false;
        }
      };
  };
  toggle.onclick = () => {
    archived = !archived;
    offset = 0;
    toggle.textContent = archived ? 'Show review queue' : 'Show archived';
    render();
  };
  render();
  return modal;
}
