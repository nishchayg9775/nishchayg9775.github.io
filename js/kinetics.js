/* Reference interaction timings; isolated from scroll-driven flight transforms. */
(() => {
  'use strict';
  const root = document.documentElement;
  const fine = matchMedia('(min-width:801px) and (hover:hover) and (pointer:fine)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const drags = new Map();
  let requested = true;
  let enabled = false;
  let zIndex = 10;
  let cursorActive = false;
  let cursorHover = false;
  let quickX, quickY;
  const cursor = document.querySelector('.cursor-dot');
  const gsap = window.gsap;

  function prepareNavigation() {
    document.querySelectorAll('.nav-link').forEach(link => {
      if (link.querySelector('.kinetic-nav-clip')) return;
      const label = link.textContent.trim();
      const clip = document.createElement('span'); clip.className = 'kinetic-nav-clip';
      const primary = document.createElement('span'); primary.className = 'kinetic-nav-primary'; primary.textContent = label;
      const clone = document.createElement('span'); clone.className = 'kinetic-nav-clone'; clone.textContent = label; clone.setAttribute('aria-hidden', 'true');
      clip.append(primary, clone); link.replaceChildren(clip);
    });
    document.querySelectorAll('.button').forEach(button => {
      button.classList.add('kinetic-button');
      const icon = button.querySelector('.arrow') || [...button.children].find(e => /^[↗↘↖↙↑↓→←]$/.test(e.textContent.trim()));
      if (!icon || icon.classList.contains('kinetic-arrow')) return;
      const glyph = icon.textContent.trim(); icon.classList.add('kinetic-arrow'); icon.setAttribute('aria-hidden', 'true');
      const first = document.createElement('span'); first.className = 'kinetic-arrow-first'; first.textContent = glyph;
      const second = document.createElement('span'); second.className = 'kinetic-arrow-second'; second.textContent = glyph;
      icon.replaceChildren(first, second);
    });
  }

  function prepareTools() {
    document.querySelectorAll('.tool-card').forEach(card => {
      if (card.parentElement?.classList.contains('tool-flight')) return;
      const shell = document.createElement('div'); shell.className = 'tool-flight';
      shell.style.cssText = card.style.cssText;
      card.removeAttribute('style');
      card.replaceWith(shell); shell.append(card);
      card.addEventListener('keydown', event => {
        if (!gsap || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        gsap.killTweensOf(card);
        const x = Number(gsap.getProperty(card, 'x')) || 0;
        const y = Number(gsap.getProperty(card, 'y')) || 0;
        const bounds = toolBounds(card);
        const dx = event.key === 'ArrowLeft' ? -12 : event.key === 'ArrowRight' ? 12 : 0;
        const dy = event.key === 'ArrowUp' ? -12 : event.key === 'ArrowDown' ? 12 : 0;
        const position = { x:gsap.utils.clamp(bounds.minX,bounds.maxX,x+dx), y:gsap.utils.clamp(bounds.minY,bounds.maxY,y+dy) };
        if (enabled) gsap.to(card, { ...position, duration:.2, ease:'power3.out', onUpdate:()=>drags.get(card)?.update() });
        else { gsap.set(card, position); drags.get(card)?.update(); }
        shell.style.zIndex = String(++zIndex);
      });
    });
  }

  function toolBounds(card) {
    const stage = document.getElementById('tool-stage');
    const shell = card.parentElement;
    const w = card.offsetWidth, h = card.offsetHeight;
    // Keep the compact grid usable edge to edge. On a wide desk, allow
    // half a card of overhang on the sides, away from the reset control.
    const overhang = innerWidth > 800 ? w / 2 : 0;
    return {
      minX: -shell.offsetLeft - overhang,
      maxX: stage.clientWidth - shell.offsetLeft - w + overhang,
      minY: -shell.offsetTop,
      maxY: stage.clientHeight - shell.offsetTop - h
    };
  }

  function syncDrag() {
    if (!gsap || !window.Draggable) return;
    if (window.InertiaPlugin) gsap.registerPlugin(window.Draggable, window.InertiaPlugin);
    else gsap.registerPlugin(window.Draggable);
    document.querySelectorAll('.tool-card').forEach(card => {
      let drag = drags.get(card);
      if (!drag) {
        drag = Draggable.create(card, {
          type:'x,y', bounds:toolBounds(card), inertia:enabled && !!window.InertiaPlugin,
          dragResistance:.35, edgeResistance:.75, zIndexBoost:true,
          allowEventDefault:true, cursor:'grab', activeCursor:'grabbing',
          onPress(){ card.parentElement.style.zIndex=String(++zIndex); card.classList.add('is-dragging'); },
          onRelease(){ card.classList.remove('is-dragging'); },
          onDragEnd(){ card.classList.remove('is-dragging'); }
        })[0]; drags.set(card,drag);
      }
      if (!drag) return;
      drag.applyBounds(toolBounds(card));
      drag.vars.inertia = enabled && !!window.InertiaPlugin;
      if (!enabled) drag.tween?.kill();
      drag.enable();
    });
  }

  function resetTools() {
    document.querySelectorAll('.tool-card').forEach(card => {
      drags.get(card)?.tween?.kill();
      if (!gsap) {card.style.transform='';return;}
      gsap.killTweensOf(card);
      if (enabled && fine.matches) gsap.to(card, {x:0,y:0,duration:.7,ease:'expo.out',onUpdate:()=>drags.get(card)?.update()});
      else {gsap.set(card,{x:0,y:0});drags.get(card)?.update();}
    });
  }

  function syncEnabled() {
    enabled=requested&&!reduced.matches&&!root.classList.contains('motion-paused');
    root.classList.toggle('kinetics-off',!enabled);
    if (!enabled) {
      // A preference change must stop already-running reset/key animations too.
      document.querySelectorAll('.tool-card').forEach(card=>gsap?.killTweensOf(card));
      quickX?.tween.pause();quickY?.tween.pause();
      if (cursor) {cursor.style.opacity='0';cursorActive=false;cursor.classList.remove('is-hover');}
    }
    syncDrag();
    return enabled;
  }

  function prepareCursor() {
    if (!cursor || !gsap) return;
    gsap.set(cursor,{xPercent:-50,yPercent:-50,x:0,y:0});
    quickX=gsap.quickTo(cursor,'x',{duration:.6,ease:'power3'});
    quickY=gsap.quickTo(cursor,'y',{duration:.6,ease:'power3'});
    document.addEventListener('pointermove',event=>{
      if (!enabled || !fine.matches || event.pointerType==='touch') return;
      if (!cursorActive) {
        // quickTo caches its prior value; seed the start as well after a pause.
        quickX(event.clientX,event.clientX);quickY(event.clientY,event.clientY);cursorActive=true;
      } else {quickX(event.clientX);quickY(event.clientY);}
      cursor.style.opacity=cursorHover?'.25':'1';
    },{passive:true});
    document.addEventListener('pointerover',event=>{
      cursorHover=!!event.target.closest('a,button');
      cursor.classList.toggle('is-hover',cursorHover);
      if (cursorActive && enabled && fine.matches) cursor.style.opacity=cursorHover?'.25':'1';
    },{passive:true});
    document.documentElement.addEventListener('pointerleave',()=>{cursor.style.opacity='0';cursorActive=false;});
    window.addEventListener('blur',()=>{cursor.style.opacity='0';cursorActive=false;});
  }

  prepareNavigation();prepareTools();prepareCursor();
  document.getElementById('reset-tools')?.addEventListener('click',resetTools);
  reduced.addEventListener('change',syncEnabled);fine.addEventListener('change',syncEnabled);
  window.addEventListener('ng:motion-preference',event=>{requested=event.detail?.enabled!==false;syncEnabled();});
  let resizeTimer;
  window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(syncDrag,120);},{passive:true});
  new MutationObserver(syncEnabled).observe(root,{attributes:true,attributeFilter:['class']});
  window.NGKinetics={setEnabled(value){requested=!!value;return syncEnabled();},resetTools,refresh:syncDrag};
  syncEnabled();
})();
