(() => {
  const canvas = document.querySelector('#wand-wind');
  const brush = canvas.getContext('2d');
  if (!brush) return;

  const guidePaths = [...document.querySelectorAll('#wind-guides path')];
  const profiles = [
    { duration: 1530, offset: 250, span: .62, width: .069, ink: '#ffd371', alpha: .79 },
    { duration: 1865, offset: 960, span: .68, width: .082, ink: '#ffe095', alpha: .75 },
    { duration: 1330, offset: 540, span: .49, width: .049, ink: '#fff1c1', alpha: .74 },
    { duration: 1720, offset: 810, span: .72, width: .066, ink: '#ffdd84', alpha: .72 },
    { duration: 2050, offset: 360, span: .56, width: .041, ink: '#fff0b5', alpha: .59 },
    { duration: 1470, offset: 1220, span: .48, width: .038, ink: '#f6bf5d', alpha: .66 },
    { duration: 1940, offset: 1520, span: .56, width: .053, ink: '#fff2bf', alpha: .69 },
    { duration: 1610, offset: 1480, span: .64, width: .059, ink: '#ffd682', alpha: .73 },
    { duration: 1190, offset: 90, span: .46, width: .031, ink: '#fff2c7', alpha: .63 }
  ];
  const samples = 560;
  let rawRoutes;
  let routes;
  let width;
  let height;
  let frame;

  function sizeCanvas() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    brush.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    rawRoutes ??= guidePaths.map(path => {
      const length = path.getTotalLength();
      return Array.from({ length: samples + 1 }, (_, index) => path.getPointAtLength(length * index / samples));
    });
    routes = rawRoutes.map(raw => raw.map((point, index) => {
      const left = raw[Math.max(0, index - 1)];
      const right = raw[Math.min(samples, index + 1)];
      const dx = (right.x - left.x) * width;
      const dy = (right.y - left.y) * height;
      const length = Math.hypot(dx, dy) || 1;
      return { x: point.x * width / 1000, y: point.y * height / 1000, nx: -dy / length, ny: dx / length };
    }));
  }

  function traceEdge(points, edge, reverse, inset = 1) {
    const contour = points.map(({ point, radius, left, right }) => {
      const distance = inset * (edge < 0 ? -radius * left : radius * right);
      return { x: point.x + point.nx * distance, y: point.y + point.ny * distance };
    });
    if (reverse) contour.reverse();
    brush.lineTo(contour[0].x, contour[0].y);
    for (let i = 1; i < contour.length - 1; i++) {
      const p = contour[i], next = contour[i + 1];
      brush.quadraticCurveTo(p.x, p.y, (p.x + next.x) / 2, (p.y + next.y) / 2);
    }
    const end = contour[contour.length - 1];
    brush.lineTo(end.x, end.y);
  }

  // Long waves and a few swept-back clefts, rather than teeth at every sample.
  function edgeWave(u, seed) {
    let edge = 1 + .13 * Math.sin(u * 22 + seed) + .06 * Math.sin(u * 43 + seed * 1.7);
    for (let j = 0; j < 3; j++) {
      const center = .18 + j * .27 + .045 * Math.sin(seed + j * 4);
      const d = u - center;
      const spread = d < 0 ? .045 : .009;
      edge -= .36 * Math.exp(-((d / spread) ** 2));
    }
    return edge;
  }

  function drawRibbon(route, ribbon, elapsed, index) {
    const head = ((elapsed + ribbon.offset) % ribbon.duration) / ribbon.duration * (1 + ribbon.span);
    const tail = head - ribbon.span;
    const first = Math.max(0, Math.ceil(tail * samples));
    const last = Math.min(samples, Math.floor(head * samples));
    if (last - first < 2) return;

    const points = [];
    const thickness = Math.min(width, height) * ribbon.width / 2;
    for (let i = first; i <= last; i++) {
      const progress = (i / samples - tail) / ribbon.span;
      const taper = Math.sin(Math.PI * progress) ** .86;
      const billow = .9 + .10 * Math.sin(progress * 9 + index);
      const left = edgeWave(progress, index * 1.71);
      const right = edgeWave(progress, index * 1.71 + 2.8);
      points.push({ point: route[i], radius: thickness * taper * billow, left, right });
    }
    const fadeAtOrb = Math.min(1, (1 - tail) * 5.5);
    brush.beginPath();
    traceEdge(points, -1, false);
    traceEdge(points, 1, true);
    brush.closePath();
    brush.fillStyle = ribbon.ink;
    brush.globalAlpha = ribbon.alpha * fadeAtOrb;
    brush.fill();

    // A faint rim follows the same flowing contour.
    brush.beginPath();
    traceEdge(points, -1, false);
    traceEdge(points, -1, true, .72);
    brush.closePath();
    brush.fillStyle = '#fff4c4';
    brush.globalAlpha = ribbon.alpha * fadeAtOrb * .19;
    brush.fill();
  }

  document.addEventListener('ritual-phase', event => {
    cancelAnimationFrame(frame);
    frame = undefined;
    if (event.detail !== 'key' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    sizeCanvas();
    const start = performance.now();
    function draw(now) {
      brush.clearRect(0, 0, width, height);
      profiles.forEach((profile, index) => drawRibbon(routes[index], profile, now - start, index));
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
  });
  window.addEventListener('resize', () => {
    if (frame !== undefined) sizeCanvas();
  });
})();

