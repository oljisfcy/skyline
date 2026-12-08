(() => {
  const canvas = document.querySelector('.impact-air');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, lastBurst = 0, width = 0, height = 0, rays = [];

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function burst(now) {
    const reach = Math.hypot(width, height) * .72;
    // Independently timed strokes, not a scaled or rotating group.
    for (let i = 0; i < 42; i++) {
      rays.push({
        angle: Math.random() * Math.PI * 2,
        born: now + Math.random() * 150,
        life: 430 + Math.random() * 380,
        reach: reach * (.65 + Math.random() * .5),
        length: 32 + Math.random() * Math.min(width, height) * .22,
        thickness: .6 + Math.random() * 2.5,
        alpha: .16 + Math.random() * .24
      });
    }
  }

  function draw(now) {
    ctx.clearRect(0, 0, width, height);
    if (now - lastBurst > 340) { burst(now); lastBurst = now; }
    rays = rays.filter(ray => now - ray.born < ray.life);
    for (const ray of rays) {
      const age = (now - ray.born) / ray.life;
      if (age < 0) continue;
      const head = 12 + ray.reach * age;
      const tail = Math.max(0, head - ray.length * Math.min(1, age * 5));
      const half = ray.thickness * Math.sin(Math.PI * age);
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.rotate(ray.angle);
      ctx.globalAlpha = ray.alpha * Math.sin(Math.PI * age);
      ctx.fillStyle = '#bcbcc2';
      ctx.beginPath();
      ctx.moveTo(tail, 0);
      ctx.lineTo(tail + (head - tail) * .62, -half);
      ctx.lineTo(head, 0);
      ctx.lineTo(tail + (head - tail) * .42, half * .7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    frame = requestAnimationFrame(draw);
  }

  function sync() {
    cancelAnimationFrame(frame);
    frame = 0;
    rays = [];
    ctx.clearRect(0, 0, width, height);
    if (document.body.dataset.phase !== 'done' || reduced.matches || document.hidden) return;
    resize();
    lastBurst = -Infinity;
    frame = requestAnimationFrame(draw);
  }
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['data-phase'] });
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('resize', resize);
  window.addEventListener('pagehide', () => cancelAnimationFrame(frame));
  sync();
})();
