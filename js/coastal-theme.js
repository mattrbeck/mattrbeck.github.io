// Solar schedule and contrast corrections for the shared Coastal Gold palette.
// CSS supplies no-script defaults and derives ridge and UI colors.
import { computeSolarDay } from "./solar.js";

const STORAGE_KEY = "coastal-theme";
const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const linToSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - 0.055);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (t) => t * t * (3 - 2 * t);
// Steeper S-curve for predawn->dawn & dusk->twilight so sky luminance spends
// almost zero time in the mid-gray band between dark and light ink.
const crispEase = (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - 8 * Math.pow(1 - t, 4));
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = (r, g, b) =>
  `#${((1 << 24) | (clamp(Math.round(r), 0, 255) << 16) | (clamp(Math.round(g), 0, 255) << 8) | clamp(Math.round(b), 0, 255)).toString(16).slice(1)}`;

const labCache = new Map();
function toLab(hex) {
  let v = labCache.get(hex);
  if (!v) {
    const [rb, gb, bb] = hexToRgb(hex);
    const r = srgbToLin(rb / 255);
    const g = srgbToLin(gb / 255);
    const b = srgbToLin(bb / 255);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    v = [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
    if (labCache.size > 4096) labCache.clear();
    labCache.set(hex, v);
  }
  return v;
}

export function mixHex(h1, h2, t) {
  if (t <= 0) return h1;
  if (t >= 1) return h2;
  const a = toLab(h1);
  const b = toLab(h2);
  const L = lerp(a[0], b[0], t);
  const A = lerp(a[1], b[1], t);
  const B = lerp(a[2], b[2], t);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return rgbToHex(
    linToSrgb(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) * 255,
    linToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) * 255,
    linToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s) * 255
  );
}

const relLum = (hex) => {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * srgbToLin(r / 255) + 0.7152 * srgbToLin(g / 255) + 0.0722 * srgbToLin(b / 255);
};
const contrast = (y1, y2) => (Math.max(y1, y2) + 0.05) / (Math.min(y1, y2) + 0.05);

// Find the smallest correction instead of jumping a fixed 28% at the
// threshold. Callers supply a fallback that already meets the target.
function adjust(color, toward, passes) {
  if (passes(color)) return color;
  let lo = 0, hi = 1, best = toward;
  for (let i = 0; i < 8; i++) {
    const t = (lo + hi) / 2;
    const candidate = mixHex(color, toward, t);
    if (passes(candidate)) {
      hi = t;
      best = candidate;
    } else {
      lo = t;
    }
  }
  return best;
}

const INK_LIGHT = "#f7f5f1";
const INK_DARK = "#141414";
const INK_LIGHT_Y = relLum(INK_LIGHT);
const INK_DARK_Y = relLum(INK_DARK);

const KEYFRAMES = {
  night: {
    sky: ["#081015", "#0f1c25", "#192d3a", "#2c4959"],
    mist: "#25404f",
    ridges: ["#223b49", "#182c38", "#11202a", "#0b161e", "#060c11"],
    sun: { x: 22, y: 78, col: "#b9d2e8", a: 0.0, outer: 0.0, size: 36 },
    stars: 0.85,
    moon: 0.9,
  },
  predawn: {
    sky: ["#1a2936", "#2c4150", "#596a73", "#d4aa95"],
    mist: "#c4a391",
    ridges: ["#a89e98", "#767e80", "#4f5d60", "#303f43", "#182327"],
    sun: { x: 22, y: 76, col: "#ffe3c8", a: 0.28, outer: 0.12, size: 38 },
    stars: 0.18,
    moon: 0.2,
  },
  dawn: {
    sky: ["#d6e1e6", "#e6ecef", "#f3ece4", "#f7e0ce"],
    mist: "#f2e5d9",
    ridges: ["#c7d1cf", "#9cb0ab", "#6d847e", "#455b55", "#263632"],
    sun: { x: 24, y: 72, col: "#fff6e6", a: 0.62, outer: 0.2, size: 42 },
    stars: 0,
    moon: 0,
  },
  midday: {
    sky: ["#dfeaf2", "#eef4f8", "#f6f9fb", "#fafbfc"],
    mist: "#eef3f7",
    ridges: ["#cddbe6", "#a4bbd0", "#7694ac", "#4c6a82", "#2b4154"],
    sun: { x: 52, y: 20, col: "#ffffff", a: 0.45, outer: 0.08, size: 46 },
    stars: 0,
    moon: 0,
  },
  darkDay: {
    sky: ["#131e28", "#1c2b38", "#283c4c", "#425868"],
    mist: "#364a59",
    ridges: ["#344856", "#273844", "#1b2933", "#121d25", "#091016"],
    sun: { x: 52, y: 24, col: "#dce8f2", a: 0.18, outer: 0.06, size: 46 },
    stars: 0,
    moon: 0,
  },
  dusk: {
    sky: ["#c2ced9", "#e2dad0", "#f4d3b4", "#f0b080"],
    mist: "#f0be96",
    ridges: ["#d79a73", "#b67554", "#884e39", "#582f22", "#2d1913"],
    sun: { x: 76, y: 74, col: "#fff3da", a: 0.72, outer: 0.24, size: 44 },
    stars: 0,
    moon: 0,
  },
  twilight: {
    sky: ["#1a2430", "#2a3542", "#4c4a52", "#b37b66"],
    mist: "#96695b",
    ridges: ["#886259", "#5e4a4b", "#3e363c", "#26252b", "#12151a"],
    sun: { x: 78, y: 78, col: "#f0b48a", a: 0.22, outer: 0.08, size: 36 },
    stars: 0.35,
    moon: 0.45,
  },
};
const NIGHT_LATE = { ...KEYFRAMES.night, sun: { ...KEYFRAMES.night.sun, x: 78 } };

function lerpFrame(a, b, t) {
  return {
    sky: a.sky.map((c, i) => mixHex(c, b.sky[i], t)),
    mist: mixHex(a.mist, b.mist, t),
    ridges: a.ridges.map((c, i) => mixHex(c, b.ridges[i], t)),
    sun: {
      x: lerp(a.sun.x, b.sun.x, t),
      y: lerp(a.sun.y, b.sun.y, t),
      col: mixHex(a.sun.col, b.sun.col, t),
      a: lerp(a.sun.a, b.sun.a, t),
      outer: lerp(a.sun.outer, b.sun.outer, t),
      size: lerp(a.sun.size, b.sun.size, t),
    },
    stars: lerp(a.stars, b.stars, t),
    moon: lerp(a.moon, b.moon, t),
  };
}

export function buildSolarSchedule(solar, { clampDark = false } = {}) {
  const { halfDay, halfCivil, maxAltitude, polarState } = solar;
  const noonSunY = lerp(50, 16, clamp((maxAltitude - 15) / 60, 0, 1));
  const dayKey = clampDark ? KEYFRAMES.darkDay : KEYFRAMES.midday;
  const dawnKey = clampDark ? KEYFRAMES.predawn : KEYFRAMES.dawn;
  const duskKey = clampDark ? KEYFRAMES.twilight : KEYFRAMES.dusk;
  const dayAm = { ...dayKey, sun: { ...dayKey.sun, x: 40, y: noonSunY + 6 } };
  const dayPm = { ...dayKey, sun: { ...dayKey.sun, x: 64, y: noonSunY + 6 } };

  if (polarState === "day") {
    const noonFrame = lerpFrame(
      duskKey,
      { ...dayKey, sun: { ...dayKey.sun, y: noonSunY } },
      clamp((maxAltitude - 5) / 30, 0.25, 1)
    );
    return {
      clampDark,
      stops: [
        { dh: -12, frame: duskKey },
        { dh: -6, frame: dawnKey },
        { dh: 0, frame: noonFrame },
        { dh: 6, frame: dayPm },
        { dh: 12, frame: duskKey },
      ],
      presets: { dawn: -8, midday: 0, dusk: 10, night: -12 },
    };
  }

  if (polarState === "night") {
    const noonFrame = lerpFrame(KEYFRAMES.night, KEYFRAMES.twilight, clamp((maxAltitude + 18) / 18, 0.08, 0.72));
    return {
      clampDark,
      stops: [
        { dh: -12, frame: KEYFRAMES.night },
        { dh: -4, frame: KEYFRAMES.night },
        { dh: 0, frame: noonFrame },
        { dh: 4, frame: NIGHT_LATE },
        { dh: 12, frame: NIGHT_LATE },
      ],
      presets: { dawn: -2.2, midday: 0, dusk: 2.2, night: -12 },
    };
  }

  const twi = clamp(halfCivil - halfDay, 0.42, 1.15);
  const halfNight = 12 - halfDay;
  const preOff = Math.min(twi * 0.78, halfNight * 0.34);
  const dawnOff = Math.min(twi * 1.28, halfDay * 0.38);
  const nightOff = Math.min(twi * 3.0, halfNight * 0.84);
  const duskOff = Math.min(twi * 1.22, halfDay * 0.38);
  const twiOff = Math.min(twi * 0.88, halfNight * 0.34);
  const ramp = Math.max(dawnOff + 0.65, Math.min(2.3, halfDay * 0.38));
  const plateau = Math.max(0.08, halfDay - ramp);

  const stops = [
    { dh: -halfDay - nightOff, frame: KEYFRAMES.night },
    { dh: -halfDay - preOff, frame: KEYFRAMES.predawn, crispNext: !clampDark },
    { dh: -halfDay + dawnOff, frame: dawnKey },
  ];
  if (plateau > 0.45) {
    stops.push({ dh: -plateau, frame: dayAm }, { dh: plateau, frame: dayPm });
  } else {
    stops.push({ dh: 0, frame: { ...dayKey, sun: { ...dayKey.sun, y: noonSunY } } });
  }
  stops.push(
    { dh: halfDay - duskOff, frame: duskKey, crispNext: !clampDark },
    { dh: halfDay + twiOff, frame: KEYFRAMES.twilight },
    { dh: halfDay + nightOff, frame: NIGHT_LATE }
  );

  return {
    clampDark,
    stops,
    presets: {
      dawn: -halfDay + dawnOff,
      midday: 0,
      dusk: halfDay - duskOff,
      night: halfDay + Math.min(nightOff + 0.5, halfNight * 0.95),
    },
  };
}

function sampleRaw(solar, hour, stops) {
  const dh = ((((hour - solar.solarNoon) % 24) + 36) % 24) - 12;
  if (dh <= stops[0].dh) return stops[0].frame;
  if (dh >= stops[stops.length - 1].dh) return stops[stops.length - 1].frame;
  for (let i = 0; i < stops.length - 1; i++) {
    if (dh >= stops[i].dh && dh <= stops[i + 1].dh) {
      const u = clamp((dh - stops[i].dh) / (stops[i + 1].dh - stops[i].dh || 1), 0, 1);
      return lerpFrame(stops[i].frame, stops[i + 1].frame, stops[i].crispNext ? crispEase(u) : smoothstep(u));
    }
  }
  return stops[0].frame;
}

export function materializeFrame(raw) {
  // Match the no-script CSS blend before checking the reading colors.
  const midL = toLab(mixHex(raw.sky[1], raw.sky[2], 0.45))[0];
  const darkFactor = crispEase(clamp((0.66 - midL) / 0.16, 0, 1));
  const neutralBase = mixHex("#f9f9fb", "#111116", darkFactor);
  const stops = raw.sky.map((c) => mixHex(neutralBase, c, 0.5));
  const luminances = stops.map(relLum);
  const worst = (ink) => Math.min(...luminances.map((y) => contrast(y, ink)));
  const isDark = worst(INK_LIGHT_Y) > worst(INK_DARK_Y);
  const primary = isDark ? INK_LIGHT : INK_DARK;

  // Test both the bare sky and the strongest sRGB sun overlay at each
  // stop. This also protects the mobile resume as it scrolls under the sun.
  const sun = hexToRgb(raw.sun.col);
  const alpha = Math.round(raw.sun.a * 380) / 1000;
  const illuminated = (color) => rgbToHex(
    ...hexToRgb(color).map((v, i) => lerp(v, sun[i], alpha))
  );
  const inkY = relLum(primary);
  const readable = (bg) => contrast(inkY, relLum(bg)) >= 5;
  const sky = stops.map((color) =>
    adjust(color, isDark ? "#000000" : "#ffffff", (bg) =>
      readable(bg) && readable(illuminated(bg))
    )
  );
  const backgrounds = [...sky, ...sky.map(illuminated)].map(relLum);
  const readableInk = (ink) => {
    const y = relLum(ink);
    return backgrounds.every((bg) => contrast(y, bg) >= 4.7);
  };
  const resumeLink = adjust(
    mixHex(isDark ? "#8ec2e6" : "#1a4f78", primary, 0.18),
    primary,
    readableInk
  );
  const resumeMuted = adjust(
    mixHex(primary, sky[1], isDark ? 0.24 : 0.26),
    primary,
    readableInk
  );

  const vars = {
    "--raw-sky-0": raw.sky[0],
    "--raw-sky-1": raw.sky[1],
    "--raw-sky-2": raw.sky[2],
    "--raw-sky-3": raw.sky[3],
    "--raw-mist": raw.mist,
    "--raw-r0": raw.ridges[0],
    "--raw-r1": raw.ridges[1],
    "--raw-r2": raw.ridges[2],
    "--raw-r3": raw.ridges[3],
    "--raw-r4": raw.ridges[4],
    "--dark-pct": `${(darkFactor * 100).toFixed(1)}%`,
    "--rc": `${lerp(68, 86, darkFactor).toFixed(1)}%`,
    "--sky-stop-2": `${Math.min(80, (isDark && raw.sun.a > 0.12 ? 60 : 68) + 4)}%`,
    "--sun-x": `${raw.sun.x.toFixed(1)}%`,
    "--sun-y": `${raw.sun.y.toFixed(1)}%`,
    "--sun-col": raw.sun.col,
    "--sun-a": `${(alpha * 100).toFixed(1)}%`,
    "--sun-outer-a": `${(raw.sun.outer * 38).toFixed(1)}%`,
    "--sun-size": `${raw.sun.size.toFixed(1)}vw`,
    "--stars-opacity": (raw.stars * 0.56).toFixed(3),
    "--moon-opacity": (raw.moon * 0.68).toFixed(3),
    "--sky-0": sky[0],
    "--sky-1": sky[1],
    "--sky-2": sky[2],
    "--sky-3": sky[3],
    "--resume-link": resumeLink,
    "--resume-muted": resumeMuted,
  };

  return { raw, sky, isDark, primary, resumeLink, resumeMuted, themeColor: sky[0], vars };
}

export function evaluateCoastalGold(solar, hour, schedule = buildSolarSchedule(solar)) {
  return materializeFrame(sampleRaw(solar, hour, schedule.stops));
}

export function framesMatch(a, b) {
  return !!a && !!b && a.sky[0] === b.sky[0] && a.sky[3] === b.sky[3] && a.ridges[4] === b.ridges[4] && Math.abs(a.stars - b.stars) < 0.002;
}

export function syncThemeColorMeta(color, doc = document) {
  const metas = doc.querySelectorAll('meta[name="theme-color"]');
  if (metas.length) {
    metas.forEach((m) => { m.content = color; });
  } else {
    const m = doc.createElement("meta");
    m.name = "theme-color";
    m.content = color;
    doc.head?.appendChild(m);
  }
}

export function persistTheme(theme, osDark = matchMedia("(prefers-color-scheme: dark)").matches) {
  try {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ v: 2, t: Date.now(), offset: new Date().getTimezoneOffset(), d: osDark, k: String(theme.isDark), tc: theme.themeColor, vars: theme.vars })
    );
  } catch (_) {}
}

export function applyCoastalGold(theme, { root = document.documentElement, persist = false, onApply } = {}) {
  root.dataset.dark = String(theme.isDark);
  root.style.colorScheme = theme.isDark ? "dark" : "light";
  for (const [k, v] of Object.entries(theme.vars)) root.style.setProperty(k, v);
  if (root.ownerDocument) syncThemeColorMeta(theme.themeColor, root.ownerDocument);
  if (persist) persistTheme(theme);
  onApply?.(theme);
}

export function createThemeAnimator(refs = {}) {
  let rafId = null;
  let currentRaw = null;
  const cancel = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };
  const set = (target, durationMs = 0, { persist = false } = {}) => {
    cancel();
    if (!currentRaw || durationMs <= 0 || framesMatch(currentRaw, target.raw)) {
      currentRaw = target.raw;
      applyCoastalGold(target, { ...refs, persist });
      return;
    }
    const fromRaw = currentRaw;
    const toRaw = target.raw;
    const start = performance.now();
    const step = (now) => {
      const p = clamp((now - start) / durationMs, 0, 1);
      if (p >= 1) {
        rafId = null;
        currentRaw = toRaw;
        applyCoastalGold(target, { ...refs, persist });
        return;
      }
      currentRaw = lerpFrame(fromRaw, toRaw, easeInOut(p));
      applyCoastalGold(materializeFrame(currentRaw), { ...refs, persist: false });
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
  };
  return { set, cancel, reset: () => { cancel(); currentRaw = null; } };
}

export function startCoastalGold(refs = {}) {
  const darkMql = matchMedia("(prefers-color-scheme: dark)");
  const motionMql = matchMedia("(prefers-reduced-motion: reduce)");
  const animator = createThemeAnimator(refs);
  let lastKey = "";
  let solar = null;
  let schedule = null;

  const update = (durationMs = 0) => {
    const now = new Date();
    const clampDark = darkMql.matches;
    const key = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}:${now.getTimezoneOffset()}:${clampDark}`;
    if (key !== lastKey) {
      lastKey = key;
      solar = computeSolarDay();
      schedule = buildSolarSchedule(solar, { clampDark });
    }
    const theme = evaluateCoastalGold(solar, now.getHours() + now.getMinutes() / 60, schedule);
    animator.set(theme, motionMql.matches ? 0 : durationMs, { persist: true });
  };

  const onDarkChange = () => update(850);
  const onVisible = () => { if (!document.hidden) update(0); };

  update(0);
  const id = setInterval(() => { if (!document.hidden) update(0); }, 60000);
  darkMql.addEventListener("change", onDarkChange);
  document.addEventListener("visibilitychange", onVisible);

  return () => {
    clearInterval(id);
    animator.cancel();
    darkMql.removeEventListener("change", onDarkChange);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
