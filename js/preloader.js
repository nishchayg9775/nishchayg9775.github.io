(() => {
  'use strict';

  const root = document.documentElement;
  const canvas = document.querySelector('#camera-preloader');
  const replay = document.querySelector('#camera-replay');
  const context = canvas?.getContext('2d');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const SoundContext = window.AudioContext || window.webkitAudioContext;
  if (!context || typeof Path2D !== 'function') {
    delete root.dataset.cameraPreload;
    return;
  }

  const camera = new Image();
  const duration = 1650;
  const shutterTime = 360;
  const buttonReleased = 580;
  const revealTime = 720;
  const cameraWidth = 1536;
  const cameraHeight = 1024;
  // Measured on the 1536 × 1024 camera cutout.
  const lens = { x: 831, y: 603, radius: 235 };
  const button = { x: 326, y: 275, rx: 43, ry: 24, angle: -13 * Math.PI / 180 };
  const bladeAngle = Math.PI / 3;
  let width, height, backdrop, frameId, timeout, listeners, heroRevealTimer;
  let soundContext, shutterBuffer, activeSound;

  const clamp = value => Math.min(1, Math.max(0, value));
  const progress = (time, start, end) => clamp((time - start) / (end - start));
  const ease = value => value * value * (3 - 2 * value);
  const mix = (from, to, amount) => from + (to - from) * amount;

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    backdrop = context.createRadialGradient(width / 2, height * .42, 0, width / 2, height * .42, Math.max(width, height) * .72);
    backdrop.addColorStop(0, '#f9fbff');
    backdrop.addColorStop(.52, '#eff4fd');
    backdrop.addColorStop(1, '#e3edfc');
  }


  function drawButton(press) {
    if (press === 0) return;

    context.save();
    context.translate(button.x, button.y);
    context.rotate(button.angle);
    context.beginPath();
    // Fill the recessed socket while leaving the camera's original collar in place.
    context.ellipse(0, 2, 48, 31, 0, 0, Math.PI * 2);
    context.clip();
    context.globalAlpha = press;
    const socket = context.createLinearGradient(0, -29, 0, 33);
    socket.addColorStop(0, '#05080d');
    socket.addColorStop(.55, '#0d141e');
    socket.addColorStop(1, '#263241');
    context.fillStyle = socket;
    context.fillRect(-49, -30, 98, 65);

    context.globalAlpha = 1;
    context.translate(0, press * 19);
    context.scale(1 - press * .09, 1 - press * .42);
    context.beginPath();
    context.ellipse(0, 0, button.rx, button.ry, 0, 0, Math.PI * 2);
    context.clip();
    context.save();
    context.rotate(-button.angle);
    context.drawImage(camera, -button.x, -button.y, cameraWidth, cameraHeight);
    context.restore();

    const shade = context.createLinearGradient(0, -button.ry, 0, button.ry);
    shade.addColorStop(0, `rgba(5, 9, 15, ${press * .28})`);
    shade.addColorStop(1, 'rgba(5, 9, 15, 0)');
    context.fillStyle = shade;
    context.fillRect(-button.rx, -button.ry, button.rx * 2, button.ry * 2);
    context.beginPath();
    context.ellipse(0, 0, button.rx - 1.5, button.ry - 1.8, 0, Math.PI, Math.PI * 2);
    context.strokeStyle = `rgba(174, 206, 244, ${press * .55})`;
    context.lineWidth = 2.5;
    context.stroke();
    context.restore();
  }

  function drawCamera(x, y, scale, tilt, press, push, glint) {
    const base = y + scale * 375;
    if (push < .5) {
      context.save();
      context.translate(x - scale * 60, base);
      context.scale(1, .13);
      const radius = scale * 610;
      const shadow = context.createRadialGradient(0, 0, 0, 0, 0, radius);
      shadow.addColorStop(0, `rgba(17, 37, 75, ${.23 * (1 - push * 2)})`);
      shadow.addColorStop(.46, `rgba(36, 73, 122, ${.12 * (1 - push * 2)})`);
      shadow.addColorStop(1, 'rgba(36, 73, 122, 0)');
      context.fillStyle = shadow;
      context.fillRect(-radius, -radius, radius * 2, radius * 2);
      context.restore();
    }

    context.save();
    context.translate(x, y);
    context.rotate(tilt);
    context.scale(scale, scale);
    context.translate(-lens.x, -lens.y);
    context.drawImage(camera, 0, 0, cameraWidth, cameraHeight);
    drawButton(press);
    if (glint > 0) {
      context.globalCompositeOperation = 'screen';
      context.globalAlpha = glint * .65;
      const reflection = context.createRadialGradient(lens.x - 111, lens.y - 118, 0, lens.x - 111, lens.y - 118, 117);
      reflection.addColorStop(0, '#75caff');
      reflection.addColorStop(.38, '#316fc8a0');
      reflection.addColorStop(1, '#316fc800');
      context.fillStyle = reflection;
      context.beginPath();
      context.arc(lens.x, lens.y, lens.radius * .86, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function irisEdge(path, angle, radius) {
    const middle = angle + bladeAngle / 2;
    const next = angle + bladeAngle;
    path.quadraticCurveTo(
      radius * .94 * Math.cos(middle), radius * .94 * Math.sin(middle),
      radius * Math.cos(next), radius * Math.sin(next)
    );
  }

  function drawIris(x, y, radius, hole, rotation, opacity) {
    context.save();
    context.translate(x, y);
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.clip();
    context.globalAlpha = opacity;

    const glass = context.createRadialGradient(0, 0, 0, 0, 0, radius);
    glass.addColorStop(0, '#111c31');
    glass.addColorStop(.8, '#101a2e');
    glass.addColorStop(.97, '#152a4a');
    glass.addColorStop(1, '#080e1c');
    context.fillStyle = glass;
    context.fillRect(-radius, -radius, radius * 2, radius * 2);

    for (let i = 0; i < 6; i++) {
      const start = rotation + i * bladeAngle;
      const end = start + bladeAngle;
      const sweep = .60 * (1 - hole / radius);
      const anchor = start + sweep;
      const nextAnchor = end + sweep;
      const seamRadius = mix(hole, radius, .44);
      const seam = start + sweep * .84;
      const nextSeam = end + sweep * .84;

      const blade = new Path2D();
      blade.moveTo(hole * Math.cos(start), hole * Math.sin(start));
      irisEdge(blade, start, hole);
      blade.quadraticCurveTo(
        seamRadius * Math.cos(nextSeam), seamRadius * Math.sin(nextSeam),
        radius * Math.cos(nextAnchor), radius * Math.sin(nextAnchor)
      );
      blade.arc(0, 0, radius, nextAnchor, anchor, true);
      blade.quadraticCurveTo(
        seamRadius * Math.cos(seam), seamRadius * Math.sin(seam),
        hole * Math.cos(start), hole * Math.sin(start)
      );
      blade.closePath();

      const tint = context.createLinearGradient(0, 0, radius * Math.cos(anchor + .42), radius * Math.sin(anchor + .42));
      tint.addColorStop(0, '#233554');
      tint.addColorStop(.55, '#15243d');
      tint.addColorStop(1, '#090f1d');
      context.fillStyle = tint;
      context.fill(blade);
      context.strokeStyle = '#6099f05c';
      context.lineWidth = Math.min(1.6, radius * .004);
      context.stroke(blade);
    }

    const rim = context.createRadialGradient(0, 0, radius * .88, 0, 0, radius);
    rim.addColorStop(0, '#12224800');
    rim.addColorStop(.83, '#5999f02e');
    rim.addColorStop(1, '#080f1c');
    context.fillStyle = rim;
    context.fillRect(-radius, -radius, radius * 2, radius * 2);
    context.restore();
  }

  function draw(time) {
    if (!width || !height) return;

    context.clearRect(0, 0, width, height);

    const baseScale = Math.min(width * .98, height * .80, 800) / cameraWidth;
    const coverage = Math.hypot(width / 2, height / 2) / Math.cos(bladeAngle / 2) + 36;
    const push = .64 * ease(progress(time, 570, 1170)) + .36 * ease(progress(time, 1010, duration));
    const scale = mix(baseScale, coverage / (lens.radius * .95), push);
    const recoilTime = progress(time, shutterTime + 45, 710);
    const recoil = Math.sin(recoilTime * Math.PI * 2) * Math.pow(1 - recoilTime, 1.6);
    const centerX = width / 2 + (lens.x - cameraWidth / 2) * baseScale * (1 - push) + recoil * 13;
    const centerY = height / 2 + (lens.y - cameraHeight / 2) * baseScale * (1 - push) + recoil * 19;
    const buttonPress = ease(progress(time, 240, shutterTime)) * (1 - ease(progress(time, 490, buttonReleased)));
    const glint = ease(progress(time, shutterTime, 445)) * (1 - ease(progress(time, 445, 600)));
    const aperture = ease(progress(time, 870, duration));
    const glassRadius = scale * lens.radius;
    const hole = Math.min(glassRadius * .98, coverage * aperture);
    const turn = mix(-.64, .18, aperture);

    context.save();
    if (hole > 0) {
      const foreground = new Path2D();
      foreground.rect(-centerX, -centerY, width, height);
      foreground.moveTo(hole * Math.cos(turn), hole * Math.sin(turn));
      for (let i = 0; i < 6; i++) irisEdge(foreground, turn + i * bladeAngle, hole);
      foreground.closePath();
      // The clear center exposes the live homepage underneath the canvas.
      context.translate(centerX, centerY);
      context.clip(foreground, 'evenodd');
      context.translate(-centerX, -centerY);
    }

    context.fillStyle = backdrop;
    context.fillRect(0, 0, width, height);
    drawCamera(centerX, centerY, scale, recoil * .055, buttonPress, push, glint);
    const irisOpacity = ease(progress(time, 710, 920));
    if (irisOpacity > 0) drawIris(centerX, centerY, glassRadius, hole, turn, irisOpacity);
    context.restore();
  }

  function synthesizeShutter() {
    const rate = soundContext.sampleRate;
    const buffer = soundContext.createBuffer(1, Math.round(.132 * rate), rate);
    const samples = buffer.getChannelData(0);
    const lowCut = 1 - .929 ** (44100 / rate);
    const midCut = 1 - .61 ** (44100 / rate);
    // A dry first snap, followed by the quieter mechanical spring release.
    const transients = [
      [0, 1, .0037, [[423, .35, .0021], [1029, .26, .0048], [2481, .17, .003], [3817, .12, .0022]]],
      [.008, .21, .0021, [[814, .28, .0018], [1927, .32, .0032]]],
      [.044, .42, .0056, [[517, .22, .0033], [1357, .29, .0058], [2923, .14, .0037]]],
      [.049, .15, .0038, [[1913, .24, .0044], [3331, .19, .0021]]]
    ];
    let seed = 1729;
    for (const [offset, gain, decay, resonances] of transients) {
      const first = Math.round(offset * rate);
      const count = Math.min(samples.length - first, Math.round(.063 * rate));
      let low = 0;
      let middle = 0;
      for (let i = 0; i < count; i++) {
        const time = i / rate;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const noise = seed / 2147483648 - 1;
        low += lowCut * (noise - low);
        middle += midCut * (noise - middle);
        const grit = .58 * (noise - middle) + .92 * (middle - low);
        let metal = 0;
        for (const [frequency, level, tail] of resonances) {
          metal += level * Math.sin(2 * Math.PI * frequency * time) * Math.exp(-time / tail);
        }
        const attack = Math.min(time / .00034, 1);
        samples[first + i] += gain * attack * (grit * Math.exp(-time / decay) + metal);
      }
    }

    const peak = samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
    const gain = .62 / peak;
    for (let i = 0; i < samples.length; i++) samples[i] *= gain;
    return buffer;
  }

  async function prepareSound() {
    if (!SoundContext) return;
    try {
      soundContext ??= new SoundContext();
      // Try before the first press. Keep the visual intro independent of autoplay permission.
      const resumed = soundContext.state === 'suspended' ? soundContext.resume() : null;
      shutterBuffer ??= synthesizeShutter();
      await resumed;
    } catch {
      // Continue the visual intro whenever sound is unavailable.
    }
  }

  function playShutter() {
    if (!shutterBuffer || soundContext.state !== 'running') return;
    const source = soundContext.createBufferSource();
    source.buffer = shutterBuffer;
    source.connect(soundContext.destination);
    source.onended = () => { if (activeSound === source) activeSound = undefined; };
    source.start();
    activeSound = source;
  }

  function finish(completed = false) {
    if (!listeners) return;
    listeners.abort();
    listeners = undefined;
    clearTimeout(timeout);
    cancelAnimationFrame(frameId);
    activeSound?.stop();
    activeSound = undefined;
    canvas.hidden = true;
    canvas.remove();
    clearTimeout(heroRevealTimer);
    if (completed === true && motionAllowed() && !document.hidden && !scrollY) {
      heroRevealTimer = setTimeout(() => root.classList.remove('camera-hero-reveal'), 900);
    } else root.classList.remove('camera-hero-reveal');
    delete root.dataset.cameraPreload;
  }

  const motionAllowed = () => !reducedMotion.matches && !root.classList.contains('motion-paused');

  async function play(fromReplay = false) {
    if (listeners || !motionAllowed() || document.hidden) return;
    clearTimeout(heroRevealTimer);
    root.classList.remove('camera-hero-reveal');
    if (fromReplay && scrollY) window.scrollTo({ top: 0, behavior: 'instant' });
    listeners = new AbortController();
    const signal = listeners.signal;
    root.dataset.cameraPreload = 'loading';
    if (!canvas.isConnected) document.body.prepend(canvas);
    const interrupt = { signal, passive: true, capture: true };
    for (const event of ['pointerdown', 'keydown', 'wheel', 'focusin']) {
      window.addEventListener(event, finish, interrupt);
    }
    window.addEventListener('hashchange', finish, { signal });
    window.addEventListener('pagehide', finish, { signal });
    window.addEventListener('scroll', () => { if (scrollY) finish(); }, { signal, passive: true });
    window.addEventListener('ng:motion-preference', event => { if (!event.detail.enabled) finish(); }, { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) finish(); }, { signal });
    reducedMotion.addEventListener('change', event => { if (event.matches) finish(); }, { signal });

    timeout = setTimeout(finish, 2400);
    const soundReady = prepareSound();
    try {
      const cameraSource = matchMedia('(max-width: 600px)').matches ? canvas.dataset.mobileSrc : canvas.dataset.src;
      if (!camera.src || !camera.src.endsWith(cameraSource)) camera.src = cameraSource;
      await camera.decode();
      if (fromReplay) await Promise.race([soundReady, new Promise(resolve => setTimeout(resolve, 300))]);
    } catch {
      if (!signal.aborted) finish();
      return;
    }
    if (signal.aborted) return;
    if (root.dataset.cameraPreload !== 'loading' || !motionAllowed() || document.hidden || scrollY) {
      finish();
      return;
    }

    canvas.hidden = false;
    resize();
    draw(0);
    root.dataset.cameraIntroPlayed = 'true';
    root.dataset.cameraPreload = 'playing';
    clearTimeout(timeout);
    timeout = setTimeout(finish, duration + 300);
    window.addEventListener('resize', resize, { signal });

    const start = performance.now();
    let shutterFired = false;
    let heroStarted = false;
    const tick = now => {
      const elapsed = Math.max(0, now - start);
      if (elapsed >= duration) {
        finish(true);
        return;
      }
      if (!heroStarted && elapsed >= revealTime) {
        heroStarted = true;
        root.classList.add('camera-hero-reveal');
      }
      draw(elapsed);
      if (!shutterFired && elapsed >= shutterTime) {
        shutterFired = true;
        if (elapsed < buttonReleased) playShutter();
      }
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
  }

  function updateReplay() {
    replay.hidden = !SoundContext || !motionAllowed();
  }

  replay.addEventListener('click', () => play(true).catch(finish));
  reducedMotion.addEventListener('change', updateReplay);
  window.addEventListener('ng:motion-preference', updateReplay);
  updateReplay();
  if (root.dataset.cameraPreload === 'loading') play().catch(finish);
})();
