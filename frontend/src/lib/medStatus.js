// Shared, time-aware medicine status + date helpers for Parent and Family views.
// All dates and times go through Intl so every screen formats them consistently.

const DEFAULT_SCHEDULE = ['08:00'];

const RULE_LABELS = {
  AC: 'before food',
  PC: 'after food',
  HS: 'at bedtime',
};

export function ruleLabel(rule) {
  return RULE_LABELS[rule] || 'daily';
}

function parseMinutes(hhmm) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ''));
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** "07:30" -> "7:30 am" (local, via Intl). */
export function formatTimeLabel(hhmm) {
  const minutes = parseMinutes(hhmm);
  if (minutes === null) return String(hhmm || '');
  const date = new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60);
  return new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }).format(date).toLowerCase();
}

/**
 * One source of truth for "where is today's dose?" across Parent and Family views.
 * States: taken | due | upcoming | empty
 */
export function getDoseStatus(med, now = new Date()) {
  const times = (Array.isArray(med?.schedule_times) && med.schedule_times.length ? med.schedule_times : DEFAULT_SCHEDULE)
    .slice()
    .sort();
  const timeLabel = formatTimeLabel(times[0]);
  const rule = ruleLabel(med?.timing_rule);
  const remaining = Math.max(0, Number(med?.pills_remaining) || 0);

  if (med?.taken_today) {
    return {
      state: 'taken',
      label: 'Taken today',
      shortLabel: 'Taken',
      detail: `${timeLabel} · ${rule}`,
      timeLabel,
      rule,
    };
  }
  if (remaining === 0) {
    return {
      state: 'empty',
      label: 'No tablets left',
      shortLabel: 'No stock',
      detail: 'Refill before today’s dose',
      timeLabel,
      rule,
    };
  }

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const due = times.some((t) => (parseMinutes(t) ?? Number.MAX_SAFE_INTEGER) <= nowMinutes);
  if (due) {
    return {
      state: 'due',
      label: 'Yet to take',
      shortLabel: 'Due now',
      detail: `Due since ${timeLabel} · ${rule}`,
      timeLabel,
      rule,
    };
  }
  return {
    state: 'upcoming',
    label: 'Later today',
    shortLabel: `At ${timeLabel}`,
    detail: `${timeLabel} · ${rule}`,
    timeLabel,
    rule,
  };
}

export function triageLabel(level) {
  if (level === 'RED') return 'Red alert';
  if (level === 'AMBER') return 'Needs attention';
  return 'All clear';
}

/** Parse YYYY-MM-DD as a local calendar day (noon, so time zones never shift it). */
export function parseDateOnly(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr || ''));
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
}

export function formatWeekdayShort(dateStr, fallback = '') {
  const d = parseDateOnly(dateStr);
  if (!d) return fallback;
  return new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(d);
}

export function formatDateShort(dateStr) {
  const d = parseDateOnly(dateStr);
  if (!d) return String(dateStr || '');
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(d);
}

export function formatDateLong(dateStr) {
  const d = parseDateOnly(dateStr);
  if (!d) return String(dateStr || '');
  return new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}

/** Local YYYY-MM-DD key so a call log can be matched to a timeline day. */
export function localDateKey(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function capitalizeFirst(text) {
  const s = String(text || '');
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Keeps dose numbers attached to units so "50 mcg" never splits awkwardly across lines. */
export function formatDoseDisplay(med) {
  const raw = String(med?.dose_display || `${med?.dose_mg ?? ''} mg`).trim();
  return raw.replace(/\s+(mcg|mg|ml|g|iu|units?)\b/gi, '\u00A0$1');
}

/**
 * Everything a strip picture needs, in one place.
 * Slots are ordered: today's dose (or the taken check) → later tablets → used foil slots.
 */
export function getStripSlots(med) {
  const stripSize = Math.max(1, Math.round(Number(med?.strip_size) || 10));
  const remaining = Math.max(0, Math.round(Number(med?.pills_remaining) || 0));
  const takenToday = Boolean(med?.taken_today);
  const hasToday = !takenToday && remaining > 0;
  const todayCount = takenToday || hasToday ? 1 : 0;
  const laterCount = Math.max(0, remaining - (hasToday ? 1 : 0));
  const capacity = Math.max(stripSize, remaining + todayCount);
  const usedCount = Math.max(0, capacity - remaining - todayCount);
  const slots = [];
  if (takenToday) slots.push('taken');
  else if (hasToday) slots.push('today');
  for (let i = 0; i < laterCount; i += 1) slots.push('later');
  for (let i = 0; i < usedCount; i += 1) slots.push('used');
  const perDay = Math.max(
    1,
    Array.isArray(med?.schedule_times) && med.schedule_times.length ? med.schedule_times.length : 1
  );
  const rawDays = Number(med?.days_remaining);
  const days = Math.max(0, Number.isFinite(rawDays) ? rawDays : Math.floor(remaining / perDay));
  return { remaining, stripSize, takenToday, hasToday, laterCount, capacity, usedCount, days, slots };
}

/** Call logs whose local calendar day matches a timeline day's YYYY-MM-DD. */
export function logsForDate(callLogs, date) {
  return (callLogs || []).filter((log) => localDateKey(log.timestamp) === date);
}

/** Symptoms on this day that also appeared on another day of the timeline. */
export function repeatSymptomsForDay(timeline, index) {
  const day = timeline?.[index];
  const symptoms = Array.isArray(day?.symptoms) ? day.symptoms : [];
  const repeats = [];
  for (const symptom of symptoms) {
    const others = (timeline || []).filter(
      (other, idx) =>
        idx !== index && (other.symptoms || []).some((s) => String(s).toLowerCase() === String(symptom).toLowerCase())
    );
    if (others.length) {
      repeats.push({
        symptom,
        days: others.map((o) => `${formatWeekdayShort(o.date, o.day)} ${formatDateShort(o.date)}`),
      });
    }
  }
  return repeats;
}
