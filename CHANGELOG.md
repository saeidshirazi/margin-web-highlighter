# Changelog

## 0.9.25

- Prepare the current Firefox build for public AMO submission with a new version number because 0.9.24 was already used for self-distribution. Features and application behavior are unchanged from 0.9.24.

## 0.9.24

- Rename the private editor's save action to Save & lock, matching its encrypted-save and close behavior.
- Show unsaved changes in existing private notes and mark new notes as not saved yet. Editing is paused during an encrypted save so later typing cannot be lost when the editor closes.
- Add keyboard-accessible Show/Hide controls to password fields. Submission hides revealed passwords, and closing or locking clears them regardless of visibility.
- Explain that private text is excluded from search when a query returns no pages or highlights. The hint suggests searching by title or tags and appears only when the library contains protected records.

## 0.9.23

- Update the extension's display name to Margin — Private Highlights & Notes.
- Rewrite the README around local storage, selected-content encryption, installation and everyday reading workflows.
- Add five screenshots from the released extension, with sample content and links to full-size images.
- Clarify the distinction between private-record encryption, ordinary library storage and backup encryption in the security documentation. Refresh browser-package naming examples.

## 0.9.22

- Protect saved highlight quotes and annotations together, including their anchors, repair history and linked flashcard text. Private records stay encrypted in backups and sync.
- Require the master password each time a private note opens. Closing an editor clears its key access; opening another note cannot reuse it to skip the password prompt.
- Apply the same private placeholders and unlock flow in All pages, Highlights, source details, the sidebar, Reader, Quick note and Flashcards. Standalone cards open their password prompt directly, and website links target the exact private annotation.
- Mask private highlights on source cards even when the page note is unprotected. Remove private quotes from search, AI sources, ordinary clipboard actions and plaintext exports.
- Upgrade older private annotations and their private recovery copies after password verification. Block new backups and sync until older saved quotes are encrypted.
- Close stale dialogs when a note is protected in another tab. Keep protected cards intact through backup ID remapping and restore them when protection is explicitly removed.

## 0.9.21

- Put a visible lock control on note cards, page notes and highlight annotations. Lock or open a private note directly from its library card.
- Show a Private note badge, decorative blurred lines and an Unlock to read button for protected notes. Hidden text is never rendered behind the blur.
- Make the private editor's unlocked state explicit while keeping saves encrypted. Add an Unlock in library shortcut to protected website annotations.
- Keep privacy controls usable in grid and list layouts, dark mode and narrow windows.

## 0.9.20

### Fixed

- Detect web-page scripts left behind after an extension update or reload. Show a reconnect notice instead of "Extension context invalidated", stop stale handlers, and keep open annotation text available to copy before refreshing.
- Keep the website open until you choose to refresh, preserving work in the page itself.

## 0.9.19

- Add a master-password vault for selected page and highlight note text, plus a New private note option that encrypts text before its first save.
- Keep protected text encrypted in local storage, full JSON backups and sync. Search, AI tools and ordinary exports cannot access unlocked text from the private editor.
- Lock private editors when their tab is hidden or another tab is activated, after five minutes without activity, or with Lock now.
- Rotate the encryption key and re-encrypt protected notes and local sync-recovery copies atomically when the master password changes.
- Block stale ordinary editors from overwriting protected notes, close exposed editors in other tabs when a note is locked, and preserve local recovery copies in encrypted form.
- Pause sync if a concurrent unencrypted copy conflicts with a protected note. Update all synced devices before using private notes.
- Titles, highlighted quotes, tags, attachments, flashcards and copies made before protection remain outside the note vault. Forgotten master passwords cannot be reset to recover encrypted text.

## 0.9.18

### Added

- Ask questions with source references that open the original highlight or saved passage. Saved Q&A notes keep the question, answer, quoted evidence and source links.
- Compare 2-8 highlights for agreements, contradictions and common themes.
- Draft research briefs from selected pages or a filtered collection, including its child collections.
- See local AI model readiness and stop a response while it is being generated.
- Open an existing annotation or save a separate occurrence when a selected passage is already highlighted.
- Revisit older highlights in a review queue, create flashcards, mark passages reviewed, and archive or restore queue entries without deleting highlights.

### Fixed

- Clear an old answer when its question or selected passages change, and prevent input changes during generation or saving.
- Keep a successful research-note or flashcard save successful when refreshing the library fails. Retried research-note saves reuse the same note instead of creating duplicates.
- Flag source references that were not supplied to the model and keep them out of clickable citations.
- Validate AI flashcards as a complete batch and save them in one transaction, preventing malformed output from leaving partially saved cards.
- Refresh model readiness after generation and make review queues longer than 20 highlights fully accessible through pagination.
- Add accessible dialog names and align package metadata with the release version.

## 0.9.17

- Fix streamed AI responses losing earlier words by accumulating the native API's incremental chunks in the annotation card, side panel, and library Explain dialog.
- Release consumed pre-warmed sessions after each run and clean up sessions created after an editor closes. Background pre-warming only uses models that are already downloaded.
- Forward cancellation through summary creation and generation; cancelled and empty responses no longer count as completed results.
- Keep copy, add-to-note, and save actions disabled until generation completes; prevent overlapping requests and stale UI updates after closing or refreshing.
- Add focused AI regression tests and a Chromium UI suite covering streaming, summaries, tags, Q&A, note saving, cancellation, errors, and session cleanup. Run the AI UI suite in CI.

## 0.9.16

- **AI response now streams word-by-word** — text appears immediately as Gemini Nano generates it, instead of waiting for the full response. Works in the floating annotation card, the side panel, and the library Explain dialog.
- **Session pre-warming** — the AI language model session is created in the background as soon as you open the annotation editor, so it is ready by the time you click Explain or Summarize. Subsequent calls within the same editor reuse the warm session without paying the setup cost again.
- **Faster second click** — after a result is shown a fresh session is pre-warmed immediately, making repeated AI use in the same session noticeably snappier.

## 0.9.15

- Redesign on-device AI as a completely separate **AI Assistant** collapsible card below the note editor in the floating annotation box — no longer mixed with note formatting tools.
- AI results (Explain / Summarize) now appear in a dedicated read-only result area inside the AI card, with **Add to note** and **Copy** actions. AI output is never automatically inserted into the note textarea.
- Fix on-device AI availability check in the library Explain dialog to support both modern `window.ai.languageModel` and legacy `globalThis.LanguageModel` APIs — users on newer Chrome builds no longer see a false "unavailable" message.
- Keep **Auto-tags** button alongside the Tags field for quick tag generation.
- AI Assistant card is collapsed by default and expands on first use — click the ✦ AI Assistant header to toggle.

## 0.9.14

- Add on-device AI tools (Explain, TL;DR, and Auto-tags) directly inside the on-page floating annotation editor.
- Add an On-Device AI assistant to the browser side panel for 1-click page summaries and grounded Q&A with Markdown copy and save-to-note capabilities.
- Modernize local AI support for both modern `window.ai` namespaces (`languageModel` / `summarizer`) and legacy Prompt API globals.

## 0.9.13

- Add built-in voice-to-text dictation with a microphone icon in the on-page floating annotation editor, note modals, and the side panel quick note.
- Support live speech transcription with intelligent cursor insertion and active recording pulse indicator across all supported browsers.

## 0.9.12

- Bound native browser test shutdown after assertions finish, preserving failed test outcomes.
- Publish the unified browser and keyless Chrome packages with the verified test cleanup.

## 0.9.11

- Align all browser packages and both Chrome installation variants in one versioned release.
- Include the keyless Chrome upload ZIP in public release checksums while preserving fixed identities for unpacked installs.
- Produce reproducible archives across build timezone, file ordering and text line endings.

## 0.9.10

- Add a dedicated Chrome Web Store package that omits the conflicting development key.
- Keep fixed-ID unpacked Chrome, Edge and Brave builds unchanged.
- Validate store package identity, public OAuth configuration, version and archive contents before upload.

## 0.9.9

- Remember the last pronunciation voice chosen for each language.
- Use one fixed-width button that switches between Stop and Repeat.

## 0.9.8

- The pronunciation toolbar detects when playback finishes and offers Repeat with the selected voice.

## 0.9.7

- Preserve newer note drafts when an edit is reverted in another tab.
- Restore research from backups even when the export preset list is full, and report skipped presets.
- Clear GitHub update alerts when GitHub access is revoked.
- Prevent older PDF renders from updating the viewer after a zoom change.

## 0.9.6

- Save a named library search with its view, filters, and sort order, then run it again on the current library.
- Find related highlights by shared tags or words in quotes and notes. Each match shows why it appeared.

## 0.9.5

- Recover unsaved website annotation notes after closing the popup or reloading a page. Restore or discard the draft when you reopen the highlight.

## 0.9.4

- Added compact offline English proofreading to the annotation popup on websites.

## 0.9.3

- Added on-device English proofreading for library notes and Quick Note drafts. Review suggestions as you type, then apply or ignore them individually.

## 0.9.2

- Made PDF saves, settings patches, and study reviews atomic. Repeated undo keeps newer highlight edits.
- Unified Markdown sanitization and escaped record IDs in UI attributes.
- Enforced the PDF download limit while streaming, and fixed bookmark reloads and library search navigation.
- Split the export dialog into a focused module, updated architecture documentation, and organized local release archives by version.

## 0.9.1

- Added optional GitHub release alerts. Enable checks in **Settings & backups → Extension updates** to see a toolbar badge and release link when a newer version is available.

## 0.9.0

- Browse individual quotes and notes across sources in the new Highlights view. Search and combine filters, then open the matching annotation or PDF page.
- Copy a quote with its source title, web address when available, and PDF page number when known.

## 0.8.3

- Translate selections in Margin without an API key, with a local cache and optional LibreTranslate fallback.
- Pronounce selections with automatic language detection and US or UK English voices when available.
- Resume offline articles and PDFs, with optional reading-position sync through Google Drive.
- Jump to matching passages from library search and extract key points offline. Compatible on-device models can also explain a highlight.
- Preview plain or encrypted backup restores before merging.

## 0.8.1

- Enabled Google Drive sign-in in the public downloads.
- Gave the public Chrome build a stable extension ID. See the [migration steps](docs/INSTALL.md#update-without-losing-your-library) before updating an older installation.

## 0.8.0

- Added nested collections, bulk moves, and undo.
- Added saved Markdown, Notion, and research export presets.

## 0.7.0

- Added backup reminders, highlight repair, and a practice page.

## 0.6.0

- First public release for Chrome, Edge, Brave, and Firefox.

[GitHub releases](https://github.com/saeidshirazi/margin-web-highlighter/releases)
