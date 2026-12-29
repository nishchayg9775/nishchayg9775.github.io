/* Nishchay Gupta / light blue portfolio. Original content, a new point of view. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const P = window.NG_PROFILE || {};
  const gallery = window.NG_GALLERY?.items || [];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const put = (selector, html) => { const el=$(selector); if(el) el.innerHTML=html; };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let userPaused=false;
  try { userPaused=localStorage.getItem('ng-motion-paused')==='true'; } catch {}

  put('#stats-row', (P.stats || []).map(s=>`<div><dt>${esc(s.value)}${esc(s.suffix)}</dt><dd>${esc(s.label)}</dd></div>`).join(''));
  const chapterIcons = {
    origin: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    now: 'M3 18l7-7 4 4 7-9m-7 0h7v7',
    method: 'M4 6h6m4 0h6M4 18h10m4 0h2M14 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0m4 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0'
  };
  put('#about-chapters',(P.about?.chapters||[]).map(c=>`
    <article class="about-chapter">
      <h3><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${chapterIcons[c.id]}"/></svg>${esc(c.title)}</h3>
      <p>${esc(c.description)}</p>
    </article>`).join(''));

  // Compare the three production counts on a common scale.
  const milestones=(P.experience||[]).filter(job=>job.stats?.length);
  const maxCount=Math.max(...milestones.map(job=>parseInt(job.stats[0].value,10)));
  put('#about-numbers',milestones.map(job=>{
    const {value,label}=job.stats[0];
    const percent=100*parseInt(value,10)/maxCount;
    return `<div><dt>${esc(job.company)}</dt><dd><span class="sr-only">${esc(value)}</span><strong aria-hidden="true">${esc(value)}</strong>
      <span class="about-meter" aria-hidden="true" style="--fill:${percent}%"></span>
      ${esc(label)}</dd></div>`;
  }).join(''));

  put('#skills-list',(P.skills||[]).map(s=>`<div class="skill-group"><h3>${esc(s.title)}</h3><p>${(s.items||[]).map(esc).join('<br>')}</p></div>`).join(''));
  put('#process-grid',(P.process||[]).map((s,i)=>`<article class="process-card" data-reveal><span>${String(i+1).padStart(2,'0')}</span><h3>${esc(s.title)}</h3><p>${esc(s.description)}</p><small>${esc(s.output)}</small></article>`).join(''));
  put('#experience-list',(P.experience||[]).map(e=>`<article class="experience-row" data-reveal><p class="experience-period">${esc(e.period)}</p><div class="experience-role"><h3>${esc(e.role)}</h3><p>${esc(e.company)}</p><small>${esc(e.location)}</small></div><div class="experience-detail"><p>${esc(e.description)}</p><div class="experience-stats">${(e.stats||[]).map(s=>`<div><strong>${esc(s.value)}</strong><span>${esc(s.label)}</span></div>`).join('')}</div></div></article>`).join(''));
  put('#education-list',(P.education||[]).map(s=>`<p>${esc(s)}</p>`).join(''));
  put('#testimonials-grid',(P.testimonials||[]).map(q=>`<figure class="quote-card" data-reveal><span class="quote-mark" aria-hidden="true">“</span><blockquote>${esc(q.quote)}</blockquote><cite>${esc(q.name)}</cite><p>${esc(q.role)}</p></figure>`).join(''));
  put('#clients-list',(P.clients||[]).map(c=>`<span class="client-name">${esc(c)}</span>`).join(''));
  $$('[data-year]').forEach(el=>el.textContent=new Date().getFullYear());

  // Place highlights within the original columns so new art never shifts the
  // older pieces into another column or behind a mobile breakpoint.
  const collage = (P.collage || gallery).slice(0, 16);
  const phoneArchive = matchMedia('(max-width: 600px)');
  const tabletArchive = matchMedia('(max-width: 800px)');
  const archiveInserts = P.collageInserts || [];
  const columns = Array.from({ length: 4 }, () => []);
  function insertionAnchor({ after, wideAfter }) {
    const visibleColumns = phoneArchive.matches ? 2 : tabletArchive.matches ? 3 : columns.length;
    const wideIndex = wideAfter ? collage.findIndex(item => item?.id === wideAfter) : -1;
    return wideIndex >= 0 && wideIndex % columns.length < visibleColumns ? wideAfter : after;
  }
  const inserts = new Map(archiveInserts.map(insert => [
    insertionAnchor(insert), gallery.find(item => item.id === insert.id)
  ]));
  function collageCard(item, isInsert = false) {
    const [src, width, height] = item.cover;
    return `<button type="button" class="collage-piece"${isInsert ? ' data-collage-insert' : ''} data-open-gallery="${esc(item.id)}" aria-label="Open ${esc(item.title)}">
      <img src="${esc(src)}" width="${width}" height="${height}" alt="${esc(item.title)}" loading="lazy" decoding="async">
      <span class="collage-label">${esc(item.title)} ↗</span>
    </button>`;
  }
  collage.forEach((item, index) => {
    // Skip empty slots without shifting the next artwork to another column.
    if (!item) return;
    const column = columns[index % columns.length];
    column.push(collageCard(item));
    const insert = inserts.get(item.id);
    if (insert) column.push(collageCard(insert, true));
  });
  put('#archive-collage', columns.map((cards, col) =>
    `<div class="collage-column" data-collage-column="${col}">${cards.join('')}</div>`
  ).join(''));
  function placeArchiveInserts() {
    const cards = new Map($$('#archive-collage .collage-piece').map(card => [card.dataset.openGallery, card]));
    for (const insert of archiveInserts) {
      if (!insert.wideAfter) continue;
      const card = cards.get(insert.id);
      const target = cards.get(insertionAnchor(insert));
      if (!card || !target) continue;

      const cardSlot = card.closest('.collage-item-shell') || card;
      const targetSlot = target.closest('.collage-item-shell') || target;
      const next = targetSlot.nextElementSibling;
      const anchor = next?.classList.contains('archive-ornament') ? next : targetSlot;
      if (anchor.nextElementSibling === cardSlot) continue;
      const hadFocus = document.activeElement === card;
      anchor.after(cardSlot);
      if (hadFocus) card.focus({ preventScroll: true });
    }
    scheduleRefresh();
  }
  phoneArchive.addEventListener('change', placeArchiveInserts);
  tabletArchive.addEventListener('change', placeArchiveInserts);

  const toolPositions=[[4,5,-12],[29,5,9],[54,8,-8],[20,35,13],[48,35,-10],[77,38,12],[3,65,-7],[35,67,15],[65,65,-14],[79,6,10]];
  const toolColors=[['#EAF3FF','#2457EB'],['#FFF3E7','#2457EB'],['#F6F7FC','#2457EB'],['#E8F6ED','#2457EB'],['#F2F4F8','#2457EB'],['#FFF1F0','#2457EB'],['#E8F5F0','#2457EB'],['#EDF7FF','#2457EB'],['#FAF1E8','#2457EB'],['#ECF4FF','#2457EB']];
  const toolLogos={'Adobe Photoshop':'assets/tools/photoshop.svg','Adobe Illustrator':'assets/tools/illustrator.svg','Figma':'assets/tools/figma.svg','CorelDRAW':'assets/tools/coreldraw.svg','Midjourney':'assets/tools/midjourney.svg','Adobe Firefly':'assets/tools/firefly.png','ChatGPT':'assets/tools/chatgpt.svg','Canva':'assets/tools/canva.svg','Claude':'assets/tools/claude.svg','Meta':'assets/tools/meta.svg'};
  const tools=P.tools||[{name:'Adobe Photoshop',short:'Ps'},{name:'Adobe Illustrator',short:'Ai'},{name:'Figma',short:'Fg'},{name:'CorelDRAW',short:'Cd'},{name:'Midjourney',short:'Mj'},{name:'Adobe Firefly',short:'Fi'},{name:'ChatGPT',short:'GPT'},{name:'Canva',short:'Ca'},{name:'Claude',short:'Cl'},{name:'Meta',short:'M'}];
  put('#tool-stage',tools.map((t,i)=>{const [x,y,r]=toolPositions[i%toolPositions.length], [bg,ink]=toolColors[i%toolColors.length];return `<button type="button" class="tool-card" style="--x:${x}%;--y:${y}%;--r:${r}deg;--tool-bg:${bg};--tool-ink:${ink}" aria-label="${esc(t.name)}. Drag to move, or use arrow keys." data-tool="${i}"><span class="tool-symbol"><img class="tool-logo" src="${esc(toolLogos[t.name])}" width="96" height="96" alt="" draggable="false" decoding="async"></span><span class="tool-label">${esc(t.name)}</span></button>`;}).join(''));
  const decks=gallery.filter(g=>g.cat==='decks');
  put('#deck-grid',decks.map(g=>`<button type="button" class="deck-item" data-open-gallery="${esc(g.id)}"><img src="${esc((g.thumb||g.cover)[0])}" width="${g.cover[1]}" height="${g.cover[2]}" alt="${esc(g.title)} cover" loading="lazy"><h3>${esc(g.title)}</h3><p>${g.pages?.length||1} pages · Open deck ↗</p></button>`).join(''));
  put('#deck-fan',decks.slice(0,4).map((g,i)=>`<button type="button" class="deck-frame" style="--r:${[-11,-4,5,12][i]}deg" data-open-gallery="${esc(g.id)}" aria-label="Explore ${esc(g.title)}"><img src="${esc(g.cover[0])}" width="${g.cover[1]}" height="${g.cover[2]}" alt="${esc(g.title)}" loading="lazy"><span>${esc(g.title)} · ${g.pages?.length||1} pages</span></button>`).join(''));
  let refreshTimer;
  function scheduleRefresh(){clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>window.ScrollTrigger?.refresh(),150);}
  $('#more-stories')?.addEventListener('click', event => {
    const remaining = $$('#case-grid .case-card[hidden]');
    remaining.forEach(card => { card.hidden = false; });
    event.currentTarget.hidden = true;
    remaining[0]?.querySelector('.case-button')?.focus();
    scheduleRefresh();
  });

  function selectWork(name,{focus=false,scroll=false}={}){
    const tabs=$$('[data-work-tab]');const selected=tabs.find(t=>t.dataset.workTab===name);if(!selected)return;
    tabs.forEach(t=>{const active=t===selected;t.setAttribute('aria-selected',String(active));t.tabIndex=active?0:-1;document.getElementById(t.getAttribute('aria-controls')).hidden=!active;});
    if(focus)selected.focus();
    if(scroll)document.getElementById(selected.getAttribute('aria-controls')).scrollIntoView({behavior:'instant',block:'start'});
    scheduleRefresh();
  }
  // Keep the archive action above moving cards while the title stays behind them.
  const archiveAction=$('.archive-sticky .archive-explore');
  if(archiveAction){
    const placeholder=document.createElement('span');
    placeholder.className='archive-explore-placeholder';
    placeholder.setAttribute('aria-hidden','true');
    placeholder.innerHTML=archiveAction.innerHTML;
    archiveAction.replaceWith(placeholder);
    archiveAction.classList.add('archive-explore-floating');
    $('.archive-sticky').after(archiveAction);
    let actionFrame;
    const positionAction=()=>{
      actionFrame=0;
      const r=placeholder.getBoundingClientRect();
      const section=$('#archive').getBoundingClientRect();
      const visible=r.bottom>0&&r.top<innerHeight&&section.bottom>r.top&&section.top<r.bottom;
      archiveAction.style.opacity=visible?'1':'0';
      archiveAction.style.pointerEvents=visible?'auto':'none';
      if(visible){archiveAction.style.left=`${r.left}px`;archiveAction.style.top=`${r.top}px`;}
    };
    const scheduleAction=()=>{if(!actionFrame)actionFrame=requestAnimationFrame(positionAction);};
    window.addEventListener('scroll',scheduleAction,{passive:true});
    window.addEventListener('resize',scheduleAction,{passive:true});
    window.addEventListener('load',scheduleAction,{once:true});
    archiveAction.addEventListener('focus',()=>{
      if(archiveAction.style.opacity==='0') placeholder.scrollIntoView({block:'center'});
      scheduleAction();
    });
    document.fonts?.ready.then(scheduleAction);
    new ResizeObserver(scheduleAction).observe($('.archive-sticky'));
    scheduleAction();
  }
  $$('[data-work-tab]').forEach(tab=>{
    tab.addEventListener('click',()=>selectWork(tab.dataset.workTab));
    tab.addEventListener('keydown',e=>{const tabs=$$('[data-work-tab]'),i=tabs.indexOf(tab);let target;if(e.key==='ArrowRight')target=(i+1)%tabs.length;else if(e.key==='ArrowLeft')target=(i+tabs.length-1)%tabs.length;else if(e.key==='Home')target=0;else if(e.key==='End')target=tabs.length-1;else return;e.preventDefault();selectWork(tabs[target].dataset.workTab,{focus:true});});
  });
  $$('[data-show-archive]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();closeMenu();selectWork('gallery',{scroll:true});$('#gallery').focus({preventScroll:true});history.replaceState(null,'','#gallery');}));
  if(location.hash==='#gallery')selectWork('gallery');
  window.addEventListener('hashchange',()=>{if(location.hash==='#gallery')selectWork('gallery',{scroll:true});});
  document.addEventListener('ng:gallery-render',scheduleRefresh);

  const menuButton=$('.menu-toggle'),menu=$('#mobile-menu');let menuLastFocus;
  function closeMenu(){if(menu.hidden)return;menu.hidden=true;document.body.classList.remove('menu-open');menuButton.setAttribute('aria-expanded','false');menuButton.setAttribute('aria-label','Open navigation');}
  menuButton.addEventListener('click',()=>{const open=menu.hidden;if(open){menuLastFocus=document.activeElement;menu.hidden=false;document.body.classList.add('menu-open');menuButton.setAttribute('aria-expanded','true');menuButton.setAttribute('aria-label','Close navigation');menu.querySelector('a').focus();}else{closeMenu();menuButton.focus();}});
  menu.addEventListener('click',e=>{const a=e.target.closest('a');if(!a)return;closeMenu();if(a.hasAttribute('data-show-archive'))return;const target=document.getElementById(a.hash.slice(1));if(target){if(!target.hasAttribute('tabindex'))target.tabIndex=-1;target.focus({preventScroll:true});}});
  document.addEventListener('keydown',e=>{if(menu.hidden)return;if(e.key==='Escape'){closeMenu();(menuLastFocus||menuButton).focus();}if(e.key==='Tab'){const links=[...menu.querySelectorAll('a')],first=links[0],last=links.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();menuButton.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();menuButton.focus();}else if(document.activeElement===menuButton){e.preventDefault();(e.shiftKey?last:first).focus();}}});
  matchMedia('(min-width:601px)').addEventListener('change',e=>{if(e.matches)closeMenu();});

  $('#copy-email')?.addEventListener('click',async()=>{
    const email=P.email||'nishchayg9675@gmail.com';const status=$('#copy-status');
    try{if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');await navigator.clipboard.writeText(email);status.textContent='Email copied. Talk soon!';}
    catch{status.textContent=`Copy this address: ${email}`;}
    clearTimeout(window.ngCopyTimer);window.ngCopyTimer=setTimeout(()=>status.textContent='',5500);
  });

  function motionEnabled(){return !reduced.matches&&!userPaused;}
  function initMotion(){
    const enabled=motionEnabled();
    document.documentElement.classList.toggle('motion-paused',!enabled);
    const toggle=$('#motion-toggle');
    toggle.setAttribute('aria-pressed',String(!enabled));
    toggle.disabled=reduced.matches;
    toggle.title=reduced.matches?'Motion is off to follow your system setting.':'';
    toggle.innerHTML=`Motion ${enabled?'on':'off'}${reduced.matches?' (system setting)':''} <span aria-hidden="true">${enabled?'◉':'○'}</span>`;
    window.dispatchEvent(new CustomEvent('ng:motion-preference',{detail:{enabled}}));
  }
  $('#motion-toggle')?.addEventListener('click',()=>{userPaused=motionEnabled();try{localStorage.setItem('ng-motion-paused',String(userPaused));}catch{}initMotion();});
  reduced.addEventListener('change',initMotion);
  initMotion();
  document.fonts?.ready.then(scheduleRefresh);window.addEventListener('load',scheduleRefresh,{once:true});
  // Keep one service open, including in browsers without grouped details.
  const services = $$('.service-card');
  services.forEach(card => {
    const summary = card.querySelector('summary');
    const updateState = () => summary.setAttribute('aria-disabled', String(card.open));
    updateState();
    card.addEventListener('toggle', updateState);
    card.addEventListener('transitionend', event => {
      if (event.propertyName === 'height') scheduleRefresh();
    });
    summary.addEventListener('click', event => {
      event.preventDefault();
      if (card.open) return;
      services.forEach(item => { item.open = item === card; });
    });
  });
  $$('details').forEach(d=>d.addEventListener('toggle',scheduleRefresh));

})();
