# Roadmap

Version 0.8 includes nested collection management and saved export presets, alongside 0.7’s backup reminders, highlight repair and first-use guidance. The current release’s implemented features are listed in [FEATURES.md](FEATURES.md). These are future improvements, not promises or shipped functionality.

- Mozilla signing for permanent Firefox installation.
- Broader live Google authorization checks outside the former test-user account and ongoing OAuth branding review if Google requests it.
- Broader real-site and accessibility testing.

Keep core highlighting, reading, local notes and exports free of accounts and subscriptions. Direct Notion API access, OCR and other services should be considered only when they improve the experience without undermining that core.

## Writing GitHub release notes

Write release notes for people installing and using Margin. Keep the tone plain, specific and natural. Lead with the useful changes, then cover:

- What was added, where to find it, and what it helps the user do.
- Bugs fixed and the behavior users will notice.
- Which browser asset to download, how to install it, and how to update an existing installation without uninstalling it.
- Relevant limits, including local AI requirements, unsigned Firefox builds and browser-local data that does not sync.

Avoid promotional claims, generic AI-style introductions, internal implementation summaries and claims that everything works perfectly. Mention verification only when it was actually run, and distinguish controlled test responses from real model or provider testing. A store upload ZIP is not a published store listing.

Keep the release body in `docs/RELEASE-v<version>.md` and use that exact file when creating the GitHub release. Align package.json, package-lock.json, the extension manifest and changelog before building release assets. Publish browser archives with checksums after the relevant tests and archive verification pass.
