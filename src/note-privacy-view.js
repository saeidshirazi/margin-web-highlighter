import { esc, icon } from './ui.js';

export function noteProtectionButton(record, kind, attribute = 'data-protect-note') {
  const locked = !!record.noteLock;
  return `<button type="button" class="note-privacy-control ${locked ? 'is-private' : ''}" ${attribute}="${esc(record.id)}" data-note-kind="${kind}" title="${locked ? 'Unlock this private note with your master password' : 'Encrypt this note and its saved quote with your master password. Source titles stay visible.'}">${icon(locked ? 'lock' : 'unlock', 15)}<span>${locked ? 'Unlock note' : 'Lock note'}</span></button>`;
}

export function noteCardPrivacyButton(record, highlights = []) {
  const privateHighlight = !record.noteLock && highlights.find((h) => h.noteLock);
  if (privateHighlight)
    return noteProtectionButton(privateHighlight, 'highlights', 'data-note-privacy');
  return record.noteLock || record.note || record.type === 'note'
    ? noteProtectionButton(record, 'pages', 'data-note-privacy')
    : '';
}

// The blurred lines are decorative shapes. Private text is never rendered here.
export function privateNotePlaceholder(record, kind, compact = false) {
  return `<div class="private-note-placeholder ${compact ? 'is-compact' : ''}" data-private-placeholder="${esc(record.id)}"><div class="private-note-heading">${icon('lock', 18)}<strong>${kind === 'highlights' ? 'Private highlight' : 'Private note'}</strong><span class="private-note-badge">Locked</span></div><div class="private-note-mask" aria-hidden="true"><i></i><i></i><i></i></div>${compact ? `<span class="small muted">${kind === 'highlights' ? 'Quote and annotation hidden' : 'Text hidden until you unlock'}</span>` : `<p>Protected with your master password.</p><button type="button" class="primary" data-open-private="${esc(record.id)}" data-note-kind="${kind}">${icon('unlock', 15)} Unlock to read</button>`}</div>`;
}

export function privateSearchHint(state, query, resultCount) {
  if (
    resultCount ||
    !String(query || '').trim() ||
    ![...state.pages, ...state.highlights].some((record) => record.noteLock)
  )
    return '';
  return `<p class="private-search-hint" data-private-search-hint>${icon('lock', 15)}<span>Private text isn't searched. Try its title or tags.</span></p>`;
}
