/* Original-work archive and accessible, full-frame portfolio viewer. */
(() => {
  'use strict';

  const doc = document;
  const source = window.NG_GALLERY || { categories: [], items: [] };
  const items = Array.isArray(source.items) ? source.items : [];
  const projects = Array.isArray(window.NG_DATA?.projects) ? window.NG_DATA.projects : [];
  const categoryNames = Object.fromEntries(source.categories || []);
  const PAGE_SIZE = 18;
  const galleryById = new Map(items.map(item => [item.id, item]));
  const projectById = new Map(projects.map(item => [item.id, item]));
  const grid = doc.getElementById('gallery-grid');
  const filters = doc.getElementById('gallery-filters');
  const count = doc.getElementById('gallery-count');
  const more = doc.getElementById('gallery-more');
  let activeCategory = 'all';
  let visibleLimit = PAGE_SIZE;
  let filteredItems = items;
  let viewer = null;
  let returnFocus = null;
  let previousOverflow = null;
  let touchStart = null;
  let frameRequest = 0;

  const make = (tag, className, text) => {
    const element = doc.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = String(text);
    return element;
  };
  const archivePagesFor = item => Array.isArray(item.pages) && item.pages.length ? item.pages : item.cover ? [item.cover] : [];
  const collectionsFor = (item, mode) => {
    if (mode !== 'case') return [{ title: item.title, pages: archivePagesFor(item) }];
    if (item.collections?.length) {
      // A story may discuss several decks, but each deck keeps its own complete
      // source sequence. Never interleave handpicked pages from different PDFs.
      return item.collections.map(collection => {
        const sources = (collection.items || []).map(id => galleryById.get(id));
        return {
          title: collection.title,
          pages: sources.some(source => !source) ? [] : sources.flatMap(archivePagesFor)
        };
      });
    }
    const gallery = (item.gallery || []).filter(frame => frame?.src);
    const frame = item.hero || item.card;
    const pages = gallery.length ? gallery.map(frame => [frame.src, frame.w, frame.h]) : frame?.img ? [[frame.img, frame.w, frame.h]] : [];
    return [{ title: item.title, pages }];
  };
  const pagesFor = (item, mode) => collectionsFor(item, mode)[0]?.pages || [];
  const pageWord = item => item.cat === 'carousels' ? 'slides' : 'pages';

  function createCard(item, index) {
    const article = make('article', 'ng-gallery-item');
    article.style.setProperty('--card-tint', index % 3 === 0 ? '#EAF2FF' : index % 3 === 1 ? '#F0F4FA' : '#E9F5FC');
    const button = make('button', 'ng-gallery-card');
    button.type = 'button';
    button.dataset.openGallery = item.id;
    const pages = pagesFor(item, 'gallery');
    button.setAttribute('aria-label', `View ${item.title}${pages.length > 1 ? `, ${pages.length} ${pageWord(item)}` : ''}`);
    const frame = make('span', 'ng-gallery-card__frame');
    const thumb = item.thumb || item.cover;
    if (thumb) {
      const image = make('img', 'ng-gallery-card__image');
      image.src = thumb[0];
      image.alt = '';
      image.width = thumb[1] || 512;
      image.height = thumb[2] || 640;
      image.loading = 'lazy';
      image.decoding = 'async';
      frame.append(image);
    }
    const view = make('span', 'ng-gallery-card__view', 'View work');
    view.setAttribute('aria-hidden', 'true');
    frame.append(view);
    if (pages.length > 1) frame.append(make('span', 'ng-gallery-card__pages', `${pages.length} ${pageWord(item)}`));
    const caption = make('span', 'ng-gallery-card__caption');
    caption.append(make('span', 'ng-gallery-card__category', categoryNames[item.cat] || item.cat));
    caption.append(make('span', 'ng-gallery-card__title', item.title));
    button.append(frame, caption);
    article.append(button);
    return article;
  }

  function renderGallery(append = false) {
    if (!grid) return;
    const start = append ? grid.children.length : 0;
    if (!append) grid.replaceChildren();
    const fragment = doc.createDocumentFragment();
    filteredItems.slice(start, visibleLimit).forEach((item, index) => fragment.append(createCard(item, start + index)));
    grid.append(fragment);
    const shown = Math.min(visibleLimit, filteredItems.length);
    if (count) count.textContent = `${shown} of ${filteredItems.length} ${filteredItems.length === 1 ? 'piece' : 'pieces'}`;
    if (more) {
      more.hidden = shown >= filteredItems.length;
      more.textContent = `Show more work (${filteredItems.length - shown} remaining)`;
    }
    doc.dispatchEvent(new CustomEvent('ng:gallery-render', { detail: { category: activeCategory, shown, total: filteredItems.length } }));
  }

  function rememberArchive() {
    const ngArchive = { category: activeCategory, limit: visibleLimit };
    history.replaceState({ ...history.state, ngArchive }, '');
  }

  function restoreArchive() {
    const { category = 'all', limit = PAGE_SIZE } = history.state?.ngArchive || {};
    if (!grid?.children.length || category !== activeCategory || limit !== visibleLimit) selectCategory(category, limit);
  }

  function selectCategory(category, limit = PAGE_SIZE) {
    if (category !== 'all' && !Object.hasOwn(categoryNames, category)) return;
    activeCategory = category;
    visibleLimit = limit;
    filteredItems = category === 'all' ? items : items.filter(item => item.cat === category);
    filters?.querySelectorAll('[data-gallery-category]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.galleryCategory === category));
    });
    renderGallery();
    doc.dispatchEvent(new CustomEvent('ng:gallery-filter', { detail: { category, total: filteredItems.length } }));
  }

  if (filters) {
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', 'Filter portfolio by category');
    const allCategories = [['all', 'All work'], ...(source.categories || [])];
    const fragment = doc.createDocumentFragment();
    allCategories.forEach(([id, title]) => {
      const button = make('button', 'ng-gallery-filter');
      button.type = 'button';
      button.dataset.galleryCategory = id;
      button.setAttribute('aria-pressed', String(id === activeCategory));
      button.append(make('span', '', title));
      const total = id === 'all' ? items.length : items.filter(item => item.cat === id).length;
      const badge = make('span', 'ng-gallery-filter__count', total);
      badge.setAttribute('aria-hidden', 'true');
      button.append(badge);
      button.addEventListener('click', () => {
        selectCategory(id);
        rememberArchive();
      });
      fragment.append(button);
    });
    filters.replaceChildren(fragment);
  }
  if (count) {
    count.setAttribute('role', 'status');
    count.setAttribute('aria-live', 'polite');
    count.setAttribute('aria-atomic', 'true');
  }
  more?.addEventListener('click', () => {
    const previousCount = grid?.children.length || 0;
    visibleLimit += PAGE_SIZE;
    renderGallery(true);
    rememberArchive();
    // Focus the first newly revealed piece so keyboard users do not skip it.
    grid?.children[previousCount]?.querySelector('button')?.focus({ preventScroll: true });
  });
  restoreArchive();
  window.addEventListener('popstate', restoreArchive);

  const dialog = make('dialog', 'portfolio-dialog');
  dialog.id = 'portfolio-dialog';
  dialog.setAttribute('aria-labelledby', 'portfolio-dialog-title');
  dialog.setAttribute('aria-describedby', 'portfolio-dialog-hint');
  const header = make('header', 'portfolio-dialog__header');
  const headingGroup = make('div', 'portfolio-dialog__heading');
  const eyebrow = make('p', 'portfolio-dialog__eyebrow');
  const title = make('h2', 'portfolio-dialog__title');
  title.id = 'portfolio-dialog-title';
  const collectionControl = make('label', 'portfolio-dialog__collection-control');
  collectionControl.hidden = true;
  collectionControl.htmlFor = 'portfolio-dialog-collection';
  const collectionSelect = make('select', 'portfolio-dialog__collection-select');
  collectionSelect.id = 'portfolio-dialog-collection';
  collectionSelect.setAttribute('aria-label', 'Choose collection');
  collectionControl.append(make('span', '', 'Collection'), collectionSelect);
  headingGroup.append(eyebrow, title, collectionControl);
  const actions = make('div', 'portfolio-dialog__actions');
  const infoButton = make('button', 'portfolio-dialog__details-button', 'Project details');
  infoButton.type = 'button';
  infoButton.setAttribute('aria-expanded', 'false');
  infoButton.setAttribute('aria-controls', 'portfolio-dialog-details');
  const close = make('button', 'portfolio-dialog__close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close portfolio viewer');
  const closeText = make('span', '', 'Close');
  const cross = make('span', 'portfolio-dialog__cross', '×');
  cross.setAttribute('aria-hidden', 'true');
  close.append(closeText, cross);
  actions.append(infoButton, close);
  header.append(headingGroup, actions);
  const body = make('div', 'portfolio-dialog__body');
  const media = make('div', 'portfolio-dialog__media');
  const loading = make('p', 'portfolio-dialog__loading', 'Loading image…');
  loading.setAttribute('role', 'status');
  const image = make('img', 'portfolio-dialog__image');
  image.alt = '';
  image.decoding = 'async';
  image.draggable = false;
  media.append(image, loading);
  const details = make('aside', 'portfolio-dialog__details');
  details.id = 'portfolio-dialog-details';
  details.hidden = true;
  body.append(media, details);
  const footer = make('footer', 'portfolio-dialog__footer');
  const hint = make('p', 'portfolio-dialog__hint', 'Arrow keys to explore · Esc to close');
  hint.id = 'portfolio-dialog-hint';
  const navigation = make('div', 'portfolio-dialog__navigation');
  const previous = make('button', 'portfolio-dialog__nav', '←');
  previous.type = 'button';
  previous.setAttribute('aria-label', 'Previous image');
  const pageControl = make('div', 'portfolio-dialog__page-control');
  const select = make('select', 'portfolio-dialog__page-select');
  select.setAttribute('aria-label', 'Jump to page');
  const pageTotal = make('span', 'portfolio-dialog__page-total');
  pageControl.append(select, pageTotal);
  const next = make('button', 'portfolio-dialog__nav', '→');
  next.type = 'button';
  next.setAttribute('aria-label', 'Next image');
  const position = make('p', 'portfolio-dialog__position');
  position.setAttribute('aria-live', 'polite');
  position.setAttribute('aria-atomic', 'true');
  navigation.append(previous, pageControl, next);
  footer.append(hint, navigation, position);
  dialog.append(header, body, footer);
  doc.body.append(dialog);

  function lockBody() {
    if (previousOverflow) return;
    previousOverflow = { html: doc.documentElement.style.overflow, body: doc.body.style.overflow };
    doc.documentElement.style.overflow = 'hidden';
    doc.body.style.overflow = 'hidden';
    doc.documentElement.classList.add('portfolio-viewer-open');
    doc.dispatchEvent(new CustomEvent('ng:viewer-open'));
  }
  function unlockBody() {
    if (!previousOverflow) return;
    doc.documentElement.style.overflow = previousOverflow.html;
    doc.body.style.overflow = previousOverflow.body;
    doc.documentElement.classList.remove('portfolio-viewer-open');
    previousOverflow = null;
    doc.dispatchEvent(new CustomEvent('ng:viewer-close'));
  }
  // The route belongs to the history entry, not the address bar.
  function setViewerRoute(route, replace = false) {
    const state = { ...history.state };
    if (route) {
      state.ngViewer = route;
      if (!replace) state.ngViewerPushed = true;
    } else {
      delete state.ngViewer;
      delete state.ngViewerPushed;
    }
    history[replace ? 'replaceState' : 'pushState'](state, '', location.pathname + location.search);
  }
  function saveViewer(replace = false) {
    if (!viewer) return;
    const collection = viewer.mode === 'case' && viewer.collectionIndex > 0 ? `/${viewer.collectionIndex + 1}` : '';
    const route = `#${viewer.mode === 'case' ? 'case' : 'g'}/${encodeURIComponent(viewer.item.id)}${collection}`;
    if (history.state?.ngViewer !== route) setViewerRoute(route, replace || !!history.state?.ngViewer);
  }

  function fillDetails() {
    details.replaceChildren();
    if (!viewer) return;
    const item = viewer.item;
    if (viewer.mode === 'case') {
      if (item.sub) details.append(make('p', 'portfolio-dialog__summary', item.sub));
      const meta = make('dl', 'portfolio-dialog__meta');
      [['Client', item.client], ['Year', item.year], ['Role', item.role], ['Deliverables', item.deliverables], ['Tools', item.tools], ['Industry', item.industry]].forEach(([label, value]) => {
        if (!value) return;
        const row = make('div', 'portfolio-dialog__meta-row');
        row.append(make('dt', '', label), make('dd', '', value));
        meta.append(row);
      });
      details.append(meta);
      [['The brief', item.brief], ['The approach', item.approach], ['The outcome', item.outcome]].forEach(([label, value]) => {
        if (!value) return;
        const section = make('section', 'portfolio-dialog__story-section');
        section.append(make('h3', '', label), make('p', '', value));
        details.append(section);
      });
      if (item.stats?.length) {
        const stats = make('div', 'portfolio-dialog__stats');
        item.stats.forEach(stat => {
          const entry = make('div', 'portfolio-dialog__stat');
          entry.append(make('strong', '', `${stat.num}${stat.suffix || ''}`), make('span', '', stat.label));
          stats.append(entry);
        });
        details.append(stats);
      }
      if (item.tags?.length) {
        const tags = make('div', 'portfolio-dialog__tags');
        item.tags.forEach(tag => tags.append(make('span', '', tag)));
        details.append(tags);
      }
    } else {
      details.append(make('p', 'portfolio-dialog__summary', item.title));
      const meta = make('dl', 'portfolio-dialog__meta');
      [['Category', categoryNames[item.cat] || item.cat], ['Collection', `${viewer.pages.length} ${viewer.pages.length === 1 ? 'image' : pageWord(item)}`]].forEach(([label, value]) => {
        const row = make('div', 'portfolio-dialog__meta-row');
        row.append(make('dt', '', label), make('dd', '', value));
        meta.append(row);
      });
      details.append(meta);
    }
  }

  function renderFrame() {
    if (!viewer?.pages.length) return;
    const [src, width, height] = viewer.pages[viewer.page];
    const current = viewer;
    const frameIndex = viewer.page;
    const request = ++frameRequest;
    const collection = viewer.collections[viewer.collectionIndex];
    const imageLabel = viewer.pages.length > 1 ? `page ${viewer.page + 1} of ${viewer.pages.length}` : 'full artwork';
    const collectionLabel = viewer.collections.length > 1 ? `, ${collection.title}` : '';
    image.alt = `${viewer.item.title}${collectionLabel}, ${imageLabel}`;
    if (width && height) { image.width = width; image.height = height; }
    media.setAttribute('aria-busy', 'true');
    loading.hidden = false;
    loading.textContent = 'Loading image…';
    image.onload = () => {
      if (viewer !== current || viewer.page !== frameIndex || request !== frameRequest) return;
      loading.hidden = true;
      media.setAttribute('aria-busy', 'false');
    };
    image.onerror = () => {
      if (viewer !== current || viewer.page !== frameIndex || request !== frameRequest) return;
      loading.hidden = false;
      loading.textContent = 'This image could not load. Try another page or reopen this piece.';
      media.setAttribute('aria-busy', 'false');
    };
    image.src = src;
    if (image.complete && image.naturalWidth) image.onload();
    select.value = String(viewer.page);
    // A disabled button loses focus and stops receiving the reverse arrow key.
    const focused = doc.activeElement;
    previous.disabled = viewer.page === 0;
    next.disabled = viewer.page === viewer.pages.length - 1;
    if (focused === previous && previous.disabled && !next.disabled) next.focus({ preventScroll: true });
    if (focused === next && next.disabled && !previous.disabled) previous.focus({ preventScroll: true });
    pageTotal.textContent = `/ ${String(viewer.pages.length).padStart(2, '0')}`;
    position.textContent = `${viewer.collections.length > 1 ? `${collection.title} · ` : ''}${viewer.pages.length > 1 ? `Page ${viewer.page + 1} of ${viewer.pages.length}` : 'Full artwork'}`;
    // Only warm the adjacent full-resolution image, not the entire collection.
    const following = viewer.pages[viewer.page + 1];
    if (following) { const preload = new Image(); preload.src = following[0]; }
  }

  function selectCollection(index) {
    if (!viewer?.collections[index]?.pages.length) return;
    viewer.collectionIndex = index;
    viewer.pages = viewer.collections[index].pages;
    viewer.page = 0;
    collectionSelect.value = String(index);
    const options = doc.createDocumentFragment();
    viewer.pages.forEach((frame, page) => {
      const option = make('option', '', String(page + 1).padStart(2, '0'));
      option.value = String(page);
      options.append(option);
    });
    select.replaceChildren(options);
    renderFrame();
  }

  function updateEntry(item, collectionIndex = 0) {
    if (!viewer) return;
    viewer.item = item;
    viewer.collections = collectionsFor(item, viewer.mode);
    eyebrow.textContent = viewer.mode === 'case' ? [item.client, item.year].filter(Boolean).join(' · ') : categoryNames[item.cat] || 'From the archive';
    title.textContent = item.title;
    infoButton.textContent = viewer.mode === 'case' ? 'Project details' : 'About this piece';
    const options = doc.createDocumentFragment();
    viewer.collections.forEach((collection, index) => {
      const option = make('option', '', `${collection.title} · ${collection.pages.length} ${collection.pages.length === 1 ? 'image' : 'pages'}`);
      option.value = String(index);
      options.append(option);
    });
    collectionSelect.replaceChildren(options);
    collectionControl.hidden = viewer.collections.length < 2;
    selectCollection(collectionIndex);
    fillDetails();
    details.scrollTop = 0;
  }

  function openViewer(mode, id, fromHistory = false, collectionIndex = 0) {
    const item = (mode === 'case' ? projectById : galleryById).get(id);
    if (!item || !collectionsFor(item, mode)[collectionIndex]?.pages.length) return false;
    if (!viewer) {
      returnFocus = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
    }
    viewer = { mode, item, collections: [], collectionIndex, pages: [], page: 0 };
    details.hidden = true;
    infoButton.setAttribute('aria-expanded', 'false');
    dialog.classList.remove('is-details-open');
    updateEntry(item, collectionIndex);
    lockBody();
    if (!dialog.open) dialog.showModal();
    if (!fromHistory) saveViewer();
    close.focus({ preventScroll: true });
    return true;
  }

  function finishClose(updateHistory = true) {
    if (!viewer && !dialog.open) return;
    viewer = null;
    image.onload = null;
    image.onerror = null;
    image.removeAttribute('src');
    if (dialog.open) dialog.close();
    unlockBody();
    if (updateHistory && history.state?.ngViewer) {
      // Consume only entries opened here. A shared link has no in-page parent.
      if (history.state.ngViewerPushed && history.length > 1) history.back();
      else setViewerRoute(null, true);
    }
    const target = returnFocus;
    returnFocus = null;
    if (target?.isConnected) target.focus({ preventScroll: true });
  }

  function move(direction) {
    if (!viewer) return;
    const targetPage = viewer.page + direction;
    if (targetPage >= 0 && targetPage < viewer.pages.length) {
      viewer.page = targetPage;
      renderFrame();
      return;
    }
    // Page arrows and swipes stay inside the opened collection. Other decks
    // are selected explicitly, never presented as the next slide of this one.
  }

  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  select.addEventListener('change', () => {
    if (!viewer) return;
    viewer.page = Number(select.value);
    renderFrame();
  });
  collectionSelect.addEventListener('change', () => {
    selectCollection(Number(collectionSelect.value));
    saveViewer(true);
  });
  infoButton.addEventListener('click', () => {
    const expanded = infoButton.getAttribute('aria-expanded') !== 'true';
    infoButton.setAttribute('aria-expanded', String(expanded));
    details.hidden = !expanded;
    dialog.classList.toggle('is-details-open', expanded);
  });
  close.addEventListener('click', () => finishClose());
  dialog.addEventListener('cancel', event => { event.preventDefault(); finishClose(); });
  // A native close event is queued. Do not let an older event close a viewer
  // that has already reopened through a new hash or launcher.
  dialog.addEventListener('close', () => { if (viewer && !dialog.open) finishClose(); });
  dialog.addEventListener('keydown', event => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return;
    if (event.key === 'ArrowLeft') { event.preventDefault(); move(-1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); move(1); }
  });
  media.addEventListener('touchstart', event => {
    touchStart = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
  }, { passive: true });
  media.addEventListener('touchend', event => {
    if (!touchStart || !event.changedTouches.length) return;
    const dx = event.changedTouches[0].clientX - touchStart.x;
    const dy = event.changedTouches[0].clientY - touchStart.y;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) move(dx < 0 ? 1 : -1);
    touchStart = null;
  }, { passive: true });

  doc.addEventListener('click', event => {
    const galleryTrigger = event.target.closest('[data-open-gallery]');
    const caseTrigger = event.target.closest('[data-open-case]');
    if (galleryTrigger) {
      event.preventDefault();
      openViewer('gallery', galleryTrigger.dataset.openGallery);
    } else if (caseTrigger) {
      event.preventDefault();
      openViewer('case', caseTrigger.dataset.openCase);
    }
  });

  function readRoute() {
    // Accept previously shared links, then use the clean URL for this entry too.
    const route = location.hash || history.state?.ngViewer || '';
    if (/^#(g|case)\//.test(location.hash)) setViewerRoute(route, true);
    const match = route.match(/^#(g|case)\/([^/]+)(?:\/(\d+))?$/);
    if (match) {
      let id;
      try { id = decodeURIComponent(match[2]); }
      catch {
        if (viewer) finishClose(false);
        return;
      }
      const mode = match[1] === 'case' ? 'case' : 'gallery';
      const collectionIndex = match[3] ? Number(match[3]) - 1 : 0;
      if (mode !== 'case' && match[3]) { if (viewer) finishClose(false); return; }
      if (viewer?.mode === mode && viewer.item.id === id && viewer.collectionIndex === collectionIndex) return;
      // Invalid deep links must not leave a different piece open under this URL.
      if (!openViewer(mode, id, true, collectionIndex) && viewer) finishClose(false);
    } else {
      if (viewer) finishClose(false);
    }
  }
  window.addEventListener('hashchange', readRoute);
  window.addEventListener('popstate', readRoute);
  window.NGPortfolio = {
    openGallery: id => openViewer('gallery', id),
    openCase: id => openViewer('case', id),
    close: () => finishClose(),
    filter: selectCategory
  };
  readRoute();
})();
