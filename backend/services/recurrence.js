// Next date for repeating scheduled messages, in the sender's own time zone
// (so "every day at 9 AM" stays 9 AM local time, even across daylight-saving changes).

const partsIn = (date, timeZone) => {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const o = {};
  fmt.formatToParts(date).forEach(p => (o[p.type] = p.value));
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second };
};

// UTC instant for a wall-clock time in a time zone
const zonedToUtc = ({ y, m, d, h, mi, s }, timeZone) => {
  const target = Date.UTC(y, m - 1, d, h, mi, s);
  let guess = target;
  for (let i = 0; i < 4; i++) {
    const p = partsIn(new Date(guess), timeZone);
    const diff = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - target;
    if (!diff) break;
    guess -= diff;
  }
  return new Date(guess);
};

const normalize = (y, m, d) => {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
};
const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const weekday = ({ y, m, d }) => new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday

const step = (p, repeat, anchorDay) => {
  if (repeat === "daily") return { ...p, ...normalize(p.y, p.m, p.d + 1) };
  if (repeat === "weekly") return { ...p, ...normalize(p.y, p.m, p.d + 7) };
  if (repeat === "weekdays") {
    let n = { ...p, ...normalize(p.y, p.m, p.d + 1) };
    while ([0, 6].includes(weekday(n))) n = { ...n, ...normalize(n.y, n.m, n.d + 1) };
    return n;
  }
  if (repeat === "monthly") {
    const ym = normalize(p.y, p.m + 1, 1);
    return { ...p, y: ym.y, m: ym.m, d: Math.min(anchorDay || p.d, daysInMonth(ym.y, ym.m)) };
  }
  return null;
};

const isValidTimeZone = tz => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch (e) {
    return false;
  }
};

// First occurrence after `now`, starting from the last scheduled time
const nextOccurrence = (from, repeat, timeZone = "UTC", anchorDay = null, now = new Date()) => {
  if (!repeat || repeat === "none") return null;
  const tz = isValidTimeZone(timeZone) ? timeZone : "UTC";
  let p = partsIn(from, tz);
  let next = null;
  for (let i = 0; i < 2000; i++) {
    p = step(p, repeat, anchorDay);
    next = zonedToUtc(p, tz);
    if (next > now) return next;
  }
  return next;
};

module.exports = { nextOccurrence, isValidTimeZone, partsIn };
