Compare saved passages, turn a collection into a research brief, and revisit highlights you have not used recently.

## What's new

- **Ask with sources.** Ask a question about a saved page or your filtered highlights. Click a source reference to return to the passage behind it. Saving the answer keeps your question, the quoted excerpts and their source links together.
- **Compare highlights.** Choose **Highlights → Compare highlights**, select 2-8 passages, and look for agreements, contradictions or shared themes.
- **Research briefs.** Use **Draft research brief** on selected pages or within a collection to draft key points, supporting quotes and unanswered questions. Child collections are included. Review the draft, then save it as a new note.
- **Highlight review.** The new **Review highlights** view brings back passages you have not edited or marked reviewed for at least seven days. Annotate them, make a flashcard, or archive them from the queue. Archiving here does not delete the highlight; **Show archived** lets you restore it.
- **Duplicate warnings.** Selecting a passage you have already saved now offers **Open existing note** or **Save separately**.
- **AI status and cancellation.** See whether the local model is ready, downloading or unavailable, and use **Stop generation** to cancel a response.

## Fixes

- Changing a question or source selection clears the previous answer so it cannot be saved against the wrong input.
- A library refresh error after saving no longer turns a successful save into a failed one. Retrying a research-note save reuses the same note.
- Saved Q&A notes retain the original question. References to sources the model was not given are flagged instead of becoming clickable citations.
- AI flashcards are validated and saved as a complete batch, avoiding partially saved cards when a response is malformed.
- Long review queues now have pagination, dialogs have accessible names, and model status refreshes after generation.

## Install or update

Download the asset for your browser under **Assets**:

| Browser | Download                             |
| ------- | ------------------------------------ |
| Chrome  | `margin-0.9.18-chrome.zip`           |
| Edge    | `margin-0.9.18-edge.zip`             |
| Brave   | `margin-0.9.18-brave.zip`            |
| Firefox | `margin-0.9.18-firefox-unsigned.xpi` |

**New installation in Chrome, Edge or Brave:** extract the ZIP into a folder you plan to keep. Open `chrome://extensions`, `edge://extensions` or `brave://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the folder containing `manifest.json`. Refresh the page you want to highlight.

**Updating an unpacked installation:** export a full JSON backup from Margin first. Replace the files in the same browser-specific folder you originally loaded, click **Reload** on the extensions page, then refresh your open pages and library. Keep the existing extension entry; uninstalling removes its local data.

**Firefox:** open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select the XPI. This unsigned build is temporary and must be loaded again after restarting Firefox. Export a full backup before ending a temporary session.

The `chrome-web-store.zip` asset is for store submission, and `source.zip` is for development. Neither is the unpacked browser download. Checksums are included in `SHA256SUMS.txt`.

[Full installation and update guide](https://github.com/saeidshirazi/margin-web-highlighter/blob/v0.9.18/docs/INSTALL.md)

## Notes

Research generation requires compatible on-device browser AI. It does not send your passages to a cloud service. Long inputs may be shortened or omitted to fit the model; the research dialog reports this. Source references still need checking against the original text.

Review history and review-queue archives stay in the current browser and are excluded from sync and backups. Your original highlights remain in your library and full backups.

Automated AI checks use controlled model responses to test the interface and saving behavior. They do not verify Gemini Nano's answer quality or first-time downloads on every device.
