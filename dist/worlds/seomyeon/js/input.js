// Detect input capabilities, including tablets wider than the mobile breakpoint.
export const input = { touch: window.matchMedia('(any-pointer: coarse)').matches };
function setTouch(value) {
  if (input.touch === value) return;
  input.touch = value;
  document.documentElement.classList.toggle('is-touch', value);
  window.dispatchEvent(new Event('world-input-change'));
}
document.documentElement.classList.toggle('is-touch', input.touch);
window.addEventListener('pointerdown', event => {
  if (event.pointerType === 'touch' || event.pointerType === 'pen') setTouch(true);
  else if (!window.matchMedia('(any-pointer: coarse)').matches) setTouch(false);
}, { passive: true });
window.addEventListener('keydown', event => {
  if (!event.target?.matches?.('input, textarea, [contenteditable="true"]') && /^(Key[A-Z]|Arrow|Space)/.test(event.code)) setTouch(false);
});
