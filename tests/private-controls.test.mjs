import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { enhancePasswordFields } from '../src/password-controls.js';
import { trackPrivateEdits } from '../src/private-editor-state.js';

test('password visibility keeps labels, form values and validation intact, then resets on submit and close', () => {
  const { window } = new JSDOM(
    '<dialog><form><label class="field">Master password<input name="password" type="password" required minlength="12" autocomplete="current-password" value="a long private passphrase"></label><label class="field">Confirm master password<input name="confirm" type="password"></label></form></dialog>',
  );
  const modal = window.document.querySelector('dialog');
  enhancePasswordFields(modal);
  const input = modal.querySelector('[name=password]');
  const confirm = modal.querySelector('[name=confirm]');
  const button = modal.querySelector('[data-password-toggle]');
  assert.equal(input.labels[0].textContent.trim(), 'Master password');
  assert.equal(input.labels[0].htmlFor, input.id);
  assert.equal(input.labels[0].querySelector('button'), null, 'toggle is outside the input label');
  assert.equal(button.type, 'button');
  assert.equal(button.getAttribute('aria-controls'), input.id);
  assert.equal(input.required, true);
  assert.equal(input.minLength, 12);
  assert.equal(input.autocomplete, 'current-password');
  button.click();
  assert.equal(input.type, 'text');
  assert.equal(confirm.type, 'password');
  assert.equal(button.getAttribute('aria-label'), 'Hide master password');
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  assert.equal(
    new window.FormData(modal.querySelector('form')).get('password'),
    'a long private passphrase',
  );
  modal.querySelector('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  assert.equal(input.type, 'password');
  assert.equal(
    input.value,
    'a long private passphrase',
    'submitting hides without changing the submitted value',
  );
  button.click();
  modal.dispatchEvent(new window.Event('close'));
  assert.equal(input.type, 'password');
  assert.equal(input.value, '');
  assert.equal(input.defaultValue, '');
  assert.ok(!modal.innerHTML.includes('a long private passphrase'));
  assert.equal(button.textContent, 'Show');
  window.close();
});

test('private edit status follows changes and undo, prevents typing during saves, and recovers after failure', () => {
  const { window } = new JSDOM(
    '<dialog><form><label>Private note<textarea name="privateText">saved text</textarea></label><button data-remove-protection>Remove protection</button></form></dialog>',
  );
  const modal = window.document.querySelector('dialog');
  const field = modal.querySelector('textarea');
  const state = trackPrivateEdits(modal);
  const status = modal.querySelector('[data-private-save-state]');
  assert.equal(status.textContent, 'No unsaved changes');
  field.value = 'changed';
  field.dispatchEvent(new window.Event('input'));
  assert.equal(status.textContent, 'Unsaved changes');
  state.setSaving(true);
  assert.equal(field.disabled, true);
  assert.equal(modal.querySelector('button').disabled, true);
  assert.equal(status.textContent, 'Saving encrypted note...');
  state.setSaving(false);
  assert.equal(field.disabled, false);
  assert.equal(status.textContent, 'Unsaved changes', 'failed saves retain the dirty state');
  field.value = 'saved text';
  field.dispatchEvent(new window.Event('input'));
  assert.equal(status.textContent, 'No unsaved changes');
  field.value = 'new saved text';
  field.dispatchEvent(new window.Event('input'));
  state.markSaved();
  assert.equal(status.textContent, 'No unsaved changes');
  modal.dispatchEvent(new window.Event('close'));
  assert.doesNotThrow(() => state.setSaving(false));
  window.close();
});

test('a new private note is marked as not saved yet and tracks its visible title too', () => {
  const { window } = new JSDOM(
    '<dialog><form><label>Title<input name="privateTitle"></label><label>Note<textarea name="privateText"></textarea></label></form></dialog>',
  );
  const modal = window.document.querySelector('dialog');
  trackPrivateEdits(modal, { isNew: true, names: ['privateTitle', 'privateText'] });
  const status = modal.querySelector('[data-private-save-state]');
  assert.equal(status.textContent, 'Not saved yet');
  const title = modal.querySelector('input');
  title.value = 'My note';
  title.dispatchEvent(new window.Event('input'));
  assert.equal(status.textContent, 'Unsaved changes');
  window.close();
});
