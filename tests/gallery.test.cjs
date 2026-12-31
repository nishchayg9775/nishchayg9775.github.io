/* Exercises the actual gallery script and shipped content without dependencies.
   The small DOM below tests application state, not native browser layout/dialog
   behavior. Keep browser interaction/visual checks alongside this regression. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const ROOT = path.resolve(__dirname, '..');
const DECKS = 'decks';
const PAYAGENCY = 'decks-transforming-fintech-partnerships-beyond-payments-1';

function createHarness(initialHash = '', initialState = null) {
  const listeners = new Map();
  const queuedClose = [];
  let document;

  class Classes {
    constructor(owner) { this.owner = owner; }
    values() { return this.owner.className.split(/\s+/).filter(Boolean); }
    contains(name) { return this.values().includes(name); }
    add(...names) { this.owner.className = [...new Set([...this.values(), ...names])].join(' '); }
    remove(...names) { this.owner.className = this.values().filter(name => !names.includes(name)).join(' '); }
    toggle(name, force = !this.contains(name)) { force ? this.add(name) : this.remove(name); return force; }
  }

  class Element {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.parentElement = null;
      this.attrs = {};
      this.dataset = {};
      this.className = '';
      this.classList = new Classes(this);
      this.style = { overflow: '', setProperty(name, value) { this[name] = value; } };
      this.listeners = new Map();
      this.hidden = false;
      this.open = false;
      this.disabled = false;
      this.complete = true;
      this.naturalWidth = 100;
      this.scrollTop = 0;
      this._text = '';
      this.value = '';
    }
    set id(value) { this.attrs.id = value; }
    get id() { return this.attrs.id; }
    set src(value) { this.attrs.src = String(value); }
    get src() { return this.attrs.src || ''; }
    set textContent(value) { this.replaceChildren(); this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
    get isConnected() { return this === document.documentElement || !!this.parentElement?.isConnected; }
    append(...nodes) {
      for (const node of nodes) {
        if (node.tagName === '#FRAGMENT') {
          this.append(...node.children);
          node.children = [];
        } else {
          if (node.parentElement) node.parentElement.children = node.parentElement.children.filter(child => child !== node);
          node.parentElement = this;
          this.children.push(node);
        }
      }
    }
    replaceChildren(...nodes) {
      for (const child of this.children) child.parentElement = null;
      this.children = [];
      this._text = '';
      this.append(...nodes);
    }
    setAttribute(name, value) { this.attrs[name] = String(value); }
    getAttribute(name) { return this.attrs[name] ?? null; }
    removeAttribute(name) { delete this.attrs[name]; }
    addEventListener(name, fn) {
      if (!this.listeners.has(name)) this.listeners.set(name, []);
      this.listeners.get(name).push(fn);
    }
    dispatchEvent(event) {
      event.target ??= this;
      for (const fn of this.listeners.get(event.type) || []) fn(event);
      return !event.defaultPrevented;
    }
    focus() { document.activeElement = this; }
    showModal() { this.open = true; }
    close() { this.open = false; queuedClose.push(() => this.dispatchEvent({ type: 'close' })); }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    querySelectorAll(selector) {
      const found = [];
      const walk = element => {
        for (const child of element.children) {
          if (matches(child, selector)) found.push(child);
          walk(child);
        }
      };
      walk(this);
      return found;
    }
    closest(selector) {
      for (let element = this; element; element = element.parentElement) if (matches(element, selector)) return element;
      return null;
    }
  }

  function matches(element, selector) {
    if (selector.startsWith('.')) return element.classList.contains(selector.slice(1));
    if (selector.startsWith('#')) return element.id === selector.slice(1);
    if (selector.startsWith('[')) {
      const match = selector.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
      if (!match) throw new Error(`Unsupported fixture selector: ${selector}`);
      const [, name, expected] = match;
      const value = name.startsWith('data-')
        ? element.dataset[name.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())]
        : element.getAttribute(name);
      return expected === undefined ? value !== undefined && value !== null : value === expected;
    }
    return element.tagName.toLowerCase() === selector;
  }

  const listen = (name, fn) => {
    if (!listeners.has(name)) listeners.set(name, []);
    listeners.get(name).push(fn);
  };
  document = {
    documentElement: new Element('html'), body: new Element('body'), activeElement: null,
    createElement: tag => new Element(tag), createDocumentFragment: () => new Element('#fragment'),
    getElementById: id => document.body.querySelector('#' + id),
    addEventListener: (name, fn) => listen('document:' + name, fn),
    dispatchEvent(event) { for (const fn of listeners.get('document:' + event.type) || []) fn(event); },
  };
  document.documentElement.append(document.body);
  document.activeElement = document.body;
  for (const id of ['gallery-grid', 'gallery-filters', 'gallery-count', 'gallery-more']) {
    const element = new Element(id === 'gallery-more' ? 'button' : 'div');
    element.id = id;
    document.body.append(element);
  }
  const location = { hash: initialHash, pathname: '/', search: '' };
  const history = {
    state: initialState, calls: [], past: [],
    get length() { return this.past.length + 1; },
    pushState(state, _, url) { this.past.push(this.state); this.write('push', state, url); },
    back() {
      assert.ok(this.past.length);
      this.state = this.past.pop();
      for (const fn of listeners.get('popstate') || []) fn({ type: 'popstate' });
    },
    replaceState(state, _, url) { this.write('replace', state, url); },
    write(method, state, url) {
      this.state = state;
      this.calls.push({ method, url });
      if (url === undefined) return;
      const parsed = new URL(url, 'https://portfolio.test' + location.pathname + location.search + location.hash);
      location.hash = parsed.hash;
      location.pathname = parsed.pathname;
      location.search = parsed.search;
    },
  };
  const window = { addEventListener: listen };
  class CustomEvent { constructor(type, options = {}) { this.type = type; this.detail = options.detail; } }
  const context = vm.createContext({ window, document, location, history, HTMLElement: Element, CustomEvent,
    Image: class extends Element { constructor() { super('img'); } }, console });
  for (const file of ['js/gallery-data.js', 'js/data.js', 'js/gallery.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: file, timeout: 1000 });
  }
  const find = selector => {
    const element = document.body.querySelector(selector);
    assert.ok(element, `Missing fixture element ${selector}`);
    return element;
  };
  const h = {
    document, window, location, history, find,
    api: window.NGPortfolio, items: window.NG_GALLERY.items, projects: window.NG_DATA.projects,
    dialog: find('#portfolio-dialog'), image: find('.portfolio-dialog__image'),
    pageSelect: find('.portfolio-dialog__page-select'), collectionSelect: find('.portfolio-dialog__collection-select'),
    title: find('.portfolio-dialog__title'), counter: find('.portfolio-dialog__position'),
    previous: find('[aria-label="Previous image"]'), next: find('[aria-label="Next image"]'),
    details: find('.portfolio-dialog__details'), info: find('.portfolio-dialog__details-button'),
    media: find('.portfolio-dialog__media'), loading: find('.portfolio-dialog__loading'),
    closeButton: find('[aria-label="Close portfolio viewer"]'),
    event(type, target, extra = {}) {
      return { type, target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...extra };
    },
    click(element) {
      if (element.disabled) return;
      const event = this.event('click', element);
      element.dispatchEvent(event);
      document.dispatchEvent(event);
    },
    choose(select, index) { select.value = String(index); select.dispatchEvent(this.event('change', select)); },
    key(key, target = this.dialog) { this.dialog.dispatchEvent(this.event('keydown', target, { key })); },
    swipe(dx, dy = 0, fingers = 1) {
      this.media.dispatchEvent({ type: 'touchstart', touches: Array.from({ length: fingers }, () => ({ clientX: 200, clientY: 200 })) });
      this.media.dispatchEvent({ type: 'touchend', changedTouches: [{ clientX: 200 + dx, clientY: 200 + dy }] });
    },
    route(hash, event = 'hashchange') {
      location.hash = hash;
      for (const fn of listeners.get(event) || []) fn({ type: event });
    },
    flushCloseEvents() { while (queuedClose.length) queuedClose.shift()(); },
    close() { this.api.close(); this.flushCloseEvents(); },
  };
  return h;
}

const archivePages = item => item.pages?.length ? Array.from(item.pages) : [item.cover];
function expectedCollections(h, project) {
  if (project.collections?.length) {
    const byId = new Map(h.items.map(item => [item.id, item]));
    return Array.from(project.collections, collection => ({ title: collection.title,
      pages: Array.from(collection.items).flatMap(id => {
        assert.ok(byId.has(id), `Unknown fixture source ${id}`);
        return archivePages(byId.get(id));
      }) }));
  }
  return [{ title: project.title, pages: Array.from(project.gallery, frame => [frame.src, frame.w, frame.h]) }];
}
function assertFrame(h, frame, index, total) {
  assert.equal(h.image.src, frame[0]);
  assert.equal(h.image.width, frame[1]);
  assert.equal(h.image.height, frame[2]);
  assert.equal(h.pageSelect.value, String(index));
  assert.equal(h.pageSelect.children.length, total);
  assert.equal(h.find('.portfolio-dialog__page-total').textContent, `/ ${String(total).padStart(2, '0')}`);
  assert.equal(h.previous.disabled, index === 0);
  assert.equal(h.next.disabled, index === total - 1);
  assert.match(h.counter.textContent, total > 1 ? new RegExp(`Page ${index + 1} of ${total}$`) : /Full artwork$/);
}
function assertLoading(h) {
  assert.equal(h.media.getAttribute('aria-busy'), 'true');
  assert.equal(h.loading.hidden, false);
  assert.equal(h.loading.textContent, 'Loading image…');
}
function assertUnchangedAtBoundary(h, direction) {
  const before = [h.title.textContent, h.image.src, h.pageSelect.value, h.collectionSelect.value, h.location.hash];
  h.click(direction < 0 ? h.previous : h.next);
  h.key(direction < 0 ? 'ArrowLeft' : 'ArrowRight');
  h.swipe(direction < 0 ? 100 : -100);
  assert.deepEqual([h.title.textContent, h.image.src, h.pageSelect.value, h.collectionSelect.value, h.location.hash], before);
}

test('every archive item renders every canonical frame, with bounded navigation', () => {
  const h = createHarness();
  let frameCount = 0;
  assert.equal(h.items.length, 184);
  for (const item of h.items) {
    const pages = archivePages(item);
    assert.equal(h.api.openGallery(item.id), true);
    assert.equal(h.title.textContent, item.title);
    assert.equal(h.collectionSelect.parentElement.hidden, true);
    assertFrame(h, pages[0], 0, pages.length);
    assertUnchangedAtBoundary(h, -1);
    for (let index = 0; index < pages.length; index++) {
      h.choose(h.pageSelect, index);
      assertFrame(h, pages[index], index, pages.length);
      frameCount++;
    }
    assertUnchangedAtBoundary(h, 1);
    h.close();
  }
  assert.equal(frameCount, 417);
});

test('every story collection renders all canonical pages in order, never interleaving', () => {
  const h = createHarness();
  let frameCount = 0, collectionCount = 0;
  assert.equal(h.projects.length, 13);
  for (const project of h.projects) {
    const collections = expectedCollections(h, project);
    assert.equal(h.api.openCase(project.id), true);
    assert.equal(h.title.textContent, project.title);
    assert.equal(h.image.src, project.card.img, `${project.id}: clicked card is the opening artwork`);
    assert.equal(h.collectionSelect.children.length, collections.length);
    assert.equal(h.collectionSelect.parentElement.hidden, collections.length < 2);
    for (let c = 0; c < collections.length; c++) {
      const { title, pages } = collections[c];
      if (c > 0) h.choose(h.collectionSelect, c);
      collectionCount++;
      assert.equal(h.collectionSelect.value, String(c));
      assert.equal(h.collectionSelect.children[c].textContent, `${title} · ${pages.length} ${pages.length === 1 ? 'image' : 'pages'}`);
      if (collections.length > 1) assert.ok(h.counter.textContent.startsWith(title + ' · '));
      assertUnchangedAtBoundary(h, -1);
      for (let index = 0; index < pages.length; index++) {
        assertFrame(h, pages[index], index, pages.length);
        frameCount++;
        if (index + 1 < pages.length) h.click(h.next);
      }
      assertUnchangedAtBoundary(h, 1);
    }
    h.close();
  }
  assert.equal(collectionCount, 26, '21 explicit groups and five curated story galleries');
  assert.equal(frameCount, 282);
});

test('reported cards open the correct complete PayAgency deck and MATCH POINT sports series', () => {
  const h = createHarness();
  h.api.openCase(DECKS);
  assert.equal(h.image.src, `assets/gallery/${PAYAGENCY}/p01.jpg`);
  assert.equal(h.pageSelect.children.length, 10);
  h.api.openCase('posterlab');
  assert.equal(h.image.src, 'assets/gallery/carousels-all-in-bold-sports-action-poster-series/p01.jpg');
  assert.equal(h.pageSelect.children.length, 8);
});

test('collection changes reset page/options/counter/history together and preserve project details', () => {
  const h = createHarness();
  const project = h.projects.find(project => project.id === DECKS);
  const collections = expectedCollections(h, project);
  h.api.openCase(DECKS);
  h.choose(h.pageSelect, collections[0].pages.length - 1);
  h.click(h.info);
  assert.equal(h.details.hidden, false);
  assert.ok(h.details.textContent.includes(project.sub));
  h.choose(h.collectionSelect, 1);
  assertFrame(h, collections[1].pages[0], 0, collections[1].pages.length);
  assert.ok(h.counter.textContent.startsWith(collections[1].title + ' · '));
  assert.equal(h.location.hash, '');
  assert.equal(h.history.state.ngViewer, '#case/decks/2');
  assert.equal(h.history.calls.at(-1).method, 'replace');
  assert.equal(h.details.hidden, false);
  assert.equal(h.info.getAttribute('aria-expanded'), 'true');
  h.choose(h.pageSelect, 2);
  h.choose(h.collectionSelect, 0);
  assertFrame(h, collections[0].pages[0], 0, collections[0].pages.length);
  assert.equal(h.location.hash, '');
  assert.equal(h.history.state.ngViewer, '#case/decks');
});

test('singleton archive pieces and product-poster collections disable both page arrows', () => {
  const h = createHarness();
  h.api.openGallery(h.items.find(item => archivePages(item).length === 1).id);
  assert.equal(h.previous.disabled, true);
  assert.equal(h.next.disabled, true);
  assertUnchangedAtBoundary(h, -1);
  assertUnchangedAtBoundary(h, 1);
  h.api.openCase('posterlab');
  h.choose(h.collectionSelect, 1);
  assert.equal(h.previous.disabled, true);
  assert.equal(h.next.disabled, true);
  assert.equal(h.pageSelect.children.length, 1);
  assertUnchangedAtBoundary(h, -1);
  assertUnchangedAtBoundary(h, 1);
});

test('every valid collection hash resolves its first canonical page, including initial deep links', () => {
  const h = createHarness('#case/decks/2');
  assert.equal(h.dialog.open, true);
  assert.equal(h.collectionSelect.value, '1');
  const decks = h.projects.find(project => project.id === DECKS);
  assert.equal(h.image.src, expectedCollections(h, decks)[1].pages[0][0]);
  h.close();
  assert.equal(h.location.hash, '');
  assert.equal(h.history.state.ngViewer, undefined);
  for (const project of h.projects) {
    for (const [index, collection] of expectedCollections(h, project).entries()) {
      const hash = `#case/${encodeURIComponent(project.id)}/${index + 1}`;
      h.route(hash);
      assert.equal(h.dialog.open, true);
      assert.equal(h.image.src, collection.pages[0][0]);
      assert.equal(h.collectionSelect.value, String(index));
      assert.equal(h.location.hash, '');
      assert.equal(h.history.state.ngViewer, hash);
      h.close();
    }
  }
  h.route('#g/' + h.items[0].id);
  assert.equal(h.image.src, h.items[0].cover[0]);
});

test('viewer navigation keeps the URL clean and restores the collection on Forward', () => {
  const h = createHarness();
  h.location.search = '?ref=portfolio';
  const previous = { ngSection: 'work' };
  h.history.state = previous;
  h.api.openCase(DECKS);
  assert.equal(h.history.calls.at(-1).method, 'push');
  h.choose(h.collectionSelect, 1);
  const opened = h.history.state;
  assert.equal(opened.ngViewer, '#case/decks/2');
  assert.equal(h.location.hash, '');
  h.history.state = previous;
  h.route('', 'popstate');
  assert.equal(h.dialog.open, false);
  h.history.state = opened;
  h.route('', 'popstate');
  assert.equal(h.dialog.open, true);
  assert.equal(h.collectionSelect.value, '1');
  h.close();
  assert.equal(h.history.state.ngSection, 'work');
  h.api.openGallery(h.items[0].id);
  assert.equal(h.history.state.ngViewer, '#g/' + h.items[0].id);
  h.close();
  assert.ok(h.history.calls.every(call => call.url === '/?ref=portfolio'));
});

test('closing an in-page viewer consumes its own entry without backing out of shared links', () => {
  const parent = { ngSection: 'work', ngWork: 'decks' };
  const h = createHarness('', parent);
  for (let i = 0; i < 3; i++) {
    h.api.openCase(DECKS);
    h.choose(h.collectionSelect, 1);
    assert.equal(h.history.length, 2);
    h.click(h.closeButton);
    assert.equal(h.history.length, 1);
    assert.equal(h.history.state, parent);
    assert.equal(h.dialog.open, false);
  }
  const shared = createHarness('#case/decks/2');
  shared.history.past.push({ external: true });
  shared.close();
  assert.equal(shared.history.length, 2);
  assert.equal(shared.history.state.ngViewer, undefined);
  assert.equal(shared.history.state.external, undefined);
});

test('keyboard focus stays in the viewer when the last or first page disables a button', () => {
  const h = createHarness();
  h.api.openCase(DECKS);
  const last = h.pageSelect.children.length - 1;
  h.choose(h.pageSelect, last - 1);
  h.next.focus();
  h.click(h.next);
  assert.equal(h.document.activeElement, h.previous);
  h.key('ArrowLeft', h.document.activeElement);
  assert.equal(h.pageSelect.value, String(last - 1));
  h.choose(h.pageSelect, 1);
  h.previous.focus();
  h.click(h.previous);
  assert.equal(h.document.activeElement, h.next);
  h.key('ArrowRight', h.document.activeElement);
  assert.equal(h.pageSelect.value, '1');
});

test('archive filter and show-more survive reload and history traversal with a clean URL', () => {
  const h = createHarness('', { ngWork: 'gallery' });
  const filter = h.find('#gallery-filters').children.find(button => button.dataset.galleryCategory === 'decks');
  h.click(h.find('#gallery-more'));
  const expanded = h.history.state;
  h.click(filter);
  const filtered = h.history.state;
  assert.equal(filtered.ngWork, 'gallery');
  assert.equal(h.location.hash, '');
  const reloaded = createHarness('', filtered);
  assert.equal(reloaded.find('#gallery-count').textContent, '5 of 5 pieces');
  assert.equal(reloaded.find('#gallery-more').hidden, true);
  reloaded.history.state = expanded;
  reloaded.route('', 'popstate');
  assert.equal(reloaded.find('#gallery-grid').children.length, 36);
  assert.equal(reloaded.find('#gallery-more').hidden, false);
  reloaded.history.state = filtered;
  reloaded.route('', 'popstate');
  assert.equal(reloaded.find('#gallery-grid').children.length, 5);
  assert.equal(reloaded.history.calls.length, 0);
});

test('same-route hash/popstate notifications preserve page; another collection resets it', () => {
  const h = createHarness();
  h.route('#case/decks/2');
  h.choose(h.pageSelect, 2);
  const src = h.image.src;
  h.route('#case/decks/2', 'popstate');
  h.route('#case/decks/2');
  assert.equal(h.pageSelect.value, '2');
  assert.equal(h.image.src, src);
  h.route('#case/decks/3', 'popstate');
  assert.equal(h.collectionSelect.value, '2');
  assert.equal(h.pageSelect.value, '0');
});

test('invalid, missing, malformed and gallery-with-collection hashes close stale viewers', () => {
  const h = createHarness();
  const invalid = ['#case/decks/0', '#case/decks/999', '#case/decks/-1', '#case/decks/nope',
    '#case/decks/1.5', '#case/decks/2/extra', '#case/no-such-project/2', '#case/%E0%A4%A/2',
    '#g/' + h.items[0].id + '/2', '#g/no-such-piece', '#g/%E0%A4%A', '#case/decks/' + '9'.repeat(340)];
  for (const hash of invalid) {
    h.api.openCase(DECKS);
    h.route(hash);
    assert.equal(h.dialog.open, false, hash);
    assert.equal(h.document.body.style.overflow, '', hash);
    assert.equal(h.document.documentElement.classList.contains('portfolio-viewer-open'), false, hash);
    h.flushCloseEvents();
  }
});

test('keyboard navigation ignores native selects; touch gestures distinguish horizontal intent', () => {
  const h = createHarness();
  h.api.openCase(DECKS);
  h.key('ArrowRight');
  assert.equal(h.pageSelect.value, '1');
  h.key('ArrowRight', h.pageSelect);
  h.key('ArrowRight', h.collectionSelect);
  assert.equal(h.pageSelect.value, '1');
  h.swipe(-100, 5);
  assert.equal(h.pageSelect.value, '2');
  h.swipe(100, 5);
  assert.equal(h.pageSelect.value, '1');
  for (const [dx, dy, fingers] of [[-10, 200, 1], [-60, 70, 1], [-54, 0, 1], [-100, 0, 2]]) {
    h.swipe(dx, dy, fingers);
    assert.equal(h.pageSelect.value, '1');
  }
});

test('close/cancel restore focus and previous scroll styles; reopening starts at first collection', () => {
  const h = createHarness();
  const trigger = h.find('#gallery-more');
  h.document.documentElement.style.overflow = 'scroll';
  h.document.body.style.overflow = 'auto';
  trigger.focus();
  h.api.openCase(DECKS);
  assert.equal(h.document.activeElement, h.closeButton);
  h.choose(h.collectionSelect, 2);
  h.choose(h.pageSelect, 3);
  h.click(h.info);
  h.dialog.dispatchEvent(h.event('cancel', h.dialog));
  assert.equal(h.dialog.open, false);
  assert.equal(h.image.src, '');
  assert.equal(h.document.documentElement.style.overflow, 'scroll');
  assert.equal(h.document.body.style.overflow, 'auto');
  assert.equal(h.document.activeElement, trigger);
  h.api.openCase(DECKS);
  h.flushCloseEvents();
  assert.equal(h.dialog.open, true);
  assert.equal(h.collectionSelect.value, '0');
  assert.equal(h.pageSelect.value, '0');
  assert.equal(h.details.hidden, true);
  assert.equal(h.info.getAttribute('aria-expanded'), 'false');
});

test('queued native close events cannot dismiss a viewer reopened through another launcher', () => {
  const h = createHarness();
  h.api.openCase(DECKS);
  h.api.close();
  h.api.openCase('posterlab');
  h.flushCloseEvents();
  assert.equal(h.dialog.open, true);
  assert.equal(h.title.textContent, h.projects.find(project => project.id === 'posterlab').title);
});

test('archive details use the current collection length, and reset when changing viewer mode', () => {
  const h = createHarness();
  h.api.openGallery(PAYAGENCY);
  h.click(h.info);
  assert.equal(h.details.hidden, false);
  assert.match(h.details.textContent, /Collection10 pages/);
  assert.equal(h.info.textContent, 'About this piece');
  h.api.openCase(DECKS);
  assert.equal(h.details.hidden, true);
  assert.equal(h.info.textContent, 'Project details');
  h.click(h.info);
  assert.ok(h.details.textContent.includes(h.projects.find(project => project.id === DECKS).brief));
  h.api.openGallery(h.items[0].id);
  h.click(h.info);
  assert.match(h.details.textContent, /Collection1 image/);
  assert.ok(!h.details.textContent.includes('131 pages'));
});

test('current image errors clear busy state, and page/collection changes recover loading state', () => {
  const h = createHarness();
  h.image.complete = false;
  h.image.naturalWidth = 0;
  h.api.openCase(DECKS);
  assertLoading(h);
  h.image.onerror();
  assert.match(h.loading.textContent, /could not load/);
  assert.equal(h.media.getAttribute('aria-busy'), 'false');
  h.click(h.next);
  assertLoading(h);
  h.image.onload();
  assert.equal(h.loading.hidden, true);
  assert.equal(h.media.getAttribute('aria-busy'), 'false');
  h.choose(h.collectionSelect, 1);
  assertLoading(h);
  h.image.onload();
  assert.equal(h.loading.hidden, true);
});

test('obsolete load/error callbacks cannot corrupt a new collection, including A → B → A', () => {
  const h = createHarness();
  h.image.complete = false;
  h.image.naturalWidth = 0;
  h.api.openCase(DECKS);
  const oldA = [h.image.onload, h.image.onerror];
  h.choose(h.collectionSelect, 1);
  const oldB = [h.image.onload, h.image.onerror];
  for (const callback of oldA) { callback(); assertLoading(h); }
  h.choose(h.collectionSelect, 0);
  const currentA = h.image.onload;
  for (const callback of [...oldA, ...oldB]) { callback(); assertLoading(h); }
  currentA();
  assert.equal(h.loading.hidden, true);
  assert.equal(h.media.getAttribute('aria-busy'), 'false');
});

test('obsolete callbacks stay obsolete after page A → B → A and close/reopen', () => {
  const h = createHarness();
  h.image.complete = false;
  h.image.naturalWidth = 0;
  h.api.openGallery(PAYAGENCY);
  const oldPage = [h.image.onload, h.image.onerror];
  h.click(h.next);
  h.click(h.previous);
  for (const callback of oldPage) { callback(); assertLoading(h); }
  const oldViewer = [h.image.onload, h.image.onerror];
  h.api.close();
  h.api.openGallery(PAYAGENCY);
  h.flushCloseEvents();
  for (const callback of [...oldPage, ...oldViewer]) { callback(); assertLoading(h); }
  h.image.onload();
  assert.equal(h.loading.hidden, true);
});

test('all categories/counts/show-more remain correct and move keyboard focus to new items', () => {
  const h = createHarness();
  h.api.filter('all');
  assert.equal(h.find('#gallery-grid').children.length, 18);
  h.click(h.find('#gallery-more'));
  assert.equal(h.find('#gallery-grid').children.length, 36);
  assert.equal(h.document.activeElement, h.find('#gallery-grid').children[18].querySelector('button'));
  for (let shown = 36; shown < h.items.length; shown += 18) h.click(h.find('#gallery-more'));
  assert.equal(h.find('#gallery-grid').children.length, h.items.length);
  assert.equal(h.find('#gallery-more').hidden, true);
  for (const [id] of h.window.NG_GALLERY.categories) {
    h.api.filter(id);
    const expected = h.items.filter(item => item.cat === id).length;
    assert.equal(h.find('#gallery-grid').children.length, Math.min(18, expected));
    assert.equal(h.find('#gallery-count').textContent, `${Math.min(18, expected)} of ${expected} pieces`);
    const selected = h.find('#gallery-filters').children.filter(button => button.getAttribute('aria-pressed') === 'true');
    assert.equal(selected.length, 1);
    assert.equal(selected[0].dataset.galleryCategory, id);
  }
  const previousCount = h.find('#gallery-count').textContent;
  h.api.filter('missing-category');
  assert.equal(h.find('#gallery-count').textContent, previousCount);
});

test('delegated artwork/case clicks, nested click targets and invalid public IDs are safe', () => {
  const h = createHarness();
  const card = h.find('#gallery-grid').children[0].querySelector('button');
  h.click(card.children[0]);
  assert.equal(h.image.src, h.items[0].cover[0]);
  h.close();
  const button = h.document.createElement('button');
  button.dataset.openCase = DECKS;
  const label = h.document.createElement('span');
  button.append(label);
  h.document.body.append(button);
  button.focus();
  h.click(label);
  assert.equal(h.image.src, `assets/gallery/${PAYAGENCY}/p01.jpg`);
  h.close();
  assert.equal(h.document.activeElement, button);
  assert.equal(h.api.openCase('unknown'), false);
  assert.equal(h.api.openGallery('unknown'), false);
  assert.equal(h.dialog.open, false);
});
