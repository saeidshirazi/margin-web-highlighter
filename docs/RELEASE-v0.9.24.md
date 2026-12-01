Small improvements make private notes easier to save, unlock and find.

## What changed

- **Save & lock:** the private editor's save button now describes what it does: encrypt the changes and close the editor.
- **Unsaved-change feedback:** existing private notes show when their text has changed. New notes are marked as not saved yet. Input is paused while an encrypted save is in progress.
- **Show/Hide passwords:** check a passphrase while typing using a keyboard-accessible control. Submission hides it again; closing or locking clears it, including when it was revealed.
- **A clearer empty search:** when protected content exists and a search returns no results, Margin explains that private text is excluded and suggests searching its title or tags.

Private notes still require the master password for every opening. Save edits before leaving the tab; unsaved private text is cleared when the editor locks.

## Install or update

For Chrome Web Store submission, upload **margin-0.9.24-chrome-web-store.zip** to the existing item and use the corrected, shorter store description. Store publication requires Google's review.

For a manual installation, download your browser's ZIP under Assets, extract it, enable Developer mode on the browser's extensions page, and choose **Load unpacked**. Select the folder containing `manifest.json`.

To update an existing unpacked installation, keep a full JSON backup, replace files in the same browser-specific folder, reload the existing extension entry, refresh website tabs and reopen the library. Do not uninstall to update. Read the identity-migration guidance before switching between store and manual installations.

The Firefox XPI is unsigned and loads temporarily through `about:debugging`. Checksums and the source archive accompany the browser downloads.

[Installation guide](https://github.com/saeidshirazi/margin-web-highlighter/blob/v0.9.24/docs/INSTALL.md) · [Private-note guide](https://github.com/saeidshirazi/margin-web-highlighter/blob/v0.9.24/docs/PRIVATE-NOTES.md)
