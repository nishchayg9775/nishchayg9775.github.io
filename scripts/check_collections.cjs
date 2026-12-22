/* Content regression checks: loading an image is not proof it belongs to a deck.
   Run with node scripts/check_collections.cjs. No npm dependencies required.
   Update the reviewed collection contract below only after checking source art. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const publishedImports = require('./gallery-imports.json');
const ROOT = path.resolve(__dirname, '..');

const DECK_COUNTS = {
  'decks-oman-deck': 44,
  'decks-payomatix-brand-guide-2': 43,
  'decks-payomatix': 19,
  'decks-payomatix-baas-deck-compressed': 15,
  'decks-transforming-fintech-partnerships-beyond-payments-1': 10,
};
const CASE_CONTRACTS = {
  decks: {
    first: 'decks-transforming-fintech-partnerships-beyond-payments-1',
    members: Object.keys(DECK_COUNTS), frames: 131, firstFrames: 10,
  },
  posterlab: {
    first: 'carousels-all-in-bold-sports-action-poster-series',
    members: ['carousels-all-in-bold-sports-action-poster-series',
      'new-work-apple-poster-2', 'new-work-nike-shoe-poster3x', 'new-work-crocs-poster3x'],
    frames: 11, firstFrames: 8,
  },
  mygov: {
    first: 'carousels-mygov-narishakti',
    members: ['carousels-mygov-narishakti', 'carousels-mygov-12-saal', 'carousels-mygov-12-saal-ii'],
    frames: 32, firstFrames: 8,
  },
  juspay: { first: 'carousels-juspay', members: ['carousels-juspay'], frames: 9, firstFrames: 9 },
  engine: {
    first: 'carousels-satoshi-nakamoto-case-study',
    members: ['carousels-satoshi-nakamoto-case-study', 'carousels-nvidia-case-study',
      'carousels-blinkit-vc-zepto-case-study', 'carousels-magicpin-case-study', 'carousels-wagh-bakri-case-study'],
    frames: 35, firstFrames: 9,
  },
  solarux: { first: 'carousels-solarux-ad-posters', members: ['carousels-solarux-ad-posters'], frames: 8, firstFrames: 8 },
  personal: { first: 'carousels-personal-branding-posts', members: ['carousels-personal-branding-posts'], frames: 5, firstFrames: 5 },
};

function loadRuntimeData(root = ROOT) {
  const context = vm.createContext({ window: {} });
  for (const name of ['gallery-data.js', 'data.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, 'js', name), 'utf8'), context,
      { filename: name, timeout: 1000 });
  }
  return { items: context.window.NG_GALLERY?.items, projects: context.window.NG_DATA?.projects };
}

function imageDimensions(bytes) {
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  }
  if (bytes.length >= 10 && /^GIF8[79]a$/.test(bytes.toString('ascii', 0, 6))) {
    return [bytes.readUInt16LE(6), bytes.readUInt16LE(8)];
  }
  if (bytes.length >= 21 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
    const type = bytes.toString('ascii', 12, 16);
    if (type === 'VP8X' && bytes.length >= 30) return [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
    if (type === 'VP8 ' && bytes.length >= 30) return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
    if (type === 'VP8L' && bytes.length >= 25) {
      const bits = bytes.readUInt32LE(21);
      return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
    }
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    const startOfFrame = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
    let offset = 2;
    while (offset + 8 < bytes.length) {
      if (bytes[offset++] !== 0xff) continue;
      while (bytes[offset] === 0xff) offset++;
      const marker = bytes[offset++];
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0x01 || marker >= 0xd0 && marker <= 0xd8) continue;
      const size = bytes.readUInt16BE(offset);
      if (size < 2 || offset + size > bytes.length) break;
      if (startOfFrame.has(marker)) return [bytes.readUInt16BE(offset + 5), bytes.readUInt16BE(offset + 3)];
      offset += size;
    }
  }
  throw new Error('unsupported or invalid raster header');
}

function audit({ items, projects }, root = ROOT) {
  const errors = [];
  const check = (condition, message) => { if (!condition) errors.push(message); };
  if (!Array.isArray(items) || !Array.isArray(projects)) return { errors: ['Gallery items and projects must be arrays.'] };
  const itemById = new Map();
  const projectById = new Map();
  const assetCache = new Map();
  const framesFor = item => Array.isArray(item?.pages) && item.pages.length ? item.pages : item?.cover ? [item.cover] : [];

  function asset(tuple, owner) {
    if (!Array.isArray(tuple) || tuple.length !== 3 || typeof tuple[0] !== 'string' ||
        !Number.isInteger(tuple[1]) || tuple[1] <= 0 || !Number.isInteger(tuple[2]) || tuple[2] <= 0) {
      errors.push(`${owner}: expected [local image path, positive width, positive height].`);
      return null;
    }
    const [src, width, height] = tuple;
    if (!/^assets\//.test(src) || src.split('/').some(part => !part || part === '.' || part === '..') || /[?#\\]/.test(src)) {
      errors.push(`${owner}: unsafe/nonlocal image path ${src}.`);
      return null;
    }
    if (!assetCache.has(src)) {
      try {
        let directory = root;
        for (const part of src.split('/')) {
          if (!fs.readdirSync(directory).includes(part)) throw new Error('missing path or incorrect case');
          directory = path.join(directory, part);
        }
        const bytes = fs.readFileSync(directory);
        assetCache.set(src, { dimensions: imageDimensions(bytes), hash: createHash('sha256').update(bytes).digest('hex') });
      } catch (error) {
        errors.push(`${owner}: ${src}: ${error.message}.`);
        assetCache.set(src, null);
      }
    }
    const result = assetCache.get(src);
    if (result) check(result.dimensions[0] === width && result.dimensions[1] === height,
      `${owner}: ${src} declares ${width}×${height}, actual ${result.dimensions.join('×')}.`);
    return result;
  }

  for (const item of items) {
    check(typeof item?.id === 'string' && !!item.id, 'Archive item has no ID.');
    check(!itemById.has(item.id), `Duplicate archive ID: ${item.id}.`);
    itemById.set(item.id, item);
    const frames = framesFor(item);
    check(frames.length > 0, `${item.id}: no artwork.`);
    asset(item.cover, `${item.id} cover`);
    if (item.thumb) asset(item.thumb, `${item.id} thumbnail`);
    for (const preview of item.previews || []) asset(preview, `${item.id} preview`);
    let previousNumber = 0, previousHash;
    const seenPaths = new Set();
    for (const [index, frame] of frames.entries()) {
      const record = asset(frame, `${item.id} frame ${index + 1}`);
      const src = frame?.[0];
      check(!seenPaths.has(src), `${item.id}: repeated image path ${src}.`);
      seenPaths.add(src);
      if (frames.length > 1) {
        const expectedFolder = `assets/gallery/${item.id}/`;
        check(typeof src === 'string' && src.startsWith(expectedFolder), `${item.id}: foreign collection page ${src}.`);
        const match = typeof src === 'string' && src.match(/\/p(\d+)\.jpg$/);
        const pageNumber = match ? Number(match[1]) : 0;
        check(pageNumber > previousNumber, `${item.id}: source page order is not increasing at ${src}.`);
        // Removed duplicate source exports may leave a deliberate numeric gap.
        previousNumber = pageNumber;
        check(!record || !previousHash || record.hash !== previousHash,
          `${item.id}: exact duplicate adjacent pages ${index} and ${index + 1}.`);
        previousHash = record?.hash;
      }
    }
    check(JSON.stringify(item.cover) === JSON.stringify(frames[0]), `${item.id}: cover must be its first source frame.`);
    if (item.cat === 'decks' || item.cat === 'carousels') {
      check(frames.length > 1, `${item.id}: deck/carousel has no multipage sequence.`);
      check(frames[0]?.[0] === `assets/gallery/${item.id}/p01.jpg`, `${item.id}: canonical sequence must begin at p01.`);
    }
  }

  let groups = 0;
  for (const project of projects) {
    check(typeof project?.id === 'string' && !!project.id, 'Project has no ID.');
    check(!projectById.has(project.id), `Duplicate project ID: ${project.id}.`);
    projectById.set(project.id, project);
    for (const field of ['card', 'hero']) {
      const frame = project[field];
      if (frame) asset([frame.img, frame.w, frame.h], `${project.id} ${field}`);
    }
    for (const frame of project.gallery || []) asset([frame.src, frame.w, frame.h], `${project.id} legacy gallery`);
    if (!project.collections) {
      check(project.gallery?.length > 0, `${project.id}: no curated frames or collections.`);
      check(project.gallery?.[0]?.src === project.card?.img, `${project.id}: curated gallery must open on the clicked card image.`);
      let previousHash;
      for (const frame of project.gallery || []) {
        const hash = assetCache.get(frame.src)?.hash;
        check(!hash || !previousHash || hash !== previousHash, `${project.id}: exact duplicate adjacent curated frames.`);
        previousHash = hash;
      }
      continue;
    }
    check(Array.isArray(project.collections) && project.collections.length > 0, `${project.id}: collections cannot be empty.`);
    if (!Array.isArray(project.collections)) continue;
    const titles = new Set(), ids = new Set();
    for (const [index, group] of project.collections.entries()) {
      groups++;
      const title = typeof group?.title === 'string' ? group.title.trim() : '';
      check(!!title, `${project.id} collection ${index + 1}: title is empty.`);
      check(!titles.has(title.toLowerCase()), `${project.id}: ambiguous duplicate collection title ${title}.`);
      titles.add(title.toLowerCase());
      check(Array.isArray(group?.items) && group.items.length > 0, `${project.id}/${title}: collection has no items.`);
      if (!Array.isArray(group?.items)) continue;
      let hasMultipage = false;
      for (const id of group.items) {
        check(typeof id === 'string' && itemById.has(id), `${project.id}/${title}: unknown archive ID ${id}.`);
        check(!ids.has(id), `${project.id}: archive ID repeated across collections: ${id}.`);
        ids.add(id);
        if (framesFor(itemById.get(id)).length > 1) hasMultipage = true;
      }
      check(!hasMultipage || group.items.length === 1,
        `${project.id}/${title}: multipage source sets must have separate collections, not be mixed together.`);
    }
    const opening = itemById.get(project.collections[0]?.items?.[0]);
    check(project.card?.img === opening?.cover?.[0], `${project.id}: card must match the first canonical collection cover.`);
  }

  for (const [id, count] of Object.entries(DECK_COUNTS)) {
    check(framesFor(itemById.get(id)).length === count, `${id}: reviewed deck must contain ${count} pages.`);
  }
  check(items.filter(item => item.cat === 'decks').length === 5, 'Expected the five reviewed decks.');
  check(items.filter(item => item.cat === 'carousels').length === 17, 'Expected the seventeen reviewed carousels.');
  check(framesFor(itemById.get('carousels-mygov-12-saal-ii')).length === 14,
    'MyGov II must contain 14 unique pages after removing the duplicate source export.');
  const univestItems = publishedImports.items.filter(item => item.cat === 'univest');
  const univestOrder = univestItems.map(item => item.id);
  const univestStory = projectById.get('univest');
  check(univestOrder.length === 19 &&
    univestStory?.collections?.length === 1 &&
    univestStory.collections[0].items?.join('|') === univestOrder.join('|'),
    'Univest must show all 19 Behance creatives in one collection in source order.');
  for (const item of univestItems) {
    const published = itemById.get(item.id);
    check(published?.cat === item.cat &&
      JSON.stringify(published.cover) === JSON.stringify(item.cover) &&
      JSON.stringify(published.thumb) === JSON.stringify(item.thumb),
      `${item.id}: deployed artwork does not match the Behance import.`);
  }
  for (const [id, expected] of Object.entries(CASE_CONTRACTS)) {
    const project = projectById.get(id);
    const collections = Array.isArray(project?.collections) ? project.collections : [];
    const firstIds = collections[0]?.items || [];
    check(firstIds.length === 1 && firstIds[0] === expected.first,
      `${id}: first collection must be ${expected.first}.`);
    const ids = collections.flatMap(group => Array.isArray(group.items) ? group.items : []);
    const sameMembers = ids.length === expected.members.length && [...ids].sort().join('|') === [...expected.members].sort().join('|');
    check(sameMembers, `${id}: collection membership differs from reviewed content.`);
    const total = ids.reduce((sum, itemId) => sum + framesFor(itemById.get(itemId)).length, 0);
    check(total === expected.frames, `${id}: expected ${expected.frames} complete frames, found ${total}.`);
    check(firstIds.reduce((sum, itemId) => sum + framesFor(itemById.get(itemId)).length, 0) === expected.firstFrames,
      `${id}: opening collection must contain ${expected.firstFrames} complete frames.`);
  }
  return { errors, archiveItems: items.length, multipageSets: items.filter(item => framesFor(item).length > 1).length,
    projects: projects.length, groups, checkedAssets: assetCache.size };
}

if (require.main === module) {
  try {
    const result = audit(loadRuntimeData());
    if (result.errors.length) {
      console.error(`FAIL: ${result.errors.length} collection/content problems:`);
      result.errors.slice(0, 40).forEach(error => console.error(`  - ${error}`));
      if (result.errors.length > 40) console.error(`  ... and ${result.errors.length - 40} more`);
      process.exitCode = 1;
    } else {
      console.log(`OK: ${result.archiveItems} archive items, ${result.multipageSets} multipage sets, ${result.projects} stories, ${result.groups} explicit collections and ${result.checkedAssets} image dimensions/content references checked`);
    }
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { audit, loadRuntimeData };
