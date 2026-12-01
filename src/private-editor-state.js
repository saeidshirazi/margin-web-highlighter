export function trackPrivateEdits(modal, { isNew = false, names = ['privateText'] } = {}) {
  const fields = names.map((name) => modal.querySelector(`[name="${name}"]`)).filter(Boolean);
  const original = new Map(fields.map((field) => [field, field.value]));
  const status = modal.ownerDocument.createElement('p');
  status.className = 'private-save-state';
  status.dataset.privateSaveState = '';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  modal.querySelector('[name=privateText]').closest('label').before(status);
  let saving = false,
    closed = false;
  const update = () => {
    if (closed) return;
    const dirty = fields.some((field) => field.value !== original.get(field));
    const message = saving
      ? 'Saving encrypted note...'
      : dirty
        ? 'Unsaved changes'
        : isNew
          ? 'Not saved yet'
          : 'No unsaved changes';
    status.dataset.dirty = String(dirty || isNew);
    if (status.textContent !== message) status.textContent = message;
  };
  fields.forEach((field) => field.addEventListener('input', update));
  modal.addEventListener(
    'close',
    () => {
      closed = true;
      original.clear();
      fields.forEach((field) => field.removeEventListener('input', update));
    },
    { once: true },
  );
  update();
  return {
    setSaving(value) {
      if (closed) return;
      saving = value;
      fields.forEach((field) => {
        field.disabled = value;
      });
      const remove = modal.querySelector('[data-remove-protection]');
      if (remove) remove.disabled = value;
      update();
    },
    markSaved() {
      if (closed) return;
      fields.forEach((field) => original.set(field, field.value));
      isNew = false;
      update();
    },
  };
}
