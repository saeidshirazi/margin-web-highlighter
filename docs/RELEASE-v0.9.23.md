Margin is now **Margin — Private Highlights & Notes**.

This release updates the extension's display name and makes the project documentation easier to use.

## What changed

- Use the new name in the browser's extension list and submitted store package.
- Give the README a privacy-first introduction, clearer installation instructions, a short getting-started walkthrough, and links to help and source code.
- Add five screenshots showing the library, web annotations, PDF highlighting, the private-note password prompt and research exports.
- Explain which records are encrypted, which source files and metadata remain visible, and how full-backup encryption differs from private-note protection.

## Install or update

For Chrome Web Store submission, upload **margin-0.9.23-chrome-web-store.zip** to the existing item. The package contains the approved name, Margin — Private Highlights & Notes. Store publication still requires Google's review.

For a manual installation, download your browser's ZIP under Assets, extract it, enable Developer mode on the browser's extensions page, and choose **Load unpacked**. Select the folder containing `manifest.json`.

To update an existing unpacked installation, keep a full JSON backup, replace files in the same browser-specific folder, reload the existing extension entry, refresh website tabs and reopen the library. Do not uninstall to update. Read the identity-migration guidance before switching between store and manual installations.

The Firefox XPI is unsigned and loads temporarily through `about:debugging`. Checksums and the source archive accompany the browser downloads.

[Installation guide](https://github.com/saeidshirazi/margin-web-highlighter/blob/v0.9.23/docs/INSTALL.md) · [Private-note guide](https://github.com/saeidshirazi/margin-web-highlighter/blob/v0.9.23/docs/PRIVATE-NOTES.md)
