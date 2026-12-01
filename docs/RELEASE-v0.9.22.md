Private highlights now protect the quote and annotation together, with one consistent unlock process across Margin.

## Added and improved

- A private highlight encrypts its quote, annotation, location anchor, repair history and linked flashcard text.
- The same locked placeholder and unlock control appear in All pages, Highlights, source details, the side panel, Reader, Quick note and Flashcards.
- Click a private standalone note card to open its password prompt directly. Website links open the exact private annotation in the library.
- Each opening requires your master password. Closing the editor clears access, so another note cannot open using an earlier unlock.
- Private quotes stay out of search, AI input, ordinary clipboard actions and plaintext exports. Backups and sync retain encrypted records.

## Updating existing private notes

Update every synced installation to **0.9.22 or later**, then enter the master password once to encrypt quotes left visible by earlier private-note versions. This also upgrades their private recovery copies. New backups and sync wait until this upgrade finishes.

Source titles, tags, original websites/files, attachments and independent older copies stay outside the vault. Earlier backups are unchanged. There is no password reset that can recover encrypted content.

## Install or update

Download the ZIP for your browser under Assets and extract it. On your browser's extensions page, enable Developer mode and choose **Load unpacked**, selecting the folder containing `manifest.json`.

For an existing unpacked installation, back up your notes first if available, replace files in the same folder, click **Reload** on the existing extension entry, refresh open websites and reopen the library. Do not uninstall to update. If an older private quote needs upgrading, enter the password before making the new backup.

The Firefox XPI is unsigned and intended for temporary loading through `about:debugging`. The Chrome Web Store ZIP is a submission artifact. Checksums and source code accompany the downloads.

[Private-note guide](https://github.com/saeidshirazi/margin-web-highlighter/blob/v0.9.22/docs/PRIVATE-NOTES.md)
