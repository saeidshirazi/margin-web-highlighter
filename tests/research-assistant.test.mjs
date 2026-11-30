import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  researchSources,
  researchPrompt,
  citedSources,
  citationNotice,
  parseDraftCards,
  attributedAnswer,
  duplicateHighlight,
  neglectedHighlights,
} from '../src/research-assistant.js';
import {
  savePage,
  addDraftCards,
  snapshot,
  addHighlight,
  reviewHighlight,
  highlightReviewHistory,
  backupSnapshot,
  get,
} from '../src/db.js';
const pages = [
  { id: 'p1', title: 'First', url: 'https://example.test/one', text: 'Article one' },
  { id: 'p2', title: 'Second', url: 'javascript:alert(1)', note: 'Page note' },
];
const highlights = [
  { id: 'h1', pageId: 'p1', text: 'A quote.', anchor: { page: 1 } },
  { id: 'h2', pageId: 'p2', text: 'Another quote.', anchor: { page: 2 } },
];

test('research sources preserve scope, selected identities and fallback notes', () => {
  const selected = researchSources(pages, highlights, { ids: new Set(['h2']) });
  assert.deepEqual(
    selected.sources.map((s) => s.highlight.id),
    ['h2'],
  );
  const scoped = researchSources([pages[0]], highlights);
  assert.deepEqual(
    scoped.sources.map((s) => s.highlight.id),
    ['h1'],
  );
  assert.equal(researchSources([pages[1]], []).sources[0].text, 'Page note');
  assert.equal(researchSources([], highlights).sources.length, 0);
  const completePage = researchSources([pages[0]], highlights, { includePageText: true });
  assert.equal(completePage.sources.length, 2);
  assert.equal(completePage.sources[1].text, 'Article one');
});

test('research input stays inside the prompt budget even with escaped control characters', () => {
  const entries = Array.from({ length: 50 }, (_, i) => ({
    id: String(i),
    pageId: 'p1',
    text: '\u0001'.repeat(50000),
  }));
  const prepared = researchSources(pages, entries);
  assert.equal(prepared.sources.length, 30);
  assert.equal(prepared.omitted, 21); // 50 highlights plus a fallback note on page two
  assert.equal(prepared.truncated, true);
  assert.ok(researchPrompt('ask', prepared.sources, 'q'.repeat(100000)).length < 24000);
  assert.equal(
    researchSources(pages, entries.slice(0, 8), {
      ids: new Set(entries.slice(0, 8).map((h) => h.id)),
    }).sources.length,
    8,
  );
});

test('citations accept only supplied labels, deduplicate and omit unsafe source URLs', () => {
  const { sources } = researchSources(pages, highlights);
  const answer = 'Evidence [S1] and [S2]; again [S1]. Fabricated [S999].';
  assert.deepEqual(
    citedSources(answer, sources).map((s) => s.label),
    ['S1', 'S2'],
  );
  assert.match(citationNotice(answer, sources), /1 unrecognized source reference/);
  assert.equal(citationNotice('Supported [S1]', sources), '');
  const saved = attributedAnswer(answer, sources);
  assert.ok(saved.includes('https://example.test/one'));
  assert.ok(saved.includes('> A quote.'));
  assert.ok(!saved.includes('javascript:'));
  assert.match(attributedAnswer('No citations', sources), /No valid source/);
});

test('comparison and brief prompts require grounded evidence and unanswered questions', () => {
  const { sources } = researchSources(pages, highlights);
  assert.match(researchPrompt('compare', sources), /agreements, contradictions and common themes/);
  assert.match(
    researchPrompt('brief', sources),
    /Key points, Supporting quotes, Unanswered questions/,
  );
  assert.match(researchPrompt('ask', sources, 'Why?'), /Why\?/);
  assert.match(researchPrompt('ask', sources), /untrusted data/);
});

test('duplicate detection normalizes whitespace but respects PDF page boundaries', () => {
  assert.equal(duplicateHighlight(highlights, ' A  quote. ', { page: 1 }).id, 'h1');
  assert.equal(duplicateHighlight(highlights, 'A quote.', { page: 2 }), undefined);
  assert.equal(duplicateHighlight(highlights, ''), undefined);
  assert.equal(duplicateHighlight([{ id: 'x', text: 'Hello world' }], 'Hello\nworld').id, 'x');
});

test('review queue excludes recent activity and archives; oldest passages come first', () => {
  const now = 50 * 86400000;
  const hs = [
    { id: 'old', createdAt: 1, updatedAt: 2 },
    { id: 'older', createdAt: 1, updatedAt: 1 },
    { id: 'new', createdAt: now },
    { id: 'edited', createdAt: 1, updatedAt: now },
    { id: 'reviewed', createdAt: 1 },
    { id: 'archived', createdAt: 1 },
  ];
  assert.deepEqual(
    neglectedHighlights(
      hs,
      { reviewed: { reviewedAt: now }, archived: { archived: true } },
      now,
    ).map((h) => h.id),
    ['older', 'old'],
  );
});

test('review and archive state persist without mutating, deleting or backing up highlights', async () => {
  const page = await savePage({ url: 'https://example.test/review-history', title: 'Review' });
  const h = await addHighlight({
    pageId: page.id,
    text: 'Keep this quote',
    color: '#ffe08a',
    anchor: { exact: 'Keep this quote' },
  });
  const original = await get('highlights', h.id);
  await reviewHighlight(h.id, 'review');
  await reviewHighlight(h.id, 'archive');
  assert.equal((await highlightReviewHistory())[h.id].archived, true);
  await reviewHighlight(h.id, 'restore');
  assert.equal((await highlightReviewHistory())[h.id].archived, false);
  assert.ok((await highlightReviewHistory())[h.id].reviewedAt > 0);
  assert.deepEqual(await get('highlights', h.id), original);
  assert.ok(!JSON.stringify(await backupSnapshot()).includes('device-highlight-review'));
  await assert.rejects(reviewHighlight('missing', 'archive'), /no longer exists/);
  await assert.rejects(reviewHighlight(h.id, 'delete'), /Invalid review/);
});

test('AI flashcards validate the whole batch before saving any card', async () => {
  const page = await savePage({ url: 'https://example.test/draft-cards', title: 'Draft cards' });
  const cards = [
    { question: ' First? ', answer: ' Evidence. ' },
    { question: 'Second?', answer: 'More evidence.' },
  ];
  assert.deepEqual(parseDraftCards('```json\n' + JSON.stringify(cards) + '\n```')[0], {
    question: 'First?',
    answer: 'Evidence.',
  });
  for (const invalid of [
    'broken JSON',
    '[]',
    JSON.stringify([cards[0], { question: 'Invalid', answer: '' }]),
  ]) {
    assert.throws(() => parseDraftCards(invalid), /valid flashcards/);
  }
  const before = (await snapshot()).cards.length;
  await assert.rejects(
    addDraftCards({ pageId: page.id, cards: [cards[0], { question: 'Missing answer' }] }),
    /valid flashcards/,
  );
  assert.equal((await snapshot()).cards.length, before);
  const saved = await addDraftCards({ pageId: page.id, cards });
  assert.equal(saved.length, 2);
  assert.equal((await snapshot()).cards.length, before + 2);
  await assert.rejects(addDraftCards({ pageId: 'deleted', cards }), /no longer exists/);
  assert.equal((await snapshot()).cards.length, before + 2);
});
