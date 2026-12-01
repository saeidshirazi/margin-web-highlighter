# Features in Margin 0.9.9

[Install](docs/INSTALL.md) · [Getting started](docs/GETTING-STARTED.md) · [Browser compatibility and tests](CROSS-BROWSER.md)

## New in 0.9

Save a named search to reuse a library view with its query, filters, and sort order. Open **Related highlights** on any library highlight to find other quotes with shared tags or words in quotes and notes.

**Proofread note** checks English drafts locally in the library and Quick Note editors. On a website, open **Proofread · English** beneath the note in a highlight’s annotation popup. Select a suggestion to find the text, then apply or ignore it.

Website annotation drafts survive closing the popup or reloading the page. Reopen the highlight to restore or discard the draft.

Optional GitHub update checks show a toolbar badge and release link for newer versions. Enable them under **Settings & backups → Extension updates**. GitHub packages update through the manual installation process.

The Highlights view brings individual quotes and their notes into one searchable list. Filter by color, tag, source type, collection, or bookmark status. Open a result to go to the annotation or PDF page. Copy a quote with its source title, web address when available, and PDF page number when known.

## New in 0.8

Nested collection navigation includes parent folders, subtree counts, collapse/expand and arrow-key controls. Rename/move operations update whole branches atomically and preserve source/annotation IDs. Bulk moves support drag-and-drop and Alt M; removing collection labels never deletes research. Undo keeps later note edits and refuses to overwrite sources moved/deleted afterward. Collections appear when they contain sources; empty folders are not stored separately.

Save up to 20 export presets for the current selection/filtered view, all sources, or a specific collection with its subcollections. Scope is explicit; empty/missing collections never fall back to the entire library. Presets can be updated/deleted, carry no passwords or keys, and are included in full JSON backups. They are local browser preferences and do not sync through Google Drive. Local collection renames/moves update scoped presets.

[Step-by-step organization guide](docs/ORGANIZATION.md).

## New in 0.7

- Local first-use checklist, dismiss/replay controls, and an offline practice page using real saved highlights.
- Quiet backup reminders after time or change thresholds, last-download status, seven-day snooze, configurable intervals and opt-out. Metadata is device-only and excluded from backups/sync.
- Website/saved-article location repair with old/new preview, cancellation, concurrent-edit protection, preserved original quote, and retention of linked notes/cards/audio. PDF repair is not included.

[Step-by-step tutorials](docs/GETTING-STARTED.md#new-in-07).

## Capture and organize

| Feature           | What it does                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------ |
| Web highlights    | Selection toolbar, right-click action, shortcuts, overlapping quotes, persistent quote/context anchors |
| Your colors       | Five defaults, custom picker, up to 12 palette entries, per-quote recoloring and color filters         |
| Quick mode        | Highlight each selection; number keys switch colors, Escape stops                                      |
| Notes             | Markdown notes on pages and highlights, standalone notes, source-linked quick capture                  |
| Library           | Grid/list views; full-text search; color/type/tag/bookmark/collection filters; sort and bulk actions   |
| Collections       | Nested path navigation, subtree counts, safe branch rename/move, bulk moves and undo                   |
| Details workspace | Docked, collapsible, resizable; inline layout on narrow windows; reduced-motion support                |
| Browser sidebar   | Notes/highlights beside the original source, with an inline quick-note editor                          |

## Read, listen, and learn

| Feature            | What it does / limits                                                                                                                    |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Offline reading    | Sanitized article text/HTML, shared highlights, typography controls and five themes; omits site images/scripts/styles                    |
| PDFs               | Local/remote PDFs up to 50 MB, text highlighting/notes/tags, standard annotated-PDF export; no OCR or encrypted PDFs                     |
| Audio notes        | Native local recording, attachment import, preview/playback/download/delete; 5-minute / 20 MB recording limit, 20 MB import limit        |
| Dictation          | Confirmed speech text inserted at the cursor; local/browser-service choices where supported; no required API in tested Firefox           |
| Read aloud         | Installed voices, speed, pause/resume/stop; online voices require explicit opt-in                                                        |
| Translation        | Automatic source choice, default output language, Persian/RTL handling; free website handoff with paste-back, optional local/API engines |
| Flashcards         | Cards from quotes, answer reveal and spaced review; optional local AI drafts                                                             |
| YouTube transcript | Capture already-visible transcript, annotate offline, timestamp links and follow-video behavior; live markup may change                  |
| Local AI           | Browser-supported summaries/questions/cards; model, hardware, language and browser dependent; no silent cloud fallback                   |

## Keep control of your data

- Markdown, Notion-friendly exports, AI-agent ZIPs, HTML, CSV, print/PDF digests, and Markdown import.
- Complete JSON backup with PDF/audio attachments, optional password encryption, atomic merge/restore, and repeat-safe import.
- Local IndexedDB storage; no required account, telemetry, subscriptions, or application server.
- Optional registered Google Drive app-data sync: records, settings, attachments, study progress, deletion markers, account isolation and conflict recovery. Official 0.8.1 packages include production web OAuth registration. [Setup](GOOGLE-DRIVE.md).

## Compatibility and practical limits

Chrome, Edge and Brave use Chromium builds; Firefox has its own event-background/sidebar build. Firefox currently requires temporary installation until Mozilla signing. Native local recording works in all tested browsers; dictation and on-device models have browser-specific limitations.

Browser settings pages, extension stores, built-in PDF viewers, other extensions, canvas text, closed shadow DOM, cross-origin frames and editable fields are not supported annotation targets. Some changed websites require locating quotes manually. Quotes remain stored even if they cannot be reattached.

Core browser regression suites, native synthetic-audio tests, backup/restore, PDF export validation and sync fixtures passed. Chrome/Edge/Firefox live Google setup was confirmed by the maintainer; Brave’s live Google authorization is not explicitly confirmed. Notion’s live importer, actual speech accuracy, all local models and every website are not certified. Details: [CROSS-BROWSER.md](CROSS-BROWSER.md).

## Research assistant additions (0.9.18)

- AI model readiness appears in the annotation editor, side panel and research dialogs. Stop generation cancels an active request; incomplete output cannot be saved.
- Ask with sources is available in a page's details and in Highlights. Valid `[S1]` references open supplied highlights or saved source text. Saved answers include the question, quoted source excerpts and URLs. Editing the question or source selection clears the previous result. References are generated by AI and need human verification.
- Highlights -> Compare highlights lets you choose 2-8 passages from the current filtered view and compare agreements, contradictions and themes.
- Draft research brief uses selected pages, or the pages in the current filtered library/collection (including child collections). It drafts key points, supporting quotes and unanswered questions, then saves a new note only when requested.
- AI research input is limited to 30 excerpts and approximately 20,000 serialized source characters. Long highlights are shortened; the dialog reports omitted/shortened excerpts. These tools require compatible local browser AI; they do not send source material to a cloud service.
- Selecting a quote already saved on the same source warns before creating another highlight. Open existing note extends its annotation; Save separately keeps an intentional duplicate. PDF matches respect page boundaries.
- Review highlights surfaces passages not edited or explicitly reviewed for seven days. Mark reviewed, annotate, create flashcards, or archive from the review queue. Show archived restores queue entries. Longer queues have Previous/Next controls. Review history and queue archives are browser-local and excluded from sync and full backups; original highlights remain in both.

Automated checks: `npm test`, `npm run test:ai`, and `npm run test:research-assistant`. AI UI checks use deterministic native API doubles; actual model quality and download behavior require a compatible device.

## Private notes and highlights (0.9.22)

Use **Lock note** on a page note or highlight, or **Add to library -> New private note**. One master password protects your vault. Each opening asks for it again. The library, side panel, Reader, Quick note and Flashcards use the same locked placeholders and direct unlock actions.

Saved highlight quotes, annotations, anchors, repair history and linked flashcard text are encrypted together. Private content is excluded from search, AI, ordinary clipboard actions and plaintext exports. Full JSON backups and sync keep it encrypted. Closing the private editor, leaving its tab, five idle minutes or **Lock now** clears its access. Save edits before leaving the tab.

Source titles, tags, original websites/files, attachments, unrelated cards and independently made older copies remain outside protection. There is no password reset that can recover encrypted content. Update all synced installations to 0.9.22 or later. Enter the password once to encrypt older private quotes before backing up or syncing.

See [private-note protection and limits](docs/PRIVATE-NOTES.md). Run `npm run test:private-notes` for real Web Crypto and cross-view password checks.
