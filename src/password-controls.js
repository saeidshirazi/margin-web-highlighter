// Password visibility is transient UI state. Revealed fields keep a stable marker
// so close/lock cleanup never depends on their current input type.
let sequence = 0;
export function resetPasswordFields(root, { clear = false } = {}) {
  for (const input of root.querySelectorAll('input[data-password-field], input[type=password]')) {
    input.type = 'password';
    if (clear) {
      input.value = '';
      input.defaultValue = '';
      input.removeAttribute('value');
    }
  }
  for (const button of root.querySelectorAll('[data-password-toggle]')) {
    button.textContent = 'Show';
    button.setAttribute('aria-label', `Show ${button.dataset.passwordLabel}`);
    button.setAttribute('aria-pressed', 'false');
  }
}
export function enhancePasswordFields(root) {
  const doc = root.ownerDocument;
  for (const input of root.querySelectorAll('input[type=password]:not([data-password-field])')) {
    input.dataset.passwordField = 'true';
    input.id ||= `margin-password-${++sequence}`;
    const label = input.labels?.[0];
    const name = label?.textContent.trim().toLowerCase() || 'password';
    const row = doc.createElement('div');
    row.className = 'password-control';
    if (label?.contains(input)) {
      const field = doc.createElement('div');
      field.className = label.className || 'field';
      label.before(field);
      field.append(label);
      label.classList.remove('field');
      label.htmlFor = input.id;
      field.append(row);
    } else input.before(row);
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'password-toggle';
    button.dataset.passwordToggle = '';
    button.dataset.passwordLabel = name;
    button.setAttribute('aria-controls', input.id);
    row.append(input, button);
    button.onclick = () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.textContent = show ? 'Hide' : 'Show';
      button.setAttribute('aria-label', `${show ? 'Hide' : 'Show'} ${name}`);
      button.setAttribute('aria-pressed', String(show));
    };
  }
  resetPasswordFields(root);
  root.querySelector('form')?.addEventListener('submit', () => resetPasswordFields(root));
  root.addEventListener('close', () => resetPasswordFields(root, { clear: true }), { once: true });
}
