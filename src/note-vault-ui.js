import { resetPasswordFields } from './password-controls.js';
import { trackPrivateEdits } from './private-editor-state.js';
import { extensionContext } from './extension-context.js';
import { extension } from './platform.js';
import { api } from './api.js';
import { dialog, toast, icon } from './ui.js';
export { noteProtectionButton } from './note-privacy-view.js';
import {
  createNoteVault,
  unlockNoteVault,
  encryptNote,
  encryptNoteFields,
  decryptNote,
  privateNoteFields,
} from './note-lock.js';

const keys = new Map();
let timer,
  lastActivity = 0;
const notify = () => window.dispatchEvent(new CustomEvent('margin-vault-state'));
export function lockPrivateNotes() {
  keys.clear();
  clearTimeout(timer);
  window.dispatchEvent(new CustomEvent('margin-vault-locked'));
  notify();
}
extensionContext.subscribe(lockPrivateNotes);
const stopContextWatch = extensionContext.watch();
window.addEventListener('pagehide', stopContextWatch, { once: true });
const removeStorageListener = (listener) => {
  try {
    extension.storage.onChanged.removeListener(listener);
  } catch {
    /* revoked extension context */
  }
};
const touch = () => {
  if (keys.size && Date.now() - lastActivity >= 5 * 60000) {
    lockPrivateNotes();
    return;
  }
  lastActivity = Date.now();
  clearTimeout(timer);
  if (keys.size) timer = setTimeout(lockPrivateNotes, 5 * 60000);
};
for (const event of ['pointerdown', 'keydown'])
  document.addEventListener(event, touch, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) lockPrivateNotes();
});
window.addEventListener('pagehide', lockPrivateNotes);
let tabActive = true;
if (extension?.tabs?.getCurrent && extension.tabs.onActivated) {
  const ownTab = extension.tabs.getCurrent().catch(() => null);
  ownTab.then((tab) => {
    if (tab) tabActive = tab.active;
  });
  extension.tabs.onActivated.addListener(async ({ tabId, windowId }) => {
    const tab = await ownTab;
    if (!tab) {
      lockPrivateNotes();
      return;
    }
    if (tab.windowId !== windowId) return;
    tabActive = tab.id === tabId;
    if (!tabActive) lockPrivateNotes();
  });
}
const remember = (vault, key) => {
  lastActivity = Date.now();
  keys.set(vault.id, { epoch: vault.epoch, key });
  touch();
  notify();
};
const cached = (vault) => {
  if (keys.size && Date.now() - lastActivity >= 5 * 60000) {
    lockPrivateNotes();
    return null;
  }
  const session = keys.get(vault.id);
  return session?.epoch === vault.epoch ? session.key : null;
};
const passwordField = (label, name, current = false) =>
  `<label class="field">${label}<input type="password" name="${name}" required autocomplete="${current ? 'current-password' : 'new-password'}" ${current ? '' : 'minlength="12"'} maxlength="1024"></label>`;
function clearPrivateFields(modal) {
  resetPasswordFields(modal, { clear: true });
  modal.querySelectorAll('[data-private-quote], [data-private-cards]').forEach((node) => {
    node.textContent = '';
  });
  for (const field of modal.querySelectorAll('textarea, input[type=password]')) {
    field.value = '';
    field.defaultValue = '';
    if (field.tagName === 'TEXTAREA') field.textContent = '';
    else field.removeAttribute('value');
  }
}
function wipePasswordFormOnLock(modal) {
  const wipe = () => {
    resetPasswordFields(modal, { clear: true });
    if (modal.open) modal.close();
  };
  window.addEventListener('margin-vault-locked', wipe);
  modal.addEventListener(
    'close',
    () => {
      window.removeEventListener('margin-vault-locked', wipe);
      resetPasswordFields(modal, { clear: true });
    },
    { once: true },
  );
}
export function watchPlainNoteEditor(modal, kind, id, refresh) {
  const check = (changes) => {
    if (!changes.revision || !modal.open) return;
    api('note-protection-status', { kind, id })
      .then((status) => {
        if (modal.open && (!status.exists || status.locked)) {
          clearPrivateFields(modal);
          modal.close();
          Promise.resolve()
            .then(refresh)
            .catch(() => {});
          toast(
            'This note was locked or deleted in another tab. Its ordinary editor has been closed.',
          );
        }
      })
      .catch(() => {});
  };
  extension.storage.onChanged.addListener(check);
  modal.addEventListener('close', () => removeStorageListener(check), {
    once: true,
  });
}
function askPassword(vault) {
  return new Promise((resolve, reject) => {
    let complete = false;
    const modal = dialog({
      title: vault ? 'Unlock private notes' : 'Set up private notes',
      submit: vault ? 'Unlock' : 'Create master password',
      body: `<p>${vault ? 'Enter your master password to open this private note. Each opening requires your password.' : 'Use one strong master password for the notes you choose to protect. Margin does not store the password and cannot reset it to recover encrypted text. Notes and saved highlight quotes are encrypted. Source titles, tags and original source files stay visible.'}</p>${passwordField('Master password', 'password', !!vault)}${vault ? '' : passwordField('Confirm master password', 'confirm')}<p class="muted small">Private notes lock when this tab is hidden or after five minutes without activity.</p>`,
      onSubmit: async (form) => {
        const password = form.get('password');
        if (!vault && password !== form.get('confirm')) throw new Error('Passwords do not match.');
        modal.querySelectorAll('input').forEach((input) => {
          input.value = '';
        });
        const header = vault || (await createNoteVault(password));
        const key = await unlockNoteVault(header, password);
        if (!modal.open) return false;
        if (document.hidden) throw new Error('Return to this tab before unlocking private notes.');
        if (!vault) await api('save-note-vault', header);
        await upgradeLegacyHighlights(
          header,
          key,
          () => modal.open && !document.hidden && tabActive,
        );
        if (!modal.open || document.hidden || !tabActive) return false;
        remember(header, key);
        complete = true;
        resolve({ vault: header, key });
      },
    });
    wipePasswordFormOnLock(modal);
    modal.addEventListener(
      'close',
      () => {
        modal.querySelectorAll('input').forEach((input) => {
          input.value = '';
        });
        if (!complete) reject(new DOMException('Unlock cancelled', 'AbortError'));
      },
      { once: true },
    );
  });
}
async function accessVault(id, fresh = false) {
  if (fresh) lockPrivateNotes();
  const headers = await api('note-vaults');
  const vault = id ? headers.find((header) => header.id === id) : headers[0];
  if (id && !vault)
    throw new Error('The key for this protected note is missing. Restore its full backup.');
  const key = vault && cached(vault);
  return key ? { vault, key } : askPassword(vault);
}
const privateError = (error) => {
  if (error.name !== 'AbortError') toast(error.message);
};
async function sealedCaches(data, vault, key) {
  return Promise.all(
    data.caches.map(async (cache) => ({
      area: cache.area,
      key: cache.key,
      hash: cache.hash,
      noteLock: await encryptNoteFields(
        {
          ...cache.fields,
          ...(cache.previousLock ? JSON.parse(await decryptNote(cache.previousLock, key)) : {}),
        },
        vault,
        key,
      ),
    })),
  );
}
function highlightFields(data, decrypted = {}) {
  const cards = new Map((decrypted.cards || []).map((c) => [c.id, c]));
  for (const c of data.cards)
    if (!c.noteLock)
      cards.set(c.privateCardId || c.id, {
        id: c.privateCardId || c.id,
        question: c.question,
        answer: c.answer,
      });
  return { ...privateNoteFields(data.record), ...decrypted, cards: [...cards.values()] };
}
async function upgradeLegacyHighlights(vault, key, active = () => !document.hidden) {
  const snapshot = await api('snapshot');
  for (const h of snapshot.highlights.filter(
    (item) => item.noteLock && item.noteLock.vault.id === vault.id,
  )) {
    if (!active()) throw new DOMException('Unlock cancelled', 'AbortError');
    const data = await api('note-protection-data', { kind: 'highlights', id: h.id });
    if (
      data.record.noteLock?.version !== 1 &&
      !data.caches.length &&
      !data.cards.some((c) => !c.noteLock)
    )
      continue;
    const fields = highlightFields(data, JSON.parse(await decryptNote(data.record.noteLock, key)));
    const noteLock = await encryptNoteFields(fields, vault, key);
    const cacheLocks = await sealedCaches(data, vault, key);
    if (!active()) throw new DOMException('Unlock cancelled', 'AbortError');
    await api('save-protected-note', {
      kind: 'highlights',
      id: h.id,
      expectedUpdatedAt: data.record.updatedAt,
      cardVersion: data.cardVersion,
      noteLock,
      cacheLocks,
    });
  }
  const caches = await api('legacy-private-quote-caches', { vaultId: vault.id });
  if (caches.length) {
    const replacements = await sealedCaches({ caches }, vault, key);
    if (!active()) throw new DOMException('Unlock cancelled', 'AbortError');
    await api('seal-legacy-private-quote-caches', { vaultId: vault.id, replacements });
  }
}
export async function openNewPrivateNote(refresh, collection = '') {
  const { vault, key } = await accessVault();
  const url = 'local://note/' + crypto.randomUUID();
  const modal = dialog({
    title: 'New private note',
    submit: 'Save & lock',
    body: '<label class="field">Title (visible without password)<input name="privateTitle" maxlength="2000" required></label><label class="field">Private note text<textarea name="privateText" rows="12" dir="auto"></textarea></label><p class="muted small">The text is encrypted before its first save. The title and collection stay visible. Save before leaving this tab. Unsaved text is cleared when the editor locks.</p>',
    onSubmit: async (form) => {
      if (!cached(vault)) throw new Error('Private notes locked. Unlock them again.');
      edits.setSaving(true);
      try {
        const text = String(form.get('privateText'));
        const noteLock = await encryptNote(
          JSON.stringify({ note: text, text, article: '', summary: '', transcript: [] }),
          vault,
          key,
        );
        if (!cached(vault)) throw new Error('Private notes locked. Unlock them again.');
        await api('create-protected-note', {
          url,
          title: form.get('privateTitle'),
          collection,
          noteLock,
        });
        edits.markSaved();
        await Promise.resolve()
          .then(refresh)
          .catch(() => toast('Private note saved. Reopen the library to refresh.'));
      } finally {
        edits.setSaving(false);
      }
    },
  });
  const edits = trackPrivateEdits(modal, { isNew: true, names: ['privateTitle', 'privateText'] });
  const wipe = () => {
    clearPrivateFields(modal);
    if (modal.open) modal.close();
  };
  window.addEventListener('margin-vault-locked', wipe);
  modal.addEventListener(
    'close',
    () => {
      clearPrivateFields(modal);
      keys.clear();
      clearTimeout(timer);
      notify();
      window.removeEventListener('margin-vault-locked', wipe);
    },
    { once: true },
  );
  return modal;
}
export async function protectNote(kind, id, refresh) {
  let data = await api('note-protection-data', { kind, id });
  if (data.record.noteLock) return openPrivateNote(kind, id, refresh);
  const { vault, key } = await accessVault();
  // Fetch after password entry so an intervening edit cannot be silently overwritten.
  data = await api('note-protection-data', { kind, id });
  if (data.record.noteLock) return openPrivateNote(kind, id, refresh);
  const noteLock = await encryptNoteFields(
    kind === 'highlights' ? highlightFields(data) : privateNoteFields(data.record),
    vault,
    key,
  );
  const cacheLocks = await sealedCaches(data, vault, key);
  if (!cached(vault)) throw new Error('Private notes locked. Unlock them and try again.');
  await api('save-protected-note', {
    kind,
    id,
    expectedUpdatedAt: data.record.updatedAt,
    cardVersion: data.cardVersion,
    noteLock,
    cacheLocks,
  });
  await refresh();
  toast('Note locked. Choose Unlock note to read or edit it.');
}
export async function openPrivateNote(kind, id, refresh) {
  let data = await api('note-protection-data', { kind, id });
  if (!data.record.noteLock) return;
  const { vault, key } = await accessVault(data.record.noteLock.vault.id, true);
  data = await api('note-protection-data', { kind, id });
  if (!data.record.noteLock) throw new Error('This note changed. Reopen it.');
  let fields = JSON.parse(await decryptNote(data.record.noteLock, key));
  if (!cached(vault)) {
    fields = {};
    throw new Error('Private notes locked. Unlock them again.');
  }
  const expectedUpdatedAt = data.record.updatedAt;
  const openedLockId = data.record.noteLock.id;
  let saving = false;
  const modal = dialog({
    title: 'Private note',
    submit: 'Save & lock',
    body: `<div class="private-editor-state">${icon('unlock', 18)}<strong>Unlocked for editing</strong><span class="muted small">Still encrypted when saved</span></div><p class="muted small">This text is unlocked only in this editor. Saves, backups and sync keep it encrypted. Save edits before leaving this tab: unsaved changes are cleared when it locks.</p>${kind === 'highlights' ? '<section class="private-quote"><strong>Private quote</strong><blockquote data-private-quote dir="auto"></blockquote><div data-private-cards></div></section>' : ''}<label class="field">Private note text<textarea name="privateText" rows="12" dir="auto"></textarea></label><div class="row wrap"><button type="button" data-private-lock>Lock now</button><button type="button" data-remove-protection>Remove password protection</button></div>`,
    onSubmit: async (form) => {
      if (!cached(vault)) throw new Error('Private notes locked. Unlock them again.');
      saving = true;
      edits.setSaving(true);
      try {
        fields.note = String(form.get('privateText'));
        if (data.record.type === 'note')
          Object.assign(fields, { text: fields.note, article: '', summary: '', transcript: [] });
        const latest = await api('note-protection-data', { kind, id });
        if (latest.record.updatedAt !== expectedUpdatedAt)
          throw new Error('This note changed in another tab. Close and reopen it before saving.');
        if (kind === 'highlights') fields = highlightFields(latest, fields);
        const noteLock = await encryptNoteFields(fields, vault, key);
        const cacheLocks = await sealedCaches(latest, vault, key);
        if (!cached(vault)) throw new Error('Private notes locked. Unlock them again.');
        await api('save-protected-note', {
          kind,
          id,
          expectedUpdatedAt,
          cardVersion: latest.cardVersion,
          noteLock,
          cacheLocks,
        });
        edits.markSaved();
        await Promise.resolve()
          .then(refresh)
          .catch(() => toast('Encrypted note saved. Reopen the library to refresh.'));
      } finally {
        saving = false;
        edits.setSaving(false);
      }
    },
  });
  modal.querySelector('textarea').value =
    fields.note || (kind === 'pages' ? fields.text : '') || '';
  const edits = trackPrivateEdits(modal);
  if (kind === 'highlights') {
    modal.querySelector('[data-private-quote]').textContent = fields.text || '';
    for (const card of fields.cards || []) {
      const item = document.createElement('section');
      const question = document.createElement('strong'),
        answer = document.createElement('p');
      question.textContent = card.question;
      answer.textContent = card.answer;
      item.append(question, answer);
      modal.querySelector('[data-private-cards]').append(item);
    }
  }
  const checkRevision = (changes) => {
    if (!changes.revision || saving || !modal.open) return;
    api('note-protection-status', { kind, id })
      .then((status) => {
        if (modal.open && status.lockId !== openedLockId) wipe();
      })
      .catch(() => {});
  };
  extension.storage.onChanged.addListener(checkRevision);
  const wipe = () => {
    clearPrivateFields(modal);
    fields = {};
    if (modal.open) modal.close();
  };
  window.addEventListener('margin-vault-locked', wipe);
  modal.addEventListener(
    'close',
    () => {
      clearPrivateFields(modal);
      fields = {};
      keys.clear();
      clearTimeout(timer);
      notify();
      window.removeEventListener('margin-vault-locked', wipe);
      removeStorageListener(checkRevision);
    },
    { once: true },
  );
  modal.querySelector('[data-private-lock]').onclick = lockPrivateNotes;
  modal.querySelector('[data-remove-protection]').onclick = () =>
    dialog({
      title: 'Remove password protection?',
      submit: 'Remove protection',
      body: '<p>This writes the note text back to ordinary storage, where search, exports and other tools can read it.</p>',
      onSubmit: async () => {
        if (!cached(vault))
          throw new Error('Unlock private notes again before removing protection.');
        const snapshot = { ...fields, note: modal.querySelector('textarea').value };
        if (data.record.type === 'note')
          Object.assign(snapshot, {
            text: snapshot.note,
            article: '',
            summary: '',
            transcript: [],
          });
        await api('remove-note-protection', { kind, id, expectedUpdatedAt, fields: snapshot });
        wipe();
        await refresh();
      },
    });
  return modal;
}
export function bindNoteProtection(root, refresh) {
  root
    .querySelectorAll('[data-protect-note], [data-note-privacy], [data-open-private]')
    .forEach((button) => {
      button.onclick = async (event) => {
        event.stopPropagation();
        button.disabled = true;
        try {
          const id =
            button.dataset.protectNote || button.dataset.notePrivacy || button.dataset.openPrivate;
          await protectNote(button.dataset.noteKind, id, refresh);
        } catch (error) {
          privateError(error);
        } finally {
          button.disabled = false;
        }
      };
    });
}
export function addNoteVaultSettings(root) {
  const section = document.createElement('section');
  section.className = 'settings-section';
  section.innerHTML =
    '<h2>Private notes</h2><p>Protect selected note text with one master password. Saved quotes, annotations and their linked flashcard text are encrypted together. Titles, tags, original source files, attachments and older copies in other backups or devices stay outside this protection. No password reset can recover locked text.</p><div class="row wrap"><button type="button" data-vault-unlock>Set up / verify master password</button><button type="button" data-vault-lock>Lock private notes now</button><button type="button" data-vault-change>Change master password</button></div><p role="status" data-vault-status></p>';
  root.append(section);
  const update = () => {
    section.querySelector('[data-vault-status]').textContent = keys.size
      ? 'Master password verified. Opening a private note still requires your password.'
      : 'Private notes locked.';
  };
  const observer = new MutationObserver(() => {
    if (!section.isConnected) {
      window.removeEventListener('margin-vault-state', update);
      observer.disconnect();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('margin-vault-state', update);
  update();
  section.querySelector('[data-vault-lock]').onclick = lockPrivateNotes;
  section.querySelector('[data-vault-unlock]').onclick = () => accessVault().catch(privateError);
  section.querySelector('[data-vault-change]').onclick = async () => {
    try {
      const headers = await api('note-vaults');
      if (!headers.length) {
        await accessVault();
        return;
      }
      const vault = headers[0];
      const passwordModal = dialog({
        title: 'Change master password',
        submit: 'Change password',
        body:
          passwordField('Current master password', 'current', true) +
          passwordField('New master password', 'next') +
          passwordField('Confirm new password', 'confirm') +
          '<p class="muted small">Existing backups still need the password they were created with. Keep an encrypted full backup before changing passwords.</p>',
        onSubmit: async (form, modal) => {
          if (form.get('next') !== form.get('confirm')) throw new Error('Passwords do not match.');
          const oldKey = await unlockNoteVault(vault, form.get('current'));
          await upgradeLegacyHighlights(
            vault,
            oldKey,
            () => modal.open && !document.hidden && tabActive,
          );
          const updated = await createNoteVault(form.get('next'));
          const newKey = await unlockNoteVault(updated, form.get('next'));
          modal.querySelectorAll('input').forEach((input) => {
            input.value = '';
          });
          const data = await api('note-vault-rotation-data', { id: vault.id });
          if (data.vault.epoch !== vault.epoch)
            throw new Error('The vault changed. Reopen password settings.');
          const records = await Promise.all(
            data.records.map(async (record) => ({
              ...record,
              noteLock: await encryptNote(
                await decryptNote(record.noteLock, oldKey),
                updated,
                newKey,
                record.noteLock.version,
              ),
            })),
          );
          const cacheLocks = await Promise.all(
            data.caches.map(async (cache) => ({
              ...cache,
              noteLock: await encryptNote(
                await decryptNote(cache.noteLock, oldKey),
                updated,
                newKey,
                cache.noteLock.version,
              ),
            })),
          );
          if (!modal.open || document.hidden || !tabActive)
            throw new Error('Return to password settings and try again.');
          await api('replace-note-vault', {
            previousId: vault.id,
            vault: updated,
            expectedEpoch: vault.epoch,
            records,
            cacheLocks,
          });
          lockPrivateNotes();
          toast('Master password changed. Unlock private notes with the new password.');
        },
      });
      wipePasswordFormOnLock(passwordModal);
    } catch (error) {
      privateError(error);
    }
  };
}
