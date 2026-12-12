const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../public/assets/js/app.js'), 'utf8');

class Element {
  constructor(dataset = {}) {
    this.dataset = dataset;
    this.attributes = {};
    this.disabled = false;
    this.textContent = '';
    this.value = '';
    this.listeners = new Map();
  }
  setAttribute(name, value) {
    this.attributes[name] = value;
  }
  removeAttribute(name) {
    delete this.attributes[name];
  }
  closest() {
    return null;
  }
  addEventListener(type, listener) {
    this.listeners.set(type, listener);
  }
}

class Form extends Element {
  constructor({ method = 'post', confirm, entries = [['name', 'Original']] } = {}) {
    super(confirm ? { confirm } : {});
    this.method = method;
    this.entries = entries;
    this.button = new Element();
  }
  querySelectorAll() {
    return [this.button];
  }
}

function harness(options = {}) {
  const documentListeners = new Map();
  const windowListeners = new Map();
  const timers = [];
  const requests = [];
  const forms = options.forms || [];
  const label = new Element();
  const action = new Element();
  const live = new Element({ userId: 'user-1', userRole: 'admin', userName: 'Alex' });
  live.querySelector = (selector) => (selector === '[data-live-label]' ? label : action);
  let replacements = 0;
  const region = new Element({ liveRegion: 'products-results' });
  region.querySelectorAll = () => [];
  region.replaceWith = () => {
    replacements++;
  };
  const bodyClasses = new Set();
  const document = {
    hidden: false,
    activeElement: new Element(),
    body: {
      classList: {
        contains: (name) => bodyClasses.has(name),
        toggle: (name, enabled) => (enabled ? bodyClasses.add(name) : bodyClasses.delete(name)),
      },
    },
    addEventListener: (type, listener) => documentListeners.set(type, listener),
    getElementById: () => null,
    querySelector: (selector) => {
      if (selector === '[data-live-status]') return options.noLive ? null : live;
      if (selector === 'meta[name="inventra-revision"]') return { content: 'revision-1' };
      if (selector === '[data-fragrance-profile]') return options.fragranceProfile || null;
      return null;
    },
    querySelectorAll: (selector) => {
      if (selector === 'form') return forms;
      if (selector === 'form[aria-busy]')
        return forms.filter((form) => form.attributes['aria-busy']);
      if (selector === '[data-submitting]')
        return forms.map((form) => form.button).filter((button) => button.dataset.submitting);
      if (selector === '[data-live-region]') return options.noRegions ? [] : [region];
      if (selector === '[data-fragrance-field]') return options.fragranceFields || [];
      if (selector === '[data-fragrance-required]') return options.fragranceMarks || [];
      return [];
    },
  };
  const navigation = [];
  const replacementsURL = [];
  const location = {
    href: options.url || 'http://localhost/products',
    assign: (url) => navigation.push(url),
  };
  const navigator = { onLine: true };
  const window = {
    addEventListener: (type, listener) => windowListeners.set(type, listener),
    confirm: () => options.confirm !== false,
    scrollX: 10,
    scrollY: 250,
    scrollTo: (...args) => {
      window.lastScroll = args;
    },
  };
  const freshRegion = new Element({ liveRegion: 'products-results' });
  freshRegion.querySelectorAll = () => [];
  const fresh = {
    querySelector: (selector) =>
      selector === 'meta[name="inventra-revision"]' ? { content: 'revision-2' } : freshRegion,
  };
  const json = (payload, status = 200) => ({
    ok: status < 400,
    status,
    headers: { get: () => 'application/json' },
    json: async () => payload,
  });
  const context = {
    document,
    window,
    navigator,
    location,
    history: { length: 1, replaceState: (...args) => replacementsURL.push(args[2]) },
    HTMLFormElement: Form,
    FormData: class {
      constructor(form) {
        this.values = form.entries;
      }
      [Symbol.iterator]() {
        return this.values[Symbol.iterator]();
      }
    },
    URL,
    URLSearchParams,
    Intl,
    AbortSignal: { timeout: () => undefined },
    DOMParser: class {
      parseFromString() {
        return fresh;
      }
    },
    setTimeout: (handler) => {
      const timer = { handler, cancelled: false };
      timers.push(timer);
      return timer;
    },
    clearTimeout: (timer) => {
      if (timer) timer.cancelled = true;
    },
    fetch: async (url, init) => {
      requests.push({ url, init });
      if (options.fetch) return options.fetch(url, { json, forms, fresh });
      if (url === '/api/sync')
        return json({
          revision: options.revision || 'revision-2',
          user: { id: 'user-1', role: 'admin', name: 'Alex' },
          pollIntervalMs: 8000,
        });
      return { ok: true, status: 200, redirected: false, text: async () => 'fresh page' };
    },
  };
  vm.runInNewContext(source, context, { filename: 'app.js' });
  return {
    document,
    window,
    navigator,
    requests,
    label,
    action,
    live,
    forms,
    navigation,
    replacementsURL,
    get replacements() {
      return replacements;
    },
    async tick() {
      const timer = timers.find((entry) => !entry.cancelled);
      assert.ok(timer, 'A poll should be scheduled');
      timer.cancelled = true;
      await timer.handler();
    },
    async event(type, target, onWindow = false) {
      const event = {
        target,
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
      };
      await (onWindow ? windowListeners : documentListeners).get(type)?.(event);
      return event;
    },
    get scheduled() {
      return timers.filter((timer) => !timer.cancelled).length;
    },
  };
}

test('delegated delete confirmation covers newly inserted forms and cancellation remains clickable', async () => {
  const browser = harness({ confirm: false, noLive: true });
  const inserted = new Form({ confirm: 'Delete product?' });
  const event = await browser.event('submit', inserted);
  assert.equal(event.defaultPrevented, true);
  assert.equal(inserted.button.disabled, false);
  assert.equal(inserted.attributes['aria-busy'], undefined);
});

test('successful POST blocks duplicate clicks and restored pages re-enable their buttons', async () => {
  const form = new Form({ confirm: 'Delete product?' });
  const browser = harness({ forms: [form], noLive: true });
  assert.equal((await browser.event('submit', form)).defaultPrevented, false);
  assert.equal(form.button.disabled, true);
  assert.equal(form.attributes['aria-busy'], 'true');
  assert.equal((await browser.event('submit', form)).defaultPrevented, true);
  await browser.event('pageshow', null, true);
  assert.equal(form.button.disabled, false);
  assert.equal(form.attributes['aria-busy'], undefined);
  assert.equal((await browser.event('submit', form)).defaultPrevented, false);
});

test('live updates replace read-only regions and preserve page scroll', async () => {
  const browser = harness();
  await browser.tick();
  assert.equal(browser.requests.length, 2);
  assert.equal(browser.requests[1].init.headers['X-Inventra-Live'], '1');
  assert.equal(browser.replacements, 1);
  assert.equal(browser.live.dataset.state, 'live');
  assert.deepEqual(browser.window.lastScroll, [10, 250]);
  await browser.tick();
  assert.equal(browser.requests.length, 3, 'Unchanged revisions should not refetch the HTML');
});

test('edited forms pause updates and reverting the draft allows the queued refresh', async () => {
  const form = new Form();
  const browser = harness({ forms: [form] });
  form.entries = [['name', 'My unsaved product']];
  await browser.tick();
  assert.equal(browser.requests.length, 1);
  assert.equal(browser.replacements, 0);
  assert.match(browser.label.textContent, /finish editing/);
  const unload = await browser.event('beforeunload', null, true);
  assert.equal(unload.defaultPrevented, true);
  form.entries = [['name', 'Original']];
  await browser.tick();
  assert.equal(browser.replacements, 1);
});

test('typing during an in-flight refresh keeps the draft and current DOM intact', async () => {
  const form = new Form();
  const browser = harness({
    forms: [form],
    fetch: async (url, { json }) => {
      if (url === '/api/sync')
        return json({
          revision: 'revision-2',
          user: { id: 'user-1', role: 'admin', name: 'Alex' },
        });
      form.entries = [['name', 'Started typing while loading']];
      return { ok: true, status: 200, redirected: false, text: async () => 'fresh page' };
    },
  });
  await browser.tick();
  assert.equal(browser.requests.length, 2);
  assert.equal(browser.replacements, 0);
  assert.match(browser.label.textContent, /finish editing/);
});

test('hidden and offline tabs stop polling and resume after becoming available', async () => {
  const browser = harness({ revision: 'revision-1' });
  browser.document.hidden = true;
  await browser.tick();
  assert.equal(browser.requests.length, 0);
  assert.equal(browser.scheduled, 0);
  browser.document.hidden = false;
  await browser.event('visibilitychange');
  assert.equal(browser.requests.length, 1);
  browser.navigator.onLine = false;
  await browser.event('offline', null, true);
  assert.equal(browser.scheduled, 0);
  browser.navigator.onLine = true;
  await browser.event('online', null, true);
  assert.equal(browser.requests.length, 2);
});

test('session expiry stops polling and offers sign-in without discarding a draft', async () => {
  const form = new Form();
  const browser = harness({
    forms: [form],
    fetch: async (url, { json }) => json({ error: 'Session expired' }, 401),
  });
  form.entries = [['name', 'Unsaved category']];
  await browser.tick();
  assert.equal(browser.action.href, '/login');
  assert.equal(browser.action.hidden, false);
  assert.equal(browser.live.dataset.state, 'expired');
  assert.equal(browser.scheduled, 0);
  assert.equal(browser.navigation.length, 0);
  assert.deepEqual(form.entries, [['name', 'Unsaved category']]);
});

test('pagination shrinking in another tab refreshes the list and current URL safely', async () => {
  const browser = harness({
    url: 'http://localhost/products?q=paper&page=2',
    fetch: async (url, { json }) => {
      if (url === '/api/sync')
        return json({
          revision: 'revision-2',
          user: { id: 'user-1', role: 'admin', name: 'Alex' },
        });
      return {
        ok: true,
        status: 200,
        redirected: true,
        url: 'http://localhost/products?q=paper&page=1',
        text: async () => 'fresh page',
      };
    },
  });
  await browser.tick();
  assert.equal(browser.replacements, 1);
  assert.deepEqual(browser.replacementsURL, ['http://localhost/products?q=paper&page=1']);
});

test('changed permissions keep unsaved work and provide a safe overview action', async () => {
  const form = new Form();
  const browser = harness({
    forms: [form],
    fetch: async (url, { json }) =>
      json({ revision: 'revision-2', user: { id: 'user-1', role: 'staff', name: 'Alex' } }),
  });
  form.entries = [['name', 'Unsaved supplier']];
  await browser.tick();
  assert.equal(browser.navigation.length, 0);
  assert.equal(browser.action.href, '/dashboard');
  assert.match(browser.label.textContent, /Permissions changed/);
});

test('a session expiring between sync and HTML refresh offers sign-in and stops polling', async () => {
  const browser = harness({
    fetch: async (url, { json }) => {
      if (url === '/api/sync')
        return json({
          revision: 'revision-2',
          user: { id: 'user-1', role: 'admin', name: 'Alex' },
        });
      return {
        ok: true,
        status: 200,
        redirected: true,
        url: 'http://localhost/login',
        text: async () => 'login page',
      };
    },
  });
  await browser.tick();
  assert.equal(browser.replacements, 0);
  assert.equal(browser.action.href, '/login');
  assert.equal(browser.live.dataset.state, 'expired');
  assert.equal(browser.scheduled, 0);
});

test('a focused control pauses replacement so keyboard focus is never removed', async () => {
  const browser = harness();
  browser.document.activeElement = { closest: () => new Element() };
  await browser.tick();
  assert.equal(browser.replacements, 0);
  assert.equal(browser.requests.length, 1);
  assert.match(browser.label.textContent, /finish editing/);
});

test('new fragrances require all four profile fields even before anything is entered', () => {
  const fields = Array.from({ length: 4 }, () => new Element());
  const marks = Array.from({ length: 4 }, () => new Element());
  harness({
    noLive: true,
    fragranceProfile: new Element({ fragranceProfile: 'required' }),
    fragranceFields: fields,
    fragranceMarks: marks,
  });
  assert.ok(fields.every((field) => field.required));
  assert.ok(marks.every((mark) => mark.textContent === '*'));
});

test('existing products can keep an empty profile but a partial conversion requires all fields', () => {
  const fields = Array.from({ length: 4 }, () => new Element());
  harness({
    noLive: true,
    fragranceProfile: new Element({ fragranceProfile: 'legacy' }),
    fragranceFields: fields,
  });
  assert.ok(fields.every((field) => !field.required));
  fields[0].value = 'Maison Inventra';
  fields[0].listeners.get('input')();
  assert.ok(fields.every((field) => field.required));
  assert.equal(fields[0].value, 'Maison Inventra');
  fields[0].value = '';
  fields[0].listeners.get('input')();
  assert.ok(fields.every((field) => !field.required));
});

test('an existing fragrance profile remains required when someone clears its fields', () => {
  const fields = Array.from({ length: 4 }, () => new Element());
  fields[0].value = 'Maison Inventra';
  harness({
    noLive: true,
    fragranceProfile: new Element({ fragranceProfile: 'required' }),
    fragranceFields: fields,
  });
  fields[0].value = '';
  fields[0].listeners.get('input')();
  assert.ok(fields.every((field) => field.required));
});
