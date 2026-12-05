document.querySelectorAll('form[data-confirm]').forEach((form) => {
  form.addEventListener('submit', (event) => {
    if (!window.confirm(form.dataset.confirm)) event.preventDefault();
  });
});
const menuButton = document.querySelector('[data-nav-toggle]');
function setNavigation(open) {
  document.body.classList.toggle('nav-open', open);
  menuButton?.setAttribute('aria-expanded', String(open));
}
menuButton?.addEventListener('click', () =>
  setNavigation(!document.body.classList.contains('nav-open'))
);
document
  .querySelectorAll('[data-nav-close]')
  .forEach((element) => element.addEventListener('click', () => setNavigation(false)));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') setNavigation(false);
});
document
  .querySelectorAll('[data-dismiss]')
  .forEach((button) => button.addEventListener('click', () => button.closest('.alert')?.remove()));
document.querySelectorAll('[data-go-back]').forEach((button) =>
  button.addEventListener('click', () => {
    if (history.length > 1) history.back();
    else location.href = '/';
  })
);
document.querySelectorAll('[data-password-toggle]').forEach((button) =>
  button.addEventListener('click', () => {
    const input = document.getElementById(button.dataset.passwordToggle);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  })
);
const movementType = document.getElementById('type');
const quantityInput = document.querySelector('[data-movement-quantity]');
if (movementType && quantityInput) {
  function updateMovement() {
    const adjustment = movementType.value === 'adjustment';
    quantityInput.min = adjustment ? '-1000000' : '1';
    document.getElementById('quantity-help').textContent = adjustment
      ? 'Enter a nonzero change: positive to add, negative to remove.'
      : 'Use a positive whole number for stock in or out.';
  }
  movementType.addEventListener('change', updateMovement);
  updateMovement();
}
const initialStockUnit = document.querySelector('[data-initial-stock-unit]');
const productUnit = document.getElementById('unit');
if (initialStockUnit && productUnit) {
  function updateStockUnit() {
    initialStockUnit.textContent = `Quantity in ${productUnit.value}.`;
  }
  productUnit.addEventListener('change', updateStockUnit);
  updateStockUnit();
}
