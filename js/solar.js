// Zero-dependency solar day-length, longitude, and DST helper.
// Uses no geolocation, network calls, or permission prompts:
//   - Reads the visitor's IANA timezone via Intl.DateTimeFormat and looks up
//     representative [lat, lon] coordinates from a compact built-in table
//     (covering ~115 major zones, plus legacy IANA link aliases).
//   - Falls back to standard-meridian longitude and ~38° N / ~35° S for any
//     unlisted timezone (inferring hemisphere from DST month and zone name).
//   - Reads DST directly from the browser's timezone rules for the given date
//     (Date.prototype.getTimezoneOffset() on the live local path).

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const SOUTH_TZ_RE =
  /^(Australia\/|Antarctica\/|Pacific\/(Auckland|Chatham|Fiji|Tongatapu|Apia|Tahiti|Noumea|Port_Moresby|Guadalcanal)|America\/(Argentina\/|Sao_Paulo|Santiago|Montevideo|Asuncion|Lima|La_Paz|Cordoba|Buenos_Aires)|Africa\/(Johannesburg|Harare|Maputo|Windhoek|Gaborone|Lusaka|Maseru|Mbabane))/;

const TZ_ALIASES = {
  "US/Pacific": "America/Los_Angeles",
  "US/Mountain": "America/Denver",
  "US/Arizona": "America/Phoenix",
  "US/Central": "America/Chicago",
  "US/Eastern": "America/New_York",
  "US/Alaska": "America/Anchorage",
  "US/Hawaii": "Pacific/Honolulu",
  "Canada/Pacific": "America/Vancouver",
  "Canada/Mountain": "America/Edmonton",
  "Canada/Central": "America/Winnipeg",
  "Canada/Eastern": "America/Toronto",
  "Canada/Atlantic": "America/Halifax",
  "Canada/Newfoundland": "America/St_Johns",
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Chongqing": "Asia/Shanghai",
  "Europe/Kiev": "Europe/Kyiv",
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "America/Indianapolis": "America/Indiana/Indianapolis",
  "Australia/ACT": "Australia/Sydney",
  "Australia/NSW": "Australia/Sydney",
  "Australia/Victoria": "Australia/Melbourne",
};

// Representative [latitude, longitude] (degrees, north/east positive) per IANA
// zone. Wide zones use population-centered coordinates (e.g. Los Angeles zone
// covers San Diego to Seattle, centered near California's midpoint).
const TZ_COORDS = {
  // North America
  "Pacific/Honolulu": [21.3, -157.9],
  "America/Anchorage": [61.2, -149.9],
  "America/Los_Angeles": [36.8, -121.2],
  "America/Vancouver": [49.3, -123.1],
  "America/Tijuana": [32.5, -117.0],
  "America/Phoenix": [33.4, -112.1],
  "America/Denver": [39.7, -105.0],
  "America/Boise": [43.6, -116.2],
  "America/Edmonton": [53.5, -113.5],
  "America/Regina": [50.4, -104.6],
  "America/Chicago": [41.9, -87.6],
  "America/Winnipeg": [49.9, -97.1],
  "America/Mexico_City": [19.4, -99.1],
  "America/Monterrey": [25.7, -100.3],
  "America/Cancun": [21.2, -86.8],
  "America/New_York": [40.7, -74.0],
  "America/Toronto": [43.7, -79.4],
  "America/Detroit": [42.3, -83.0],
  "America/Indiana/Indianapolis": [39.8, -86.2],
  "America/Halifax": [44.6, -63.6],
  "America/St_Johns": [47.6, -52.7],
  "America/Puerto_Rico": [18.5, -66.1],
  "America/Santo_Domingo": [18.5, -69.9],
  "America/Havana": [23.1, -82.4],
  "America/Guatemala": [14.6, -90.5],
  "America/Costa_Rica": [9.9, -84.1],
  "America/Panama": [9.0, -79.5],
  // South America
  "America/Bogota": [4.7, -74.1],
  "America/Guayaquil": [-2.2, -79.9],
  "America/Lima": [-12.0, -77.0],
  "America/Caracas": [10.5, -66.9],
  "America/La_Paz": [-16.5, -68.1],
  "America/Manaus": [-3.1, -60.0],
  "America/Santiago": [-33.4, -70.7],
  "America/Asuncion": [-25.3, -57.6],
  "America/Sao_Paulo": [-23.6, -46.6],
  "America/Recife": [-8.0, -34.9],
  "America/Argentina/Buenos_Aires": [-34.6, -58.4],
  "America/Montevideo": [-34.9, -56.2],
  // Europe & Atlantic
  "Atlantic/Azores": [37.7, -25.7],
  "Atlantic/Reykjavik": [64.1, -21.9],
  "Atlantic/Canary": [28.1, -15.4],
  "Europe/Lisbon": [38.7, -9.1],
  "Europe/Dublin": [53.3, -6.3],
  "Europe/London": [51.5, -0.1],
  "Europe/Madrid": [40.4, -3.7],
  "Europe/Paris": [48.9, 2.4],
  "Europe/Brussels": [50.8, 4.4],
  "Europe/Amsterdam": [52.4, 4.9],
  "Europe/Zurich": [47.4, 8.5],
  "Europe/Berlin": [52.5, 13.4],
  "Europe/Rome": [41.9, 12.5],
  "Europe/Vienna": [48.2, 16.4],
  "Europe/Prague": [50.1, 14.4],
  "Europe/Warsaw": [52.2, 21.0],
  "Europe/Budapest": [47.5, 19.0],
  "Europe/Zagreb": [45.8, 16.0],
  "Europe/Belgrade": [44.8, 20.5],
  "Europe/Copenhagen": [55.7, 12.6],
  "Europe/Oslo": [59.9, 10.8],
  "Europe/Stockholm": [59.3, 18.1],
  "Europe/Helsinki": [60.2, 24.9],
  "Europe/Tallinn": [59.4, 24.8],
  "Europe/Riga": [56.9, 24.1],
  "Europe/Vilnius": [54.7, 25.3],
  "Europe/Athens": [38.0, 23.7],
  "Europe/Bucharest": [44.4, 26.1],
  "Europe/Sofia": [42.7, 23.3],
  "Europe/Kyiv": [50.5, 30.5],
  "Europe/Istanbul": [41.0, 29.0],
  "Europe/Minsk": [53.9, 27.6],
  "Europe/Moscow": [55.8, 37.6],
  // Middle East & Africa
  "Africa/Casablanca": [33.6, -7.6],
  "Africa/Accra": [5.6, -0.2],
  "Africa/Algiers": [36.8, 3.1],
  "Africa/Lagos": [6.5, 3.4],
  "Africa/Tunis": [36.8, 10.2],
  "Africa/Johannesburg": [-26.2, 28.0],
  "Africa/Harare": [-17.8, 31.0],
  "Africa/Cairo": [30.0, 31.2],
  "Africa/Nairobi": [-1.3, 36.8],
  "Africa/Addis_Ababa": [9.0, 38.7],
  "Africa/Dar_es_Salaam": [-6.8, 39.3],
  "Africa/Kampala": [0.3, 32.6],
  "Africa/Khartoum": [15.5, 32.6],
  "Asia/Jerusalem": [31.8, 35.2],
  "Asia/Beirut": [33.9, 35.5],
  "Asia/Amman": [32.0, 35.9],
  "Asia/Baghdad": [33.3, 44.4],
  "Asia/Riyadh": [24.7, 46.7],
  "Asia/Kuwait": [29.4, 48.0],
  "Asia/Qatar": [25.3, 51.5],
  "Asia/Tehran": [35.7, 51.4],
  "Asia/Dubai": [25.2, 55.3],
  "Asia/Tbilisi": [41.7, 44.8],
  "Asia/Yerevan": [40.2, 44.5],
  "Asia/Baku": [40.4, 49.9],
  // Asia
  "Asia/Yekaterinburg": [56.8, 60.6],
  "Asia/Karachi": [24.9, 67.0],
  "Asia/Tashkent": [41.3, 69.2],
  "Asia/Almaty": [43.2, 76.9],
  "Asia/Kolkata": [22.6, 88.4],
  "Asia/Colombo": [6.9, 79.9],
  "Asia/Kathmandu": [27.7, 85.3],
  "Asia/Dhaka": [23.8, 90.4],
  "Asia/Novosibirsk": [55.0, 82.9],
  "Asia/Yangon": [16.9, 96.2],
  "Asia/Bangkok": [13.8, 100.5],
  "Asia/Ho_Chi_Minh": [10.8, 106.7],
  "Asia/Jakarta": [-6.2, 106.8],
  "Asia/Kuala_Lumpur": [3.1, 101.7],
  "Asia/Singapore": [1.4, 103.8],
  "Asia/Ulaanbaatar": [47.9, 106.9],
  "Asia/Hong_Kong": [22.3, 114.2],
  "Asia/Makassar": [-5.1, 119.4],
  "Asia/Manila": [14.6, 121.0],
  "Asia/Shanghai": [31.2, 121.5],
  "Asia/Taipei": [25.0, 121.6],
  "Asia/Seoul": [37.6, 127.0],
  "Asia/Vladivostok": [43.1, 131.9],
  "Asia/Tokyo": [35.7, 139.7],
  // Oceania
  "Australia/Perth": [-31.9, 115.9],
  "Australia/Darwin": [-12.5, 130.8],
  "Australia/Adelaide": [-34.9, 138.6],
  "Australia/Brisbane": [-27.5, 153.0],
  "Australia/Melbourne": [-37.8, 145.0],
  "Australia/Sydney": [-33.9, 151.2],
  "Australia/Hobart": [-42.9, 147.3],
  "Pacific/Guam": [13.4, 144.8],
  "Pacific/Port_Moresby": [-9.4, 147.2],
  "Pacific/Auckland": [-36.8, 174.8],
  "Pacific/Fiji": [-18.1, 178.4],
};

const offsetFormatterCache = new Map();
const abbrFormatterCache = new Map();

function parseGmtOffset(text) {
  if (!text || text === "GMT" || text === "UTC") return 0;
  const m = text.match(/([+-])(\d{1,2})(?::?(\d{2}))?/);
  if (!m) return 0;
  const sign = m[1] === "-" ? -1 : 1;
  return sign * (parseInt(m[2], 10) * 60 + parseInt(m[3] || "0", 10));
}

// Minutes east of UTC (e.g. PST = -480, PDT = -420, JST = +540) at local noon
// on (year, month, day), where month is 1–12.
export function getUtcOffsetMinutes(year, month, day, timeZone) {
  if (!timeZone) {
    return -new Date(year, month - 1, day, 12, 0, 0).getTimezoneOffset();
  }
  let fmt = offsetFormatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "shortOffset",
    });
    offsetFormatterCache.set(timeZone, fmt);
  }
  const utcNoon = Date.UTC(year, month - 1, day, 12, 0, 0);
  const first = parseGmtOffset(
    fmt.formatToParts(new Date(utcNoon)).find((p) => p.type === "timeZoneName")?.value
  );
  const approxLocalNoon = utcNoon - first * 60000;
  return parseGmtOffset(
    fmt.formatToParts(new Date(approxLocalNoon)).find((p) => p.type === "timeZoneName")?.value
  );
}

export function getTzAbbr(year, month, day, timeZone) {
  try {
    const key = timeZone || "__local__";
    let fmt = abbrFormatterCache.get(key);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat("en-US", {
        ...(timeZone ? { timeZone } : {}),
        timeZoneName: "short",
      });
      abbrFormatterCache.set(key, fmt);
    }
    const offset = getUtcOffsetMinutes(year, month, day, timeZone);
    const localNoonUtc = Date.UTC(year, month - 1, day, 12, 0, 0) - offset * 60000;
    return fmt.formatToParts(new Date(localNoonUtc)).find((p) => p.type === "timeZoneName")?.value || "";
  } catch {
    return "";
  }
}

export function getLocalTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
}

export function lookupTimeZoneCoords(timeZone) {
  const raw = timeZone || getLocalTimeZone();
  const canonical = TZ_ALIASES[raw] || raw;
  const hit = TZ_COORDS[canonical];
  return hit ? { latitude: hit[0], longitude: hit[1], source: "tz", timeZone: canonical } : null;
}

function estimateFallbackLatitude(janOffset, julOffset, timeZone) {
  if (janOffset > julOffset) return -35;
  const tz = timeZone || getLocalTimeZone();
  return SOUTH_TZ_RE.test(tz) ? -35 : 38;
}

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInYear(year) {
  return isLeapYear(year) ? 366 : 365;
}

export function dayOfYear(year, month, day) {
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / 86400000) + 1;
}

export function dateFromDayOfYear(year, doy) {
  const d = new Date(Date.UTC(year, 0, doy));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

function halfSpanHours(latDeg, declRad, elevDeg) {
  const lat = Math.max(-89.5, Math.min(89.5, latDeg)) * RAD;
  const cosH =
    (Math.sin(elevDeg * RAD) - Math.sin(lat) * Math.sin(declRad)) /
    (Math.cos(lat) * Math.cos(declRad));
  if (cosH <= -1) return 12;
  if (cosH >= 1) return 0;
  return (Math.acos(cosH) * DEG) / 15;
}

export function computeSolarDay({ year, month, day, timeZone, latitude, longitude } = {}) {
  const now = new Date();
  const y = year ?? now.getFullYear();
  const m = month ?? now.getMonth() + 1;
  const d = day ?? now.getDate();

  const doy = dayOfYear(y, m, d);
  const yearDays = daysInYear(y);
  const offsetMin = getUtcOffsetMinutes(y, m, d, timeZone);
  const janOffset = getUtcOffsetMinutes(y, 1, 1, timeZone);
  const julOffset = getUtcOffsetMinutes(y, 7, 1, timeZone);
  const stdOffsetMin = Math.min(janOffset, julOffset);
  const dstMinutes = offsetMin - stdOffsetMin;
  const observesDst = janOffset !== julOffset;

  const tzHit = lookupTimeZoneCoords(timeZone);
  let lat = latitude;
  let lon = longitude;
  let coordSource = "explicit";
  if (lat == null || lon == null) {
    if (tzHit) {
      lat = lat ?? tzHit.latitude;
      lon = lon ?? tzHit.longitude;
      coordSource = "tz";
    } else {
      lat = lat ?? estimateFallbackLatitude(janOffset, julOffset, timeZone);
      lon = lon ?? (stdOffsetMin / 60) * 15;
      coordSource = "fallback";
    }
  }

  // Cooper's solar declination + standard Equation of Time approximation
  const declRad = 23.44 * RAD * Math.sin((2 * Math.PI * (284 + doy)) / yearDays);
  const declDeg = declRad * DEG;
  const B = (2 * Math.PI * (doy - 81)) / yearDays;
  const eotMin = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);

  // offsetMin already includes active DST, so zoneMeridianDeg reflects it too.
  // Subtracting longitude corrects skewed zones (e.g. Madrid, Reykjavik, SF).
  const zoneMeridianDeg = (offsetMin / 60) * 15;
  const lonOffsetMin = (zoneMeridianDeg - lon) * 4;
  const solarNoon = 12 + (lonOffsetMin - eotMin) / 60;

  const halfDay = halfSpanHours(lat, declRad, -0.833);
  const halfCivil = halfSpanHours(lat, declRad, -6);
  const polarState = halfDay >= 11.99 ? "day" : halfDay <= 0.01 ? "night" : "normal";
  const maxAltitude = Math.max(-90, Math.min(90, 90 - Math.abs(lat - declDeg)));

  return {
    year: y,
    month: m,
    day: d,
    doy,
    yearDays,
    latitude: lat,
    longitude: lon,
    coordSource,
    resolvedTimeZone: timeZone || getLocalTimeZone(),
    offsetMin,
    stdOffsetMin,
    dstMinutes,
    isDst: dstMinutes > 0,
    observesDst,
    tzAbbr: getTzAbbr(y, m, d, timeZone),
    solarNoon,
    halfDay,
    halfCivil,
    dayLength: halfDay * 2,
    sunrise: solarNoon - halfDay,
    sunset: solarNoon + halfDay,
    civilDawn: solarNoon - halfCivil,
    civilDusk: solarNoon + halfCivil,
    polarState,
    maxAltitude,
  };
}
