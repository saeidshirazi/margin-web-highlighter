# Private notes and highlights

Lock a page note, standalone note or saved highlight with one master password. Locked highlights protect **both the quote and annotation**, including their saved anchor, repair history and linked flashcard text.

## Lock and unlock

1. Choose **Lock note** beside a note or highlight. Set a master passphrase of at least 12 characters the first time. For a new sensitive note, choose **Add to library -> New private note** to encrypt it before its first save.
2. Locked cards and panels show a closed padlock, **Private note** or **Private highlight**, and decorative blurred lines. No private text is placed behind the blur.
3. Click the standalone note card, **Unlock note**, or **Unlock to read**. Enter the master password. Use Show/Hide to check a passphrase while typing; it is hidden again on submission and cleared when the prompt closes. Each opening requires the password, including immediately after closing another private editor.
4. Read or edit in the private editor. **Save & lock** encrypts the changes and closes the editor. An unsaved-changes indicator follows edits, and a new note is marked as not saved yet. Save before switching tabs: unsaved private edits are cleared when the editor locks.
5. **Lock now**, closing the editor, leaving its tab, five idle minutes, or reloading the extension clears the editor's key access. **Remove password protection** is an explicit action inside the authenticated editor; it restores the quote, annotation, anchor and linked cards to ordinary storage.

The same controls work in All pages, Highlights, source details, the side panel, the Reader, Quick note and Flashcards. From a website or PDF, opening a private highlight takes you to that exact note's password prompt in the trusted library. Passwords are never requested by a website overlay.

When a search returns no results and the library has protected content, a hint explains that private text is not searched and suggests its title or tags. Private data stays out of search, AI prompts, ordinary clipboard actions and plaintext exports. Linked private cards open through the parent private highlight. Private highlights are not painted on source pages while locked because their saved positions are encrypted too.

## Updating older private annotations

Update **all synced installations to 0.9.22 or later** before using quote protection. Earlier private-note versions protected the annotation while leaving its source quote visible.

Enter the master password once to upgrade older protected highlights in that vault. Margin encrypts their quotes, anchors, repair history, linked cards and local private sync-recovery copies. Until upgraded, the UI masks these quotes and creating a new backup or syncing is blocked with an explanation. Importing an old backup may require this upgrade again. Backups already saved elsewhere are not retroactively changed.

## What stays outside protection

Source titles, URLs, tags and collection names remain visible. Use a generic title if it is sensitive. Original websites, saved articles, PDFs and audio files keep their original contents: this feature protects Margin's saved private record, not the original source or every independently made copy of its words. Unrelated flashcards, older exports/backups, browser history and other devices may also hold earlier copies.

An authenticated editor necessarily has decrypted content in memory. Fields are cleared when it closes or locks, but JavaScript cannot guarantee forensic erasure of browser or OS memory. This feature does not protect against a compromised browser or malicious code running inside the extension.

## Backups and sync

Full JSON backups and Drive sync preserve encrypted private records and encrypted key metadata. Markdown, HTML, CSV, agent and PDF annotation exports omit private content or show placeholders. Such exports cannot recover it. A full backup restores private records across local ID changes; imported vaults still require their original password.

Changing the master password generates a fresh data key and re-encrypts the vault's current private records, linked cards and encrypted recovery copies atomically. Existing backups keep their previous password. There is no password reset that can recover encrypted content. Keep the passphrase in a trusted password manager and retain full JSON backups.

Concurrent plaintext sync conflicts stop sync and keep local data. Update the other installation and protect the conflicting copy before retrying.

## Cryptographic design and verification

Browser Web Crypto provides AES-256-GCM, a fresh random 96-bit IV for each write, and a random 256-bit vault key. PBKDF2-SHA-256 with a random 128-bit salt and 600,000 iterations derives the password key that wraps the vault key. The password and unwrapped key are not persisted. The highlight envelope authenticates its format version; downgrading or tampering with it fails decryption.

Tests cover real encryption, password errors, quote/anchor/card redaction, backups and ID remapping, sync recovery, rotation, migration, repeated password prompts, cancellation and the extension's major views. These checks are not an independent security audit.
