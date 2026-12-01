export function showExtensionUpdateNotice(draft = '', doc = document) {
  if (doc.querySelector('[data-margin-update-notice]')) return;
  const host = doc.createElement('div');
  host.dataset.marginUi = 'true';
  host.dataset.marginUpdateNotice = 'true';
  host.style.cssText =
    'position:fixed;z-index:2147483647;right:16px;bottom:16px;width:420px;max-width:calc(100vw - 32px);display:block;';
  const shadow = host.attachShadow({ mode: 'closed' });
  shadow.innerHTML = `<style>:host{all:initial}section{font:14px/1.5 system-ui;color:#20352b;background:#fff;border:1px solid #b9cbbc;border-radius:12px;padding:16px;box-shadow:0 6px 28px #0003}p{margin:8px 0}textarea{box-sizing:border-box;width:100%;min-height:90px;margin:8px 0;padding:8px;font:13px/1.5 system-ui;border:1px solid #b9cbbc;border-radius:6px}button{font:inherit;cursor:pointer;padding:7px 10px;border:1px solid #b9cbbc;border-radius:6px;background:#f5f8f5;color:#20352b}.primary{background:#285b45;color:#fff}[hidden]{display:none}div{display:flex;gap:8px;flex-wrap:wrap}button:focus-visible,textarea:focus-visible{outline:3px solid #4b9172;outline-offset:2px}</style><section role="status"><strong>Margin was updated</strong><p>Refresh this page to reconnect the extension. Your saved notes have not been removed.</p><div data-draft-area hidden><p>Copy any unsaved annotation text before refreshing:</p><textarea readonly aria-label="Unsaved annotation text"></textarea></div><div><button type="button" class="primary" data-refresh>Refresh page to reconnect Margin</button><button type="button" data-dismiss>Dismiss</button></div></section>`;
  if (draft) {
    shadow.querySelector('textarea').value = draft;
    shadow.querySelector('[data-draft-area]').hidden = false;
  }
  const clear = () => {
    const field = shadow.querySelector('textarea');
    field.value = '';
    field.defaultValue = '';
    field.textContent = '';
  };
  shadow.querySelector('[data-refresh]').onclick = () => {
    clear();
    doc.defaultView.location.reload();
  };
  shadow.querySelector('[data-dismiss]').onclick = () => {
    clear();
    host.remove();
  };
  doc.documentElement.append(host);
}
