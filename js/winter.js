// Temporary winter/Christmas theme ("Snowy Ridges" + Santa hat).
// On the homepage, samples the live Strava .ride-line SVG curves so snowdrifts
// and pine trees follow whatever rides are currently rendered. On subpages
// without .ride-backdrop, renders the matching sky, lighter snow behind the
// content, and a gentle accumulating snow pile along the bottom edge.
// Respects prefers-reduced-motion (static scene, no animation loop) and pauses
// while the tab is hidden. To remove after the season: delete js/winter.js and
// css/winter.css, and remove the two winter lines from the 5 HTML pages.
(function () {
  "use strict";

  const VIEW_W = 1200;
  const VIEW_H = 300;
  const COLS = 240;
  const MAX_DEPTH = [3.6, 4.4, 5.2, 6.2, 7.6];

  const darkMql = matchMedia("(prefers-color-scheme: dark)");
  const motionMql = matchMedia("(prefers-reduced-motion: reduce)");

  const seeded = (i, salt = 1) => {
    const x = Math.sin((i + 1) * 91.7 + salt * 241.3) * 43758.5453;
    return x - Math.floor(x);
  };

  function sampleRidges() {
    const svg = document.querySelector(".ride-backdrop svg");
    if (!svg) return null;
    const links = [...svg.querySelectorAll("a")];
    const paths = links.map((a) => a.querySelector(".ride-line")).filter(Boolean);
    if (!paths.length) return null;

    // Extend .ride-fill polygons down to the bottom of the viewBox so tinted
    // mountain layers never leave horizontal gaps between baselines.
    svg.querySelectorAll(":scope > path.ride-fill").forEach((p) => {
      const d = p.getAttribute("d");
      if (!d) return;
      p.setAttribute(
        "d",
        d
          .replace(/^M0,\d+(?:\.\d+)?/, "M0,304")
          .replace(/L1200,\d+(?:\.\d+)?\s*Z$/, "L1200,304 Z")
      );
    });

    const svgY = paths.map((path) => {
      const len = path.getTotalLength();
      const samples = 360;
      const pts = [];
      for (let i = 0; i <= samples; i++) {
        pts.push(path.getPointAtLength((i / samples) * len));
      }
      pts.sort((a, b) => a.x - b.x);
      const row = new Float32Array(COLS);
      let cursor = 0;
      for (let c = 0; c < COLS; c++) {
        const tx = (c / (COLS - 1)) * VIEW_W;
        while (cursor < pts.length - 2 && pts[cursor + 1].x < tx) cursor++;
        const a = pts[cursor];
        const b = pts[cursor + 1] || a;
        const t = Math.min(1, Math.max(0, (tx - a.x) / (b.x - a.x || 1)));
        row[c] = a.y + (b.y - a.y) * t;
      }
      return row;
    });

    const count = svgY.length;
    const visible = svgY.map(() => new Uint8Array(COLS));
    for (let i = 0; i < count; i++) {
      for (let c = 0; c < COLS; c++) {
        let occluded = false;
        for (let j = i + 1; j < count; j++) {
          if (svgY[i][c] >= svgY[j][c] - 0.5) {
            occluded = true;
            break;
          }
        }
        visible[i][c] = occluded ? 0 : 1;
      }
    }

    const colOf = (nx) => Math.round(Math.min(1, Math.max(0, nx)) * (COLS - 1));
    return {
      svg,
      links,
      count,
      yAt(r, nx, rect) {
        const f = Math.min(1, Math.max(0, nx)) * (COLS - 1);
        const i0 = Math.floor(f);
        const i1 = Math.min(COLS - 1, i0 + 1);
        const vy = svgY[r][i0] + (svgY[r][i1] - svgY[r][i0]) * (f - i0);
        return rect.top + (vy / VIEW_H) * rect.height;
      },
      slopeAt(r, nx) {
        const c = colOf(nx);
        const i0 = Math.max(0, c - 2);
        const i1 = Math.min(COLS - 1, c + 2);
        return (svgY[r][i1] - svgY[r][i0]) / Math.max(1, i1 - i0);
      },
      visibleAt: (r, nx) => visible[r][colOf(nx)] === 1,
    };
  }

  function makeCanvas(cls, before) {
    const c = document.createElement("canvas");
    c.className = `winter-canvas ${cls}`;
    c.setAttribute("aria-hidden", "true");
    if (before) before.parentNode.insertBefore(c, before);
    else document.body.appendChild(c);
    return c;
  }

  const backdrop = document.querySelector(".ride-backdrop");
  const skyCanvas = makeCanvas("winter-canvas--sky", backdrop);
  const snowCanvas = makeCanvas("winter-canvas--snow");
  const sky = skyCanvas.getContext("2d");
  const g = snowCanvas.getContext("2d");
  if (!sky || !g) return;

  const ridges = sampleRidges();
  const ridgeCount = ridges ? ridges.count : 0;
  const snowDepth = Array.from({ length: ridgeCount }, () => new Float32Array(COLS));

  // Subpage bottom snow pile (used when there is no .ride-backdrop on the page)
  const pile = ridges ? null : new Float32Array(COLS);
  const pileBack = ridges ? null : new Float32Array(COLS);
  const pileCap = (nx) => {
    const edge = Math.pow(Math.abs(nx - 0.5) * 2, 1.65);
    return 20 + edge * 26;
  };
  if (pile) {
    for (let c = 0; c < COLS; c++) {
      const nx = c / (COLS - 1);
      const edge = Math.pow(Math.abs(nx - 0.5) * 2, 1.55);
      pile[c] = 11 + edge * 18 + Math.sin(nx * 12 + 0.6) * 3.6 + Math.sin(nx * 27) * 1.4;
      pileBack[c] = 18 + edge * 24 + Math.sin(nx * 9 + 2.2) * 4.8 + Math.cos(nx * 19) * 1.8;
    }
  }

  if (ridges) {
    for (let r = 0; r < ridgeCount; r++) {
      const cap = MAX_DEPTH[r] ?? 5;
      for (let c = 0; c < COLS; c++) {
        const nx = c / (COLS - 1);
        const slopeFactor = Math.max(0.32, 1 - Math.abs(ridges.slopeAt(r, nx)) * 0.22);
        snowDepth[r][c] = cap * 0.58 * slopeFactor * (0.72 + 0.28 * Math.sin(nx * 19 + r * 2.1));
      }
    }
  }

  const pines = ridges
    ? [
        [1, 0.08, 0.62], [1, 0.125, 0.5], [1, 0.86, 0.58],
        [2, 0.18, 0.72], [2, 0.74, 0.68], [2, 0.765, 0.54],
        [3, 0.055, 0.86], [3, 0.078, 0.66], [3, 0.27, 0.74], [3, 0.66, 0.82], [3, 0.91, 0.76],
        [4, 0.14, 1.04], [4, 0.162, 0.78], [4, 0.81, 1.08], [4, 0.835, 0.82], [4, 0.955, 0.96],
      ]
        .filter(([r, x]) => r < ridgeCount && ridges.visibleAt(r, x))
        .map(([r, x, s], i) => ({ r, x, s, phase: seeded(i, 3) * Math.PI * 2 }))
    : [];

  const stars = Array.from({ length: 48 }, (_, i) => ({
    x: seeded(i, 1),
    y: seeded(i, 2) * 0.62,
    r: 0.6 + seeded(i, 3) * 1.15,
    phase: seeded(i, 4) * Math.PI * 2,
    speed: 0.4 + seeded(i, 5) * 0.9,
    base: 0.25 + seeded(i, 6) * 0.55,
  }));

  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = Math.min(2, window.devicePixelRatio || 1);
  let svgRect = ridges ? ridges.svg.getBoundingClientRect() : null;
  const mainEl = document.querySelector(".main-content");
  let contentLeft = width * 0.5;
  let contentRight = width * 0.5;
  let ledges = [];

  // Gently soften snow & stars behind the reading column on subpages
  const columnDim = (x) => {
    if (ridges || contentRight <= contentLeft) return 1;
    const dist = x < contentLeft ? contentLeft - x : x > contentRight ? x - contentRight : 0;
    const t = Math.min(1, dist / 56);
    return 0.16 + 0.84 * t;
  };

  function measureLedges() {
    const prev = new Map(ledges.map((l) => [l.el, l.bins]));
    ledges = [...document.querySelectorAll(".socials a")].map((el) => {
      const rect = el.getBoundingClientRect();
      const inset = Math.min(10, rect.width * 0.14);
      const w = Math.max(8, rect.width - inset * 2);
      const count = Math.max(6, Math.round(w / 4));
      const existing = prev.get(el);
      const bins = existing && existing.length === count ? existing : new Float32Array(count);
      if (!existing) {
        for (let i = 0; i < count; i++) {
          const u = count === 1 ? 0.5 : i / (count - 1);
          bins[i] = Math.sin(u * Math.PI) * (2.0 + seeded(i, rect.left) * 1.4);
        }
      }
      return { el, x: rect.left + inset, y: rect.top, w, bins };
    });
  }

  const spawnFlake = (randomY) => {
    const depth = 0.35 + Math.random() * 0.65;
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -8 - Math.random() * 32,
      vx: (Math.random() - 0.5) * 12,
      vy: 24 + depth * 42 + Math.random() * 14,
      r: 1.0 + depth * 2.1,
      depth,
      alpha: 0.45 + depth * 0.5,
      phase: Math.random() * Math.PI * 2,
      wobble: 10 + Math.random() * 18,
    };
  };

  // Slightly lighter snowfall on subpages so long-form reading stays calm
  const density = ridges ? 1 : 0.72;
  const flakeCount = Math.min(130, Math.max(50, Math.round((width / 11) * density)));
  const flakes = Array.from({ length: flakeCount }, () => spawnFlake(true));
  const cascades = [];

  // Mount boopable minimalist Santa hat onto .personal-info
  const personalInfo = document.querySelector(".personal-info");
  if (personalInfo) {
    const hat = document.createElement("button");
    hat.type = "button";
    hat.className = "santa-hat";
    hat.setAttribute("aria-label", "Wiggle Santa hat");
    hat.innerHTML =
      '<svg viewBox="0 0 64 52" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<defs>' +
      '<linearGradient id="winter-felt" x1="12" y1="8" x2="48" y2="38" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="#c9433c"/><stop offset="62%" stop-color="#a8302b"/><stop offset="100%" stop-color="#87221f"/>' +
      "</linearGradient>" +
      '<linearGradient id="winter-wool" x1="10" y1="28" x2="48" y2="42" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="#fffdf8"/><stop offset="100%" stop-color="#ebe3d5"/>' +
      "</linearGradient></defs>" +
      '<path d="M12 31C11 19 21 7 35 7C46 7 53 15 55 24C52 21 48 19.5 44 21C41 22.2 41 26 42 29L12 31Z" fill="url(#winter-felt)" stroke="rgba(35,18,16,0.35)" stroke-width="1.2" stroke-linejoin="round"/>' +
      '<path d="M29 14C34 15.5 39 19 41 25" stroke="rgba(68,14,12,0.28)" stroke-width="1.4" stroke-linecap="round"/>' +
      '<circle cx="55.5" cy="25.5" r="5" fill="url(#winter-wool)" stroke="rgba(35,18,16,0.25)" stroke-width="1.1"/>' +
      '<rect x="7" y="27.5" width="38" height="9.5" rx="4.75" fill="url(#winter-wool)" stroke="rgba(35,18,16,0.28)" stroke-width="1.15"/>' +
      '<path d="M14 31.2c1.8-.9 3.6-.9 5.4 0m4.8 1.2c1.8-.9 3.6-.9 5.4 0m4.6-1c1.6-.8 3.2-.8 4.8 0" stroke="rgba(165,150,130,0.45)" stroke-width="1" stroke-linecap="round"/>' +
      "</svg>";
    hat.addEventListener("click", () => {
      if (motionMql.matches) return;
      hat.classList.remove("is-booped");
      void hat.offsetWidth;
      hat.classList.add("is-booped");
      const rect = hat.getBoundingClientRect();
      for (let i = 0; i < 16 && cascades.length < 340; i++) {
        cascades.push({
          x: rect.left + rect.width * (0.2 + Math.random() * 0.7),
          y: rect.top + rect.height * (0.35 + Math.random() * 0.4),
          vx: (Math.random() - 0.45) * 95,
          vy: -35 - Math.random() * 75,
          r: 1.1 + Math.random() * 1.6,
          life: 0.9 + Math.random() * 0.9,
          maxLife: 1.8,
        });
      }
    });
    personalInfo.appendChild(hat);
  }

  // Offscreen crescent moon so the halo glows cleanly behind the shadow side
  let moonCanvas = null;
  function drawCrescent(ctx, x, y, r) {
    const size = Math.ceil(r * 4);
    if (!moonCanvas || moonCanvas.width !== size) {
      moonCanvas = document.createElement("canvas");
      moonCanvas.width = moonCanvas.height = size;
      const m = moonCanvas.getContext("2d");
      const half = size / 2;
      m.fillStyle = "#f6f0dc";
      m.beginPath();
      m.arc(half, half, r, 0, Math.PI * 2);
      m.fill();
      m.globalCompositeOperation = "destination-out";
      m.beginPath();
      m.arc(half + r * 0.42, half - r * 0.22, r * 0.88, 0, Math.PI * 2);
      m.fill();
    }
    ctx.drawImage(moonCanvas, x - size / 2, y - size / 2);
  }

  function drawPine(ctx, x, y, s, sway, isDark) {
    ctx.save();
    ctx.translate(x, y + 1);
    ctx.rotate(sway);
    const h = 26 * s;
    const w = 14.5 * s;
    const body = isDark ? "rgba(28, 56, 74, 0.98)" : "rgba(50, 78, 102, 0.9)";
    const cap = isDark ? "rgba(232, 244, 255, 0.84)" : "rgba(255, 255, 255, 0.96)";
    for (let t = 0; t < 3; t++) {
      const ty = -h * (0.2 + t * 0.25);
      const top = -h * (0.58 + t * 0.22);
      const tw = w * (1 - t * 0.22);
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(0, top);
      ctx.lineTo(tw * 0.54, ty);
      ctx.lineTo(-tw * 0.54, ty);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = cap;
      ctx.beginPath();
      ctx.moveTo(0, top);
      ctx.lineTo(tw * 0.3, top + (ty - top) * 0.44);
      ctx.lineTo(0, top + (ty - top) * 0.3);
      ctx.lineTo(-tw * 0.3, top + (ty - top) * 0.44);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  const pointer = { x: -999, y: -999, vx: 0, vy: 0, active: false };

  window.addEventListener("pointermove", (e) => {
    if (pointer.active) {
      pointer.vx = Math.max(-900, Math.min(900, (e.clientX - pointer.x) * 24));
      pointer.vy = Math.max(-900, Math.min(900, (e.clientY - pointer.y) * 24));
    }
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = true;
    if (motionMql.matches) return;

    for (const ledge of ledges) {
      if (pointer.x < ledge.x - 16 || pointer.x > ledge.x + ledge.w + 16 ||
          pointer.y < ledge.y - 16 || pointer.y > ledge.y + 18) continue;
      for (let i = 0; i < ledge.bins.length; i++) {
        const bx = ledge.x + (i / (ledge.bins.length - 1)) * ledge.w;
        const dist = Math.hypot(bx - pointer.x, ledge.y - pointer.y);
        if (dist < 22 && ledge.bins[i] > 0.35) {
          const shed = ledge.bins[i] * (1 - dist / 24) * 0.72;
          ledge.bins[i] -= shed;
          if (shed > 0.4 && cascades.length < 260) {
            cascades.push({
              x: bx, y: ledge.y - ledge.bins[i],
              vx: pointer.vx * 0.14 + (Math.random() - 0.5) * 40,
              vy: -18 - Math.random() * 45,
              r: 1.1 + Math.random() * 1.4, life: 0.9 + Math.random() * 0.8, maxLife: 1.7,
            });
          }
        }
      }
    }
  }, { passive: true });

  window.addEventListener("pointerleave", () => {
    pointer.active = false;
    pointer.vx = pointer.vy = 0;
  });

  // Gentle local snow swirl when clicking open space
  document.addEventListener("click", (e) => {
    if (motionMql.matches || e.target.closest("a, button, summary, iframe")) return;
    for (const f of flakes) {
      const dx = f.x - e.clientX;
      const dy = f.y - e.clientY;
      const dist = Math.max(40, Math.hypot(dx, dy));
      if (dist < 320) {
        const k = Math.pow(1 - dist / 320, 1.15);
        f.vx += ((-dy / dist) * 190 + (dx / dist) * 90) * k;
        f.vy += (-200 + (Math.random() - 0.5) * 80) * k;
      }
    }
  });

  // Shake snow off a hovered/focused Strava ridge
  if (ridges) {
    ridges.links.forEach((link, r) => {
      const shake = () => {
        if (motionMql.matches || !svgRect) return;
        const row = snowDepth[r];
        for (let c = 0; c < COLS; c += 2) {
          if (row[c] <= 0.8) continue;
          row[c] *= 0.35;
          if (c + 1 < COLS) row[c + 1] *= 0.4;
          if (Math.random() < 0.62 && cascades.length < 320) {
            const nx = c / (COLS - 1);
            cascades.push({
              x: svgRect.left + nx * svgRect.width,
              y: ridges.yAt(r, nx, svgRect) - 2,
              vx: (Math.random() - 0.5) * 58,
              vy: -24 - Math.random() * 62,
              r: 1.1 + Math.random() * 1.7, life: 1.0 + Math.random() * 1.1, maxLife: 2.1,
            });
          }
        }
      };
      link.addEventListener("pointerenter", shake);
      link.addEventListener("focus", shake);
    });
  }

  let elapsed = 0;
  let rafId = null;
  let lastTime = 0;
  const reducedAtLoad = motionMql.matches;

  function render(dt) {
    const isDark = darkMql.matches;

    if (dt > 0) {
      elapsed += dt;
      pointer.vx *= 0.86;
      pointer.vy *= 0.86;

      for (let r = 0; r < ridgeCount; r++) {
        const row = snowDepth[r];
        for (let c = 1; c < COLS - 1; c++) {
          row[c] += ((row[c - 1] + row[c + 1]) * 0.5 - row[c]) * 0.03;
        }
      }
      if (pile) {
        for (let c = 1; c < COLS - 1; c++) {
          pile[c] += ((pile[c - 1] + pile[c + 1]) * 0.5 - pile[c]) * 0.025;
        }
        if (pointer.active && pointer.y > height - 48) {
          const center = Math.round(Math.min(1, Math.max(0, pointer.x / Math.max(1, width))) * (COLS - 1));
          for (let k = -4; k <= 4; k++) {
            const idx = center + k;
            if (idx < 0 || idx >= COLS || pile[idx] <= 3) continue;
            const shed = (1 - Math.abs(k) / 5) * 0.45 * dt * 20;
            pile[idx] = Math.max(3, pile[idx] - shed);
            if (Math.random() < 0.25 && cascades.length < 220) {
              cascades.push({
                x: (idx / (COLS - 1)) * width,
                y: height - pile[idx],
                vx: pointer.vx * 0.1 + (Math.random() - 0.5) * 45,
                vy: -24 - Math.random() * 48,
                r: 1.0 + Math.random() * 1.4, life: 0.7 + Math.random() * 0.7, maxLife: 1.4,
              });
            }
          }
        }
      }

      const wind = Math.sin(elapsed * 0.32) * 14 + (pointer.active ? (pointer.x / width - 0.5) * 16 : 0);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.vx += (wind * f.depth + Math.sin(elapsed * 1.15 + f.phase) * f.wobble - f.vx) * Math.min(1, dt * 1.9);
        f.vy += (24 + f.depth * 42 - f.vy) * Math.min(1, dt * 1.5);
        if (pointer.active) {
          const dx = f.x - pointer.x;
          const dy = f.y - pointer.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 9200 && d2 > 4) {
            const d = Math.sqrt(d2);
            const k = 1 - d / 96;
            f.vx += (dx / d) * k * 180 * dt + pointer.vx * 0.018 * k;
            f.vy += (dy / d) * k * 100 * dt + pointer.vy * 0.012 * k;
          }
        }
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.x < -12) f.x = width + 10;
        if (f.x > width + 12) f.x = -10;

        let settled = false;
        if (f.vy > 0 && f.depth > 0.55) {
          for (const ledge of ledges) {
            if (f.x >= ledge.x && f.x <= ledge.x + ledge.w && f.y >= ledge.y - 2 && f.y <= ledge.y + 4) {
              const bi = Math.round(((f.x - ledge.x) / ledge.w) * (ledge.bins.length - 1));
              if (Math.random() < 0.34 && ledge.bins[bi] < 4.2) {
                ledge.bins[bi] = Math.min(4.2, ledge.bins[bi] + 0.55);
                if (bi > 0) ledge.bins[bi - 1] = Math.min(4.2, ledge.bins[bi - 1] + 0.28);
                if (bi < ledge.bins.length - 1) ledge.bins[bi + 1] = Math.min(4.2, ledge.bins[bi + 1] + 0.28);
                settled = true;
                break;
              }
            }
          }
        }
        if (!settled && ridges && svgRect && f.vy > 0 && f.y >= svgRect.top) {
          const nx = Math.min(1, Math.max(0, (f.x - svgRect.left) / Math.max(1, svgRect.width)));
          const col = Math.round(nx * (COLS - 1));
          for (let r = 0; r < ridgeCount; r++) {
            if (!ridges.visibleAt(r, nx)) continue;
            const ry = ridges.yAt(r, nx, svgRect);
            if (f.y >= ry - snowDepth[r][col] && f.y <= ry + 6 && Math.random() < 0.42) {
              const row = snowDepth[r];
              const cap = MAX_DEPTH[r] ?? 5;
              const amt = 0.55 + f.r * 0.22;
              for (let k = -2; k <= 2; k++) {
                const idx = col + k;
                if (idx >= 0 && idx < COLS) {
                  row[idx] = Math.min(cap, row[idx] + amt * (k === 0 ? 1 : Math.abs(k) === 1 ? 0.6 : 0.25));
                }
              }
              settled = true;
              break;
            }
          }
        }
        if (!settled && pile && f.vy > 0) {
          const nx = Math.min(1, Math.max(0, f.x / Math.max(1, width)));
          const col = Math.round(nx * (COLS - 1));
          if (f.y >= height - pile[col] && Math.random() < 0.45) {
            const cap = pileCap(nx);
            const amt = 0.4 + f.r * 0.18;
            for (let k = -2; k <= 2; k++) {
              const idx = col + k;
              if (idx >= 0 && idx < COLS) {
                pile[idx] = Math.min(cap, pile[idx] + amt * (k === 0 ? 1 : Math.abs(k) === 1 ? 0.6 : 0.25));
              }
            }
            settled = true;
          }
        }
        if (settled || f.y > height + 10) flakes[i] = spawnFlake(false);
      }

      for (let i = cascades.length - 1; i >= 0; i--) {
        const p = cascades[i];
        p.life -= dt;
        if (p.life <= 0) { cascades.splice(i, 1); continue; }
        p.vy += 170 * dt;
        p.vx *= 0.985;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }

    // 1. Sky: stars + crescent moon (dark) or soft winter sun (light)
    sky.setTransform(dpr, 0, 0, dpr, 0, 0);
    sky.clearRect(0, 0, width, height);
    const moonX = width * (ridges ? (width < 600 ? 0.82 : 0.84) : 0.9);
    const moonY = Math.max(58, height * 0.14);
    const showMoon = ridges || moonX - contentRight > 72;
    if (isDark) {
      for (const s of stars) {
        const sx = s.x * width;
        const tw = 0.65 + 0.35 * Math.sin(elapsed * s.speed + s.phase);
        const dim = ridges ? 1 : 0.72 * columnDim(sx);
        sky.fillStyle = `rgba(226, 238, 255, ${(s.base * tw * dim).toFixed(3)})`;
        sky.beginPath();
        sky.arc(sx, s.y * height, s.r, 0, Math.PI * 2);
        sky.fill();
      }
      if (showMoon) {
        const halo = sky.createRadialGradient(moonX, moonY, 6, moonX, moonY, 72);
        halo.addColorStop(0, "rgba(244, 238, 218, 0.24)");
        halo.addColorStop(0.5, "rgba(186, 214, 246, 0.08)");
        halo.addColorStop(1, "rgba(186, 214, 246, 0)");
        sky.fillStyle = halo;
        sky.beginPath();
        sky.arc(moonX, moonY, 72, 0, Math.PI * 2);
        sky.fill();
        drawCrescent(sky, moonX, moonY, 17);
      }
    } else if (showMoon) {
      const sun = sky.createRadialGradient(moonX, moonY, 4, moonX, moonY, 120);
      sun.addColorStop(0, "rgba(255, 252, 244, 0.95)");
      sun.addColorStop(0.22, "rgba(255, 248, 232, 0.52)");
      sun.addColorStop(0.6, "rgba(240, 245, 255, 0.14)");
      sun.addColorStop(1, "rgba(240, 245, 255, 0)");
      sky.fillStyle = sun;
      sky.beginPath();
      sky.arc(moonX, moonY, 120, 0, Math.PI * 2);
      sky.fill();
    }

    // 2. Ridge snowdrifts, pines, pill caps, flakes, and powder bursts
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, width, height);

    if (ridges && svgRect) {
      for (let r = 0; r < ridgeCount; r++) {
        // Fade snowdrifts & pines in softly alongside ride-backdrop's fill fade
        const reveal = reducedAtLoad ? 1 : Math.min(1, Math.max(0, (elapsed - (1.1 + r * 0.18)) / 0.95));
        if (reveal <= 0.01) continue;
        g.save();
        g.globalAlpha = reveal;
        const row = snowDepth[r];
        const alpha = isDark ? 0.36 + r * 0.14 : 0.62 + r * 0.095;
        g.fillStyle = isDark
          ? `rgba(232, 243, 255, ${alpha.toFixed(3)})`
          : `rgba(255, 255, 255, ${alpha.toFixed(3)})`;

        const pts = [];
        const flush = () => {
          if (pts.length < 2) { pts.length = 0; return; }
          g.beginPath();
          g.moveTo(pts[0].x, pts[0].y + 1.2);
          for (const pt of pts) g.lineTo(pt.x, pt.y - pt.d);
          for (let i = pts.length - 1; i >= 0; i--) g.lineTo(pts[i].x, pts[i].y + 1.4);
          g.closePath();
          g.fill();
          pts.length = 0;
        };
        for (let c = 0; c < COLS; c++) {
          const nx = c / (COLS - 1);
          if (ridges.visibleAt(r, nx) && row[c] > 0.25) {
            pts.push({ x: svgRect.left + nx * svgRect.width, y: ridges.yAt(r, nx, svgRect), d: row[c] });
          } else {
            flush();
          }
        }
        flush();

        for (const p of pines) {
          if (p.r !== r) continue;
          const sway = motionMql.matches ? 0 : Math.sin(elapsed * 0.9 + p.phase) * 0.03;
          drawPine(g, svgRect.left + p.x * svgRect.width, ridges.yAt(r, p.x, svgRect), p.s, sway, isDark);
        }
        g.restore();
      }
    } else if (pile) {
      const drawDrift = (row, fill, stroke) => {
        g.beginPath();
        g.moveTo(0, height + 2);
        for (let c = 0; c < COLS; c++) {
          g.lineTo((c / (COLS - 1)) * width, height - row[c]);
        }
        g.lineTo(width, height + 2);
        g.closePath();
        g.fillStyle = fill;
        g.fill();
        if (stroke) {
          g.beginPath();
          for (let c = 0; c < COLS; c++) {
            const x = (c / (COLS - 1)) * width;
            const y = height - row[c];
            if (c === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
          g.strokeStyle = stroke;
          g.lineWidth = 1.5;
          g.stroke();
        }
      };
      drawDrift(
        pileBack,
        isDark ? "rgba(30, 52, 76, 0.94)" : "rgba(196, 214, 234, 0.88)",
        isDark ? "rgba(185, 210, 238, 0.36)" : "rgba(255, 255, 255, 0.8)"
      );
      drawDrift(
        pile,
        isDark ? "rgba(44, 72, 102, 0.97)" : "rgba(255, 255, 255, 0.98)",
        isDark ? "rgba(232, 243, 255, 0.9)" : "rgba(138, 164, 194, 0.42)"
      );
    }

    g.fillStyle = isDark ? "rgba(238, 246, 255, 0.9)" : "rgba(255, 255, 255, 0.96)";
    for (const ledge of ledges) {
      const bins = ledge.bins;
      g.beginPath();
      g.moveTo(ledge.x, ledge.y + 0.8);
      for (let i = 0; i < bins.length; i++) {
        const u = bins.length === 1 ? 0.5 : i / (bins.length - 1);
        g.lineTo(ledge.x + u * ledge.w, ledge.y - bins[i] * Math.pow(Math.sin(u * Math.PI), 0.45));
      }
      g.lineTo(ledge.x + ledge.w, ledge.y + 0.8);
      g.closePath();
      g.fill();
    }

    for (const f of flakes) {
      const dim = columnDim(f.x);
      g.fillStyle = isDark
        ? `rgba(236, 245, 255, ${(f.alpha * dim).toFixed(3)})`
        : `rgba(255, 255, 255, ${(Math.min(1, f.alpha + 0.16) * dim).toFixed(3)})`;
      g.beginPath();
      g.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      g.fill();
      if (!isDark && f.r > 1.35) {
        g.strokeStyle = `rgba(92, 122, 158, ${(f.alpha * 0.36 * dim).toFixed(3)})`;
        g.lineWidth = 0.7;
        g.stroke();
      }
    }

    for (const p of cascades) {
      const a = Math.max(0, Math.min(1, p.life / p.maxLife));
      g.fillStyle = isDark
        ? `rgba(240, 248, 255, ${(a * 0.92).toFixed(3)})`
        : `rgba(255, 255, 255, ${(a * 0.98).toFixed(3)})`;
      g.beginPath();
      g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      g.fill();
    }
  }

  function resize() {
    const prevW = width || window.innerWidth;
    width = window.innerWidth;
    height = window.innerHeight;
    if (prevW > 0 && prevW !== width) {
      const ratio = width / prevW;
      for (const f of flakes) f.x *= ratio;
    }
    dpr = Math.min(2, window.devicePixelRatio || 1);
    skyCanvas.width = snowCanvas.width = Math.round(width * dpr);
    skyCanvas.height = snowCanvas.height = Math.round(height * dpr);
    if (ridges) svgRect = ridges.svg.getBoundingClientRect();
    if (mainEl) {
      const mr = mainEl.getBoundingClientRect();
      contentLeft = mr.left;
      contentRight = mr.right;
    }
    measureLedges();
    render(0);
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    render(dt);
    rafId = requestAnimationFrame(tick);
  }

  function syncLoop() {
    const shouldRun = !motionMql.matches && !document.hidden;
    if (shouldRun && rafId === null) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    } else if (!shouldRun && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
      render(0);
    }
  }

  resize();
  syncLoop();

  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", syncLoop);
  darkMql.addEventListener("change", () => render(0));
  motionMql.addEventListener("change", () => {
    if (motionMql.matches) elapsed = Math.max(elapsed, 4);
    syncLoop();
    render(0);
  });
  document.fonts?.ready.then(() => {
    measureLedges();
    render(0);
  });
  const socials = document.querySelector(".socials");
  if (socials && "ResizeObserver" in window) {
    new ResizeObserver(() => {
      measureLedges();
      if (rafId === null) render(0);
    }).observe(socials);
  }
})();
