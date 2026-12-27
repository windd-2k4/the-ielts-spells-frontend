// Add clipboard image paste to the existing production test-cover dialog.
// This small overlay keeps the currently deployed management bundle intact.
(() => {
  const dialogSelector = '[role="dialog"][aria-labelledby="cover-editor-title"]';
  const fieldSelector = 'section[aria-labelledby="cover-image-title"]';

  function coverField() {
    return document.querySelector(`${dialogSelector} ${fieldSelector}`);
  }

  function addHint() {
    const field = coverField();
    if (!field || field.querySelector('[data-cover-paste-hint]')) return;
    const hint = document.createElement('p');
    hint.dataset.coverPasteHint = '';
    hint.textContent = 'Có thể dán ảnh từ clipboard bằng Ctrl+V, sau đó bấm “Lưu ảnh minh họa”.';
    hint.style.cssText = 'margin-top:12px;color:#6F676C;font-size:12px;line-height:20px';
    field.appendChild(hint);
  }

  new MutationObserver(addHint).observe(document.body, { childList: true, subtree: true });
  addHint();

  document.addEventListener('paste', (event) => {
    const field = coverField();
    if (!field) return;
    const target = event.target;
    if (target instanceof Element && target.closest('input:not([type="file"]), textarea, [contenteditable="true"]')) return;
    const file = Array.from(event.clipboardData?.items || [])
      .find((item) => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile();
    if (!file) return;
    const input = field.querySelector('input[type="file"]');
    if (!input) return;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
})();
