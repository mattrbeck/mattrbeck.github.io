import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSolarDay } from "../js/solar.js";
import { buildSolarSchedule, evaluateCoastalGold } from "../js/coastal-theme.js";

const rgb = (hex) => hex.slice(1).match(/../g).map(pair => parseInt(pair, 16));

function luminance(channels) {
  const [r, g, b] = channels.map((channel) => {
    const v = channel / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

for (const timeZone of ["America/Los_Angeles", "Europe/London", "Australia/Sydney", "Asia/Kolkata"]) {
  test(`minute-by-minute Coastal Gold contrast in ${timeZone}`, () => {
    for (const [month, day] of [[3, 20], [6, 21], [9, 22], [12, 21]]) {
      const solar = computeSolarDay({ year: 2026, month, day, timeZone });
      for (const clampDark of [false, true]) {
        const schedule = buildSolarSchedule(solar, { clampDark });
        for (let minute = 0; minute < 1440; minute++) {
          const { primary, vars } = evaluateCoastalGold(solar, minute / 60, schedule);
          const inks = [primary, vars["--resume-link"], vars["--resume-muted"]].map(c => luminance(rgb(c)));
          const sun = rgb(vars["--sun-col"]);
          const alpha = parseFloat(vars["--sun-a"]) / 100;
          for (let i = 0; i < 4; i++) {
            const stop = rgb(vars[`--sky-${i}`]);
            const glow = stop.map((v, k) => v * (1 - alpha) + sun[k] * alpha);
            for (const bg of [luminance(stop), luminance(glow)]) {
              for (const fg of inks) {
                const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
                if (!(ratio >= 4.5)) assert.fail(`${month}/${day}, minute ${minute}, stop ${i}: ${ratio}`);
              }
            }
          }
        }
      }
    }
  });
}
