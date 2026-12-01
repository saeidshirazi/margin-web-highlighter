Keep selected written notes private with a master-password vault.

## What's new

- **New private note:** choose **Add to library -> New private note** to encrypt text before its first save.
- **Lock existing notes:** protect a page note or highlight annotation with **Lock note**. One master password unlocks your vault; editing and saving keep the text encrypted.
- **Automatic locking:** private editors lock when you leave their tab or after five minutes without activity. Use **Lock now** whenever you finish reading.
- **Password changes:** **Settings & backups -> Private notes** changes the master password, rotates the encryption key, and re-encrypts protected notes together.

Protected text stays encrypted in full JSON backups and sync. Search, AI features and plain-text exports do not receive the unlocked text. Ordinary exports show a placeholder.

## Fixed

Pages left open during an extension update now show a reconnect notice instead of "Extension context invalidated". Margin stops the stale scripts and keeps open annotation text available to copy before refreshing. Websites are never refreshed automatically.

## Before using protection

Update every synced installation to **0.9.19 or later** first. Titles, highlighted quotes, tags, attachments and flashcards stay visible. Copies already saved in other backups, exports or devices are not retroactively protected.

Use a long, unique master passphrase and keep a full JSON backup. There is no password reset that can recover encrypted text. Notes restored from an older backup need the password used for that backup.

The encryption and storage paths are tested, including wrong passwords, tampering, backups, sync conflicts and key rotation. This is not an independent security audit.

## Install or update

Download `margin-0.9.20-chrome.zip`, `margin-0.9.20-edge.zip` or `margin-0.9.20-brave.zip` under Assets. Extract it, open your browser's extensions page, enable Developer mode and choose **Load unpacked**, selecting the folder containing `manifest.json`.

For an existing unpacked installation, export a full JSON backup first, replace files in the same browser-specific folder, click **Reload** on the existing extension entry, and refresh open pages. Do not uninstall to update.

The unsigned Firefox XPI loads through **about:debugging -> This Firefox -> Load Temporary Add-on** and must be loaded again after Firefox restarts. Export a backup before ending a temporary session.

The Chrome Web Store ZIP is a submission artifact, not a store listing. The source ZIP is for development. Checksums accompany the browser downloads.

[Private-note protection and limits](https://github.com/saeidshirazi/margin-web-highlighter/blob/v0.9.20/docs/PRIVATE-NOTES.md) · [Install and update guide](https://github.com/saeidshirazi/margin-web-highlighter/blob/v0.9.20/docs/INSTALL.md)

## Updating an existing installation

After reloading Margin on Chrome's extensions page, refresh any web pages that were already open and reopen the Margin library. Those tabs still contain scripts from the previous version until refreshed. You do not need to uninstall Margin or clear your notes.

Future reloads show a reconnect notice on affected pages. Open annotation text remains available to copy before you refresh, and Margin never refreshes a website automatically.
