# Margin — Private Highlights & Notes

Margin is a free, open-source web highlighter and research library. Keep useful passages and your own thoughts together, with your library stored in your browser by default. Encrypt selected notes and saved highlights when you want them protected by a master password.

[Chrome Web Store](https://chromewebstore.google.com/detail/margin-%E2%80%94-local-web-highli/ghjfaohnopcmacpmjlojocdjlpmdbfhl) · [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/margin-highlights-notes/) · [GitHub downloads](https://github.com/saeidshirazi/margin-web-highlighter/releases/latest) · [Getting started](docs/GETTING-STARTED.md) · [Privacy](PRIVACY.md) · [Release notes](CHANGELOG.md)

![Margin library with nested collections, colored highlights, saved documents and a locked private note](docs/images/library-overview.png)

_Screenshots show version 0.9.22 with sample content._

## Privacy and control

You can use the core features without an account or subscription. Margin does not include telemetry. Google Drive sync is optional.

- **Local library:** ordinary research is stored in the extension's browser database. It is not all encrypted automatically.
- **Selected private content:** lock a standalone note, page note or saved highlight. A private highlight encrypts its quote, annotation, location anchor, repair history and linked flashcard text. Each opening requires your master password.
- **Clear limits:** titles, tags, original websites, saved source files, audio attachments and independently made older copies remain outside the vault. Private-note protection does not lock the whole library. There is no password reset that can recover encrypted content.
- **Your choice of services:** private records keep their encryption during optional sync. Online translation and browser speech services have their own data handling; review the available options before enabling them.

[How private notes work](docs/PRIVATE-NOTES.md) · [Storage, permissions and optional services](PRIVACY.md) · [Security policy](SECURITY.md)

## What you can do

- **Keep context while reading.** Highlight supported web pages and text-based PDFs. Add Markdown annotations, page notes, standalone notes or voice recordings. The side panel keeps your notes beside the source.
- **Build a library you can find things in.** Use tags, nested collections, saved searches and filters. Open related highlights to follow connections between sources.
- **Read at your own pace.** Save articles for offline reading, adjust the reader, and resume your place in an article or PDF. Read aloud and dictation are available where the browser supports them.
- **Revisit useful ideas.** Create flashcards with spaced review and return to older passages through the highlight review queue.
- **Work with your sources.** On compatible devices, optional on-device AI can explain passages, answer questions with source references, compare highlights and draft research briefs. Check generated answers against the sources; support depends on the browser, hardware, language and available models.
- **Take your work with you.** Import Markdown, export research for another notes app, or create a full backup that includes PDF and audio attachments. Optional Drive sync can carry your library and reading positions between supported installations.

[Full feature guide](FEATURES.md) · [Export and backup guide](docs/EXPORTS.md) · [Google Drive setup](GOOGLE-DRIVE.md)

## Install

| Browser            | Where to start                                                                                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Chrome**         | [Chrome Web Store listing](https://chromewebstore.google.com/detail/margin-%E2%80%94-local-web-highli/ghjfaohnopcmacpmjlojocdjlpmdbfhl), or the `-chrome.zip` asset in the latest GitHub release |
| **Microsoft Edge** | The `-edge.zip` asset in the [latest GitHub release](https://github.com/saeidshirazi/margin-web-highlighter/releases/latest)                                                                     |
| **Brave**          | The `-brave.zip` asset in the [latest GitHub release](https://github.com/saeidshirazi/margin-web-highlighter/releases/latest)                                                                    |
| **Firefox**        | [Install from Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/margin-highlights-notes/) for the signed version and automatic updates                                             |

For a manual Chromium installation, extract the ZIP for your browser, enable **Developer mode** on its extensions page, and choose **Load unpacked**. Select the folder containing `manifest.json`, then refresh the website you want to highlight. Open PDFs through **Margin library -> Add to library -> PDF**.

Browser stores have their own review cycles, so their versions can differ from the latest GitHub release. Store and manual installations can also have separate libraries: export a full JSON backup before switching between them.

**Already installed manually?** Keep a backup, replace files in the same browser-specific folder, and reload the existing extension entry. Refresh website tabs and reopen the library. Do not uninstall to update. [Update without losing your library](docs/INSTALL.md#update-without-losing-your-library).

[Installation and troubleshooting](docs/INSTALL.md) · [Browser requirements and differences](CROSS-BROWSER.md)

## Try your first highlight

1. Open an ordinary article, select a passage, and choose a highlight color.
2. Click the highlighted passage to add a note about why it matters.
3. Open the library to organize the source and find it again.
4. To protect a saved quote and its annotation, choose **Lock note** in the library. Use **Unlock note** and your master password to read or edit it later.

Browser settings pages, extension stores and the browser's built-in PDF viewer cannot be annotated. Use Margin's PDF viewer for documents with a selectable text layer. A changed website may need a saved quote's location repaired; its stored record stays in your library.

## Screenshots

Open any image to see it at full size.

**Web annotations and PDF highlighting**

<p>
  <a href="docs/images/web-annotation.png"><img src="docs/images/web-annotation.png" alt="A web article with two colored highlights and an open annotation editor containing Markdown notes and tags" width="49%"></a>
  <a href="docs/images/pdf-highlighting.png"><img src="docs/images/pdf-highlighting.png" alt="Margin's PDF viewer showing highlighted passages in a sample reading guide and an annotated-PDF export control" width="49%"></a>
</p>

**Password-protected notes and portable exports**

<p>
  <a href="docs/images/private-note-unlock.png"><img src="docs/images/private-note-unlock.png" alt="A master-password prompt in front of locked private notes and highlights" width="49%"></a>
  <a href="docs/images/export-research.png"><img src="docs/images/export-research.png" alt="The export dialog with destination choices and a Notion import bundle selected" width="49%"></a>
</p>

The private-note blur is a placeholder. Decrypted text is only shown inside the authenticated editor, and closing that editor clears its access.

## Build from source

Use Node.js 24 or newer:

```sh
npm ci
npm test
npm run build:all
```

Load `dist` for Chrome, `dist-edge` for Edge, `dist-brave` for Brave, or `dist-firefox/manifest.json` as a temporary Firefox add-on. Use the configured public release packages if you want the released Drive sign-in setup; development configuration is documented separately.

[Development and browser tests](CONTRIBUTING.md) · [Architecture](ARCHITECTURE.md)

## Help improve Margin

[Report a bug or suggest a feature](https://github.com/saeidshirazi/margin-web-highlighter/issues/new/choose). Include your browser, extension version and a reproducible example. Use sample content instead of a personal research backup.

For a security issue, follow the [private reporting instructions](SECURITY.md). Small fixes, clearer documentation and focused pull requests are welcome; see [Contributing](CONTRIBUTING.md).

Margin is available under the [MIT license](LICENSE). You can inspect the [source](src), build it yourself and follow changes in the [release notes](CHANGELOG.md).
