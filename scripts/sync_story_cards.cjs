/* Generate crawlable portfolio cards from the same source as the viewer. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const indexPath = path.join(root, 'index.html');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'js/data.js'), 'utf8'), context);

const { projects } = context.window.NG_DATA;
const featured = ['univest', 'parachute', 'payomatix', 'mygov', 'juspay', 'decks'];
const byId = new Map(projects.map(project => [project.id, project]));
const sorted = [
  ...featured.map(id => byId.get(id)),
  ...projects.filter(project => !featured.includes(project.id))
];
const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = value => String(value).replace(/[&<>"']/g, character => escapes[character]);

const cards = sorted.map((project, index) => {
  const { id, title, client, categoryLabel, year, card, sub } = project;
  const image = escape(card.img);
  const hidden = index >= featured.length ? ' hidden' : '';
  return `        <article class="case-card"${hidden}>
          <a class="case-button" href="${image}" data-open-case="${escape(id)}" aria-label="View ${escape(title)}" aria-haspopup="dialog">
            <div class="case-image"><img src="${image}" width="${card.w}" height="${card.h}" alt="${escape(card.alt || title)}" loading="lazy" decoding="async"><span class="case-arrow" aria-hidden="true">↗</span></div>
            <div class="case-meta"><span>${escape(client)}</span><span>${escape(categoryLabel)} / ${escape(year)}</span></div>
            <h3>${escape(title)}</h3>
          </a>
          <p class="case-sub">${escape(sub)}</p>
        </article>`;
});

const html = fs.readFileSync(indexPath, 'utf8');
const cardRegion = /<!-- story-cards:start -->[\s\S]*?<!-- story-cards:end -->/;
if (!cardRegion.test(html)) throw new Error('The story card markers are missing from index.html.');
const generated = html
  .replace(cardRegion, () => `<!-- story-cards:start -->\n${cards.join('\n')}\n        <!-- story-cards:end -->`)
  .replace(/(id="tab-stories"[^>]*>Selected stories <span>)\d+(<\/span>)/, (_, start, end) => start + projects.length + end)
  .replace(/(id="more-stories"[^>]*>View all )\d+( stories)/, (_, start, end) => start + projects.length + end);

if (process.argv.includes('--check')) {
  if (html !== generated) {
    console.error('Story cards are out of sync. Run npm run build:stories.');
    process.exitCode = 1;
  }
} else {
  fs.writeFileSync(indexPath, generated);
}
