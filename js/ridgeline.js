// A native scroll journey. The sky and route are decorative; the jobs and
// both sets of controls stay in the DOM, including on canvas-less browsers.
(() => {
  'use strict';
  const section = document.querySelector('.ridge-journey');
  if (!section) return;
  const stage = section.querySelector('.ridge-stage');
  const canvas = section.querySelector('canvas');
  const jobs = [...section.querySelectorAll('.ridge-job')];
  const years = [...section.querySelectorAll('.ridge-years button')];
  const cities = [...section.querySelectorAll('.ridge-cities button')];
  const last = jobs.length - 1;
  if (last < 1) return;

  const clamp = t => Math.max(0, Math.min(1, t));
  const ease = t => t * t * (3 - 2 * t);
  const tau = Math.PI * 2;
  const paused = () => document.documentElement.classList.contains('motion-paused');
  const routeX = t => .154 + .692 * t / last;
  const routeY = t => .665 - .104 * t / last - .083 * Math.sin(t * Math.PI) ** 2;
  section.style.setProperty('--legs', last);
  cities.forEach((button, i) => {
    button.style.left = routeX(i) * 100 + '%';
    button.style.top = routeY(i) * 100 + '%';
  });

  // Deterministic terrain keeps the same peaks when rotating a device.
  function random(seed) {
    const x = Math.sin(seed * 71.19 + 13.47) * 34759.41;
    return x - Math.floor(x);
  }
  function noise(x) {
    const i = Math.floor(x);
    return random(i) * (i + 1 - x) + random(i + 1) * (x - i) - .5;
  }
  function pine(ctx, x, y, size) {
    ctx.moveTo(x, y - size);
    for (let i = 1; i <= 6; i++) {
      const f = i / 6;
      ctx.lineTo(x - size * (.02 + .15 * f), y - size * (1 - f));
      ctx.lineTo(x - size * .06 * f, y - size * (1 - f * .87));
    }
    ctx.lineTo(x, y + size * .1);
    for (let i = 6; i >= 1; i--) {
      const f = i / 6;
      ctx.lineTo(x + size * (.02 + .15 * f), y - size * (1 - f));
      ctx.lineTo(x + size * .06 * f, y - size * (1 - f * .74));
    }
    ctx.closePath();
  }

  // Rasterize only the occupied vertical band of each ridge once per resize.
  function makeLayer(index, width, height, start, end) {
    const speed = .028 + index ** 2 * .014;
    const span = Math.ceil(width * (1 + 2 * speed)) + 4;
    const base = .343 + index * .112;
    const top = Math.floor(height * (base - .27));
    const bottom = Math.min(height, Math.ceil(height * (base + .26)));
    const image = document.createElement('canvas');
    const ratio = Math.min(devicePixelRatio, 1.5, 2700 / span);
    image.width = Math.ceil(span * ratio);
    image.height = Math.ceil((bottom - top) * ratio);
    const ctx = image.getContext('2d');
    ctx.scale(image.width / span, image.height / (bottom - top));
    ctx.translate(0, -top);
    function edge(x) {
      const z = 13.61 * (index + 1) + x / width * (width <= 800 ? .84 : 1.22);
      const rock = .118 * noise(z * 6) + .073 * noise(z * 14) + .037 * noise(z * 34)
        + .016 * noise(z * 83) + .011 * noise(z * 236) + .006 * noise(z * 518);
      const crest = Math.sin(z * 8.1) * .049 + Math.cos(4.63 * z) * .056 + rock;
      return height * (base + crest * (1.18 - index * .092) + .046 * Math.sin(14 * z));
    }
    const color = ctx.createLinearGradient(0, height * (base - .07), 0, bottom);
    color.addColorStop(0, start);
    color.addColorStop(1, end);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-2, bottom);
    for (let x = -2; x <= span + 1; x += .8) ctx.lineTo(x, edge(x));
    ctx.lineTo(span, bottom);
    ctx.fill();
    if (index >= 3) {
      const size = Math.min(width, height * 2.7) * [.007, .016, .034][index - 3];
      ctx.beginPath();
      for (let x = 0, j = 1; x < span; j++) {
        pine(ctx, x, edge(x) + size * .15, size * (.42 + random(j * 13.1 + index) * .92));
        x += Math.max(.95, size * (.08 + random(j + 84) * .15));
      }
      ctx.fill();
    }
    return (g, t) => {
      g.drawImage(image, -speed * t * width, top, span, bottom - top);
      if (bottom < height) {
        g.fillStyle = end;
        g.fillRect(0, bottom - 1, width, height - bottom + 1);
      }
    };
  }

  // Interpolate daylight, sunset and dusk using the plane's continuous position.
  function lightAt(t) {
    const mix = ease(clamp(t < 1 ? t : t - 1));
    return (day, sunset, dusk) => {
      const from = t < 1 ? day : sunset;
      const to = t < 1 ? sunset : dusk;
      const channel = shift => {
        const a = (from >> shift) & 255;
        const b = (to >> shift) & 255;
        return Math.round(a + (b - a) * mix).toString(16).padStart(2, '0');
      };
      return '#' + channel(24) + channel(16) + channel(8) + channel(0);
    };
  }

  function landscape(w, h) {
    const g = canvas.getContext('2d', {alpha: false});
    if (!g) return null;
    const ratio = Math.min(devicePixelRatio, 2, 2560 / w);
    canvas.width = Math.ceil(w * ratio);
    canvas.height = Math.ceil(h * ratio);
    g.scale(canvas.width / w, canvas.height / h);
    const colors = ['#a3c9fb', '#80b1f5', '#508df1', '#2864e3', '#1744ba', '#0d3095', '#1137ab'];
    const layers = colors.slice(0, -1).map((c, i) => makeLayer(i, w, h, c, colors[i + 1]));
    const unit = Math.min(w, h * 2.7);
    function circle(x, y, r, fill) {
      g.fillStyle = fill;
      g.beginPath();
      g.arc(x, y, r, 0, tau);
      g.fill();
    }
    function skyAndBirds(t, light) {
      const sky = g.createLinearGradient(0, 0, 0, h * .6);
      sky.addColorStop(0, light(0xabd5ffff, 0xc4bdffff, 0x98b2f6ff));
      sky.addColorStop(.5, light(0xdcedffff, 0xffd7bdff, 0xc5ccffff));
      sky.addColorStop(1, light(0xfff9ecff, 0xffedc7ff, 0xf4deffff));
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h);
      const x = w * ((w <= 800 ? .61 : .68) - .13 * t);
      const y = h * (.27 - .028 * Math.sin(t * Math.PI));
      const r = Math.min(h * .115, w * .085);
      const glow = g.createRadialGradient(x, y, r, x, y, r * 3);
      glow.addColorStop(0, light(0xfffbd9ce, 0xffc47ace, 0xe1eaffce));
      glow.addColorStop(1, '#ffffff00');
      circle(x, y, r * 3, glow);
      circle(x, y, r, light(0xfffefaff, 0xfff4d6ff, 0xf4f8ffff));
      const s = unit * .011;
      g.strokeStyle = '#385b95bb';
      g.lineWidth = Math.max(1, s * .1);
      for (let i = 0; i < 5; i++) {
        const a = w * .31 + s * (i * 2.2 - t * 6);
        const b = h * .211 + s * (random(27 + i) * 2 + i * .32 - .4 * t);
        const l = s * (.38 + .47 * random(i * 15));
        const f = l * (.5 + .27 * Math.cos(t * 16 + i));
        g.beginPath();
        g.moveTo(a - l, b - f);
        g.quadraticCurveTo(a - l * .25, b - f, a, b);
        g.quadraticCurveTo(a + l * .17, b - f * 1.2, a + l, b - f * 1.19);
        g.stroke();
      }
    }
    function trail(stop, dashed) {
      const dash = Math.max(3, unit * .0044);
      g.setLineDash(dashed ? [dash, dash * 1.21] : []);
      g.lineWidth = dashed ? dash * .36 : dash * .46;
      g.strokeStyle = dashed ? '#ffffffcf' : '#fff';
      g.beginPath();
      for (let j = 0; j <= 200; j++) {
        const t = stop * j / 200;
        g.lineTo(w * routeX(t), h * routeY(t));
      }
      g.stroke();
    }
    function fold(color, x, y, a, b) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(.66, -.13);
      g.lineTo(a, b);
      g.fill();
    }
    return (position, velocity) => {
      const t = 2 * position / last;
      const light = lightAt(t);
      skyAndBirds(t, light);
      layers.forEach(draw => draw(g, t));
      // Tint the cached ridges and meet the HTML panel at exactly the same color.
      const base = light(0x1137abff, 0x342780ff, 0x0c1d51ff);
      stage.style.setProperty('--ridge-base', base);
      const haze = g.createLinearGradient(0, h * .17, 0, h * .99);
      haze.addColorStop(0, '#ffffff00');
      haze.addColorStop(.23, light(0xa3c9fb00, 0xe799bc64, 0x5059af88));
      haze.addColorStop(.74, light(0x1137ab00, 0x34278091, 0x0c1d51ae));
      haze.addColorStop(1, base);
      g.fillStyle = haze;
      g.fillRect(0, 0, w, h);
      trail(last, true);
      trail(position, false);
      const dot = Math.max(3, unit * .0044);
      cities.forEach((_, i) => {
        const x = w * routeX(i), y = h * routeY(i);
        const arrival = ease(clamp(1 - Math.abs(position - i)));
        circle(x, y, dot * (2 + arrival * 1.5), '#ffffff40');
        circle(x, y, dot * 1.48, '#fff');
        circle(x, y, dot * .86, i <= position + .02 ? '#1444d6' : '#87a9ec');
      });
      // Bank into the route's tangent and lift slightly with scroll velocity.
      const speed = Math.tanh(velocity * .4);
      const size = Math.max(29, unit * .057) * (1 + .08 * Math.abs(speed));
      g.save();
      g.translate(w * routeX(position), h * routeY(position) - size * (.83 + .15 * Math.abs(speed)));
      g.rotate(-.19 - .26 * Math.sin(tau * position) - .09 * speed);
      g.scale(size, size);
      g.shadowColor = '#08287366';
      g.shadowBlur = 9;
      g.shadowOffsetY = 5;
      fold('#fff', -.55, -.38, -.18, .09);
      g.shadowColor = 'transparent';
      fold('#80adf0', -.18, .09, -.25, .34);
      fold('#d5e8ff', -.25, .34, -.08, .12);
      fold('#f6fbff', -.09, .115, .07, .4);
      g.restore();
    };
  }

  let settle, paint, travel = 0, active = -1, frame = 0, previous = 0;
  let target = 0, position = 0, velocity = 0, near = false;

  function render(animate) {
    paint?.(position, velocity);
    const next = Math.round(position);
    if (next === active) return;
    const direction = Math.sign(next - active);
    active = next;
    jobs.forEach((job, i) => {
      job.setAttribute('aria-hidden', i !== next);
      years[i].setAttribute('aria-pressed', i === next);
      cities[i].setAttribute('aria-pressed', i === next);
    });
    if (animate) {
      [...jobs[next].children].forEach((part, i) => {
        part.getAnimations().forEach(a => a.cancel());
        part.animate([
          { opacity: 0, transform: `translate3d(${direction * 24}px, 7px, 0)` },
          { opacity: 1, transform: 'translate3d(0, 0, 0)' }
        ], { duration: 440, delay: i * 50, fill: 'backwards', easing: 'cubic-bezier(.18,.85,.22,1)' });
      });
    }
  }

  // A critically damped spring follows native scrolling in either direction.
  function tick(now) {
    const dt = Math.min(.064, Math.max(0, now - previous) / 1000);
    previous = now;
    const omega = 19, delta = position - target, decay = Math.exp(-omega * dt);
    const impulse = velocity + omega * delta;
    position = target + (delta + impulse * dt) * decay;
    velocity = (velocity - omega * impulse * dt) * decay;
    if (Math.abs(position - target) < .0004 && Math.abs(velocity) < .008) {
      position = target;
      velocity = frame = 0;
    } else frame = requestAnimationFrame(tick);
    render(true);
  }
  function move(value, instant = false) {
    target = value;
    if (instant || paused()) {
      cancelAnimationFrame(frame);
      velocity = frame = 0;
      position = paused() ? Math.round(value) : value;
      render(false);
    } else if (!frame && position !== target) {
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function progress() {
    if (!travel) return Math.max(0, active);
    const value = clamp(-section.getBoundingClientRect().top / travel) * last;
    const leg = Math.floor(value);
    // Leave a reading pause on either side of each destination.
    return leg + ease(clamp((value - leg - .16) / .68));
  }
  function scroll() {
    if (!near || !travel) return;
    const value = progress();
    clearTimeout(settle);
    if (target !== value) move(value);
    // Let the plane land even if a swipe ends halfway through a leg.
    // Only the scene settles. Never snap or redirect native scrolling.
    if (!Number.isInteger(value) && !paused()) {
      settle = setTimeout(() => move(Math.round(value)), 260);
    }
  }
  function measure() {
    clearTimeout(settle);
    const fits = stage.offsetHeight <= innerHeight + 1;
    section.classList.toggle('is-pinned', fits);
    travel = fits ? section.offsetHeight - stage.offsetHeight : 0;
    if (near) paint = landscape(canvas.clientWidth, canvas.clientHeight);
    move(Math.round(progress()), true);
  }
  function visit(i) {
    clearTimeout(settle);
    if (!travel) return move(i);
    const top = scrollY + section.getBoundingClientRect().top + travel * i / last;
    window.scrollTo({ top, behavior: paused() ? 'instant' : 'smooth' });
  }

  [years, cities].forEach(group => group.forEach((button, i) => {
    button.addEventListener('click', () => visit(i));
    button.addEventListener('keydown', event => {
      const keys = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: last };
      if (!(event.key in keys)) return;
      event.preventDefault();
      const index = Math.max(0, Math.min(last, keys[event.key]));
      group[index].focus({ preventScroll: true });
      visit(index);
    });
  }));
  render(false);
  measure();
  // The page's first motion refresh can interrupt the browser's smooth
  // fragment jump. Resolve the entry once after the preceding sections size.
  if (location.hash === '#experience' && performance.getEntriesByType('navigation')[0]?.type !== 'back_forward') {
    const input = new AbortController();
    const cancel = () => input.abort();
    for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown']) {
      window.addEventListener(type, cancel, { passive: true, signal: input.signal });
    }
    window.addEventListener('load', async () => {
      await document.fonts.ready;
      requestAnimationFrame(() => {
        if (!input.signal.aborted && location.hash === '#experience' && section.getBoundingClientRect().top > 1) {
          section.parentElement.scrollIntoView({ behavior: 'instant', block: 'start' });
        }
        cancel();
      });
    }, { once: true });
  }

  // Don't allocate the mountain buffers on page load or retain them far away.
  new IntersectionObserver(([entry]) => {
    near = entry.isIntersecting;
    if (near) measure();
    else {
      clearTimeout(settle);
      paint = null;
      canvas.width = canvas.height = 1;
      move(Math.round(progress()), true);
    }
  }, { rootMargin: '75% 0px' }).observe(section);
  new ResizeObserver(measure).observe(stage);
  window.addEventListener('scroll', scroll, { passive: true });
  window.addEventListener('ng:motion-preference', () => {
    clearTimeout(settle);
    stage.getAnimations({ subtree: true }).forEach(a => a.cancel());
    move(Math.round(progress()), true);
  });
})();
