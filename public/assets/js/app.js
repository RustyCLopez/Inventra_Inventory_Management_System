(() => {
  'use strict';

  const menuButton = document.querySelector('[data-nav-toggle]');
  const navigation = document.getElementById('main-navigation');
  const submittingForms = new Set();
  const originalValues = new WeakMap();
  let confirming = false;

  function setNavigation(open) {
    document.body.classList.toggle('nav-open', open);
    menuButton?.setAttribute('aria-expanded', String(open));
    if (open) navigation?.querySelector('a')?.focus();
    else if (document.activeElement && navigation?.contains(document.activeElement))
      menuButton?.focus();
  }

  function formValue(form) {
    return JSON.stringify([...new FormData(form)].filter(([name]) => name !== '_csrf'));
  }

  function rememberForms() {
    document.querySelectorAll('form').forEach((form) => {
      if (!originalValues.has(form)) originalValues.set(form, formValue(form));
    });
  }

  function hasDraft() {
    return [...document.querySelectorAll('form')].some(
      (form) => originalValues.has(form) && originalValues.get(form) !== formValue(form)
    );
  }

  function interactionInProgress() {
    return (
      confirming ||
      submittingForms.size > 0 ||
      hasDraft() ||
      Boolean(
        document.activeElement?.closest(
          'input, select, textarea, [data-live-region] a, [data-live-region] button'
        )
      )
    );
  }

  // Delegation also covers controls inserted by a live update.
  document.addEventListener('click', (event) => {
    const button = event.target.closest('button, [data-nav-close]');
    if (!button) return;
    if (button.matches('[data-nav-toggle]'))
      setNavigation(!document.body.classList.contains('nav-open'));
    if (button.matches('[data-nav-close]')) setNavigation(false);
    if (button.matches('[data-dismiss]')) button.closest('.alert')?.remove();
    if (button.matches('[data-go-back]')) {
      if (history.length > 1) history.back();
      else location.href = '/';
    }
    if (button.matches('[data-password-toggle]')) {
      const input = document.getElementById(button.dataset.passwordToggle);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      button.setAttribute('aria-pressed', String(show));
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setNavigation(false);
    if (event.key !== 'Tab' || !navigation || !document.body.classList.contains('nav-open')) return;
    const controls = [...navigation.querySelectorAll('a, button:not(:disabled)')];
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  });

  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || form.method.toLowerCase() !== 'post') return;
    if (submittingForms.has(form)) {
      event.preventDefault();
      return;
    }
    if (form.dataset.confirm) {
      confirming = true;
      const accepted = window.confirm(form.dataset.confirm);
      confirming = false;
      if (!accepted) {
        event.preventDefault();
        return;
      }
    }
    submittingForms.add(form);
    form.setAttribute('aria-busy', 'true');
    form
      .querySelectorAll('button:not([type]), button[type="submit"], input[type="submit"]')
      .forEach((button) => {
        if (button.disabled) return;
        button.dataset.submitting = 'true';
        button.disabled = true;
      });
  });

  // Browsers can restore a submitted page from their back/forward cache.
  window.addEventListener('pageshow', () => {
    submittingForms.clear();
    document
      .querySelectorAll('form[aria-busy]')
      .forEach((form) => form.removeAttribute('aria-busy'));
    document.querySelectorAll('[data-submitting]').forEach((button) => {
      button.disabled = false;
      delete button.dataset.submitting;
    });
  });
  rememberForms();

  const movementType = document.getElementById('type');
  const quantityInput = document.querySelector('[data-movement-quantity]');
  const productInput = document.getElementById('product');
  const stockPreview = document.querySelector('[data-stock-preview]');
  function updateMovement() {
    if (!movementType || !quantityInput) return;
    const adjustment = movementType.value === 'adjustment';
    quantityInput.min = adjustment ? '-1000000' : '1';
    const help = document.getElementById('quantity-help');
    if (help)
      help.textContent = adjustment
        ? 'Enter a nonzero change: positive to add, negative to remove.'
        : 'Use a positive whole number for stock in or out.';
    const option = productInput?.selectedOptions[0];
    const balance = Number(option?.dataset.quantity);
    const quantity = Number(quantityInput.value);
    quantityInput.setCustomValidity(
      adjustment && quantityInput.value && quantity === 0
        ? 'Enter a positive or negative adjustment; zero does not change stock.'
        : ''
    );
    if (!stockPreview) return;
    if (!option?.value || !quantityInput.value || !Number.isInteger(quantity)) {
      stockPreview.textContent =
        'Choose a product and enter a quantity to preview its new balance.';
      stockPreview.dataset.state = 'idle';
      return;
    }
    const after = balance + (movementType.value === 'out' ? -quantity : quantity);
    const valid = after >= 0 && after <= 1000000 && (adjustment ? quantity !== 0 : quantity > 0);
    stockPreview.dataset.state = valid ? 'valid' : 'invalid';
    stockPreview.textContent = valid
      ? `${new Intl.NumberFormat('en-PH').format(balance)} → ${new Intl.NumberFormat('en-PH').format(after)} ${option.dataset.unit} after this movement. Final stock is checked when you save.`
      : 'This quantity would create an invalid stock balance. Check the available stock and movement type.';
  }
  movementType?.addEventListener('change', updateMovement);
  productInput?.addEventListener('change', updateMovement);
  quantityInput?.addEventListener('input', updateMovement);
  updateMovement();

  const initialStockUnit = document.querySelector('[data-initial-stock-unit]');
  const productUnit = document.getElementById('unit');
  function updateStockUnit() {
    if (initialStockUnit && productUnit)
      initialStockUnit.textContent = `Quantity in ${productUnit.value}.`;
  }
  productUnit?.addEventListener('change', updateStockUnit);
  updateStockUnit();

  const fragranceProfile = document.querySelector('[data-fragrance-profile]');
  const fragranceFields = [...document.querySelectorAll('[data-fragrance-field]')];
  function updateFragranceRequirements() {
    if (!fragranceProfile) return;
    const required =
      fragranceProfile.dataset.fragranceProfile !== 'legacy' ||
      fragranceFields.some((field) => field.value.trim() !== '');
    fragranceFields.forEach((field) => {
      field.required = required;
    });
    document.querySelectorAll('[data-fragrance-required]').forEach((mark) => {
      mark.textContent = required ? '*' : '';
    });
  }
  fragranceFields.forEach((field) => {
    field.addEventListener('input', updateFragranceRequirements);
    field.addEventListener('change', updateFragranceRequirements);
  });
  updateFragranceRequirements();

  const live = document.querySelector('[data-live-status]');
  if (!live) return;
  const label = live.querySelector('[data-live-label]');
  const action = live.querySelector('[data-live-action]');
  let revision = document.querySelector('meta[name="inventra-revision"]')?.content;
  let pendingRevision = null;
  let pendingNavigation = null;
  let busy = false;
  let timer;
  let stopped = false;
  let interval = 8000;

  function status(state, message, link) {
    live.dataset.state = state;
    label.textContent = message;
    live.title =
      state === 'live'
        ? 'Inventory changes are checked every 8 seconds while this tab is visible.'
        : message;
    action.hidden = !link;
    if (link) {
      action.href = link.href;
      action.textContent = link.label;
    }
  }

  async function refreshRegions(nextRevision) {
    if (interactionInProgress()) {
      pendingRevision = nextRevision;
      status('paused', 'Updates waiting · finish editing');
      return;
    }
    const regions = [...document.querySelectorAll('[data-live-region]')];
    if (!regions.length) {
      pendingRevision = nextRevision;
      status('paused', 'New data available', { href: location.href, label: 'Refresh' });
      return;
    }
    const response = await fetch(location.href, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'X-Inventra-Live': '1' },
      signal: AbortSignal.timeout(12000),
    });
    if (response.status === 403 || response.status === 404) {
      status('paused', 'This record or access has changed', {
        href: '/dashboard',
        label: 'Overview',
      });
      return;
    }
    if (!response.ok) throw new Error('Live page unavailable');
    let redirectedURL = null;
    if (response.redirected) {
      const currentURL = new URL(location.href);
      redirectedURL = new URL(response.url);
      if (redirectedURL.origin === currentURL.origin && redirectedURL.pathname === '/login') {
        stopped = true;
        status('expired', 'Session expired · your draft stays here', {
          href: '/login',
          label: 'Sign in',
        });
        return;
      }
      const withoutPage = (url) => {
        const query = new URLSearchParams(url.search);
        query.delete('page');
        query.sort();
        return query.toString();
      };
      if (
        redirectedURL.origin !== currentURL.origin ||
        redirectedURL.pathname !== currentURL.pathname ||
        withoutPage(redirectedURL) !== withoutPage(currentURL)
      )
        throw new Error('Live page unavailable');
    }
    const fresh = new DOMParser().parseFromString(await response.text(), 'text/html');
    const replacements = regions.map((region) =>
      fresh.querySelector(`[data-live-region="${region.dataset.liveRegion}"]`)
    );
    if (replacements.some((region) => !region)) throw new Error('Live page changed');
    // A person may start typing while the HTTP request is in flight.
    if (interactionInProgress()) {
      pendingRevision = nextRevision;
      status('paused', 'Updates waiting · finish editing');
      return;
    }
    const scroll = { x: window.scrollX, y: window.scrollY };
    const tableScrolls = regions.map((region) =>
      [...region.querySelectorAll('.table-responsive')].map((table) => table.scrollLeft)
    );
    regions.forEach((region, index) => {
      region.replaceWith(replacements[index]);
      replacements[index].querySelectorAll('.table-responsive').forEach((table, tableIndex) => {
        table.scrollLeft = tableScrolls[index][tableIndex] || 0;
      });
    });
    window.scrollTo(scroll.x, scroll.y);
    if (redirectedURL) history.replaceState(null, '', redirectedURL.href);
    rememberForms();
    // Use the rendered page's revision: a mutation can occur between the two requests.
    revision = fresh.querySelector('meta[name="inventra-revision"]')?.content || nextRevision;
    pendingRevision = null;
    status('live', 'Live · updated just now');
  }

  async function poll() {
    if (busy || stopped) return;
    clearTimeout(timer);
    if (document.hidden || !navigator.onLine) {
      status('paused', navigator.onLine ? 'Paused · tab hidden' : 'Offline · waiting to reconnect');
      return;
    }
    busy = true;
    try {
      const response = await fetch('/api/sync', {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(12000),
      });
      if (response.status === 401) {
        stopped = true;
        status('expired', 'Session expired · your draft stays here', {
          href: '/login',
          label: 'Sign in',
        });
        return;
      }
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json'))
        throw new Error('Live sync unavailable');
      const data = await response.json();
      if (typeof data.revision !== 'string' || !data.user)
        throw new Error('Invalid live sync response');
      interval = Math.max(8000, Number(data.pollIntervalMs) || 8000);
      if (
        data.user.id !== live.dataset.userId ||
        data.user.role !== live.dataset.userRole ||
        data.user.name !== live.dataset.userName
      )
        pendingNavigation = '/dashboard';
      if (pendingNavigation) {
        if (interactionInProgress())
          status('paused', 'Permissions changed · finish editing', {
            href: '/dashboard',
            label: 'Overview',
          });
        else location.assign(pendingNavigation);
      } else if (data.revision !== revision || pendingRevision) {
        await refreshRegions(data.revision);
      } else status('live', 'Live · up to date');
    } catch {
      status('paused', 'Connection interrupted · retrying', {
        href: location.href,
        label: 'Refresh',
      });
    } finally {
      busy = false;
      if (!stopped && !document.hidden && navigator.onLine) timer = setTimeout(poll, interval);
    }
  }

  document.addEventListener('visibilitychange', poll);
  window.addEventListener('online', poll);
  window.addEventListener('offline', () => {
    clearTimeout(timer);
    status('paused', 'Offline · waiting to reconnect');
  });
  // Preserve changed POST forms when following a navigation link or closing the tab.
  window.addEventListener('beforeunload', (event) => {
    if (
      !submittingForms.size &&
      [...document.querySelectorAll('form')].some(
        (form) =>
          form.method.toLowerCase() === 'post' && originalValues.get(form) !== formValue(form)
      )
    ) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  timer = setTimeout(poll, 1000);
})();
