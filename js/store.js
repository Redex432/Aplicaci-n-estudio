const KEY = 'estudio-quest-v1';

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function todayStr(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function daysBetween(fromStr, toStr) {
  const [y1, m1, d1] = fromStr.split('-').map(Number);
  const [y2, m2, d2] = toStr.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export const SUBJECT_COLORS = [
  { name: 'Azul', hex: '#29adff' },
  { name: 'Verde', hex: '#00e436' },
  { name: 'Rojo', hex: '#ff004d' },
  { name: 'Naranja', hex: '#ffa300' },
  { name: 'Amarillo', hex: '#ffec27' },
  { name: 'Rosa', hex: '#ff77a8' },
  { name: 'Morado', hex: '#7b2fbe' },
  { name: 'Turquesa', hex: '#29d3b5' }
];

export function defaultState() {
  return {
    version: 1,
    player: { name: 'Héroe', coins: 0 },
    xp: 0,
    streak: { count: 0, lastGoalDay: null, freezes: 1 },
    settings: { dailyGoalXp: 100, pomoWork: 25, pomoBreak: 5 },
    daily: { date: '', xp: 0, minutes: 0, cards: 0, tasks: 0, claimed: [] },
    history: {},
    plan: [],
    quizzes: [],
    subjects: [],
    tasks: [],
    exams: [],
    cards: [],
    sessions: [],
    pomos: 0,
    cardsReviewed: 0,
    achievements: {}
  };
}

function merge(state, fallback) {
  const out = Array.isArray(fallback) ? [...fallback] : { ...fallback };
  for (const key of Object.keys(fallback)) {
    if (state[key] === undefined) continue;
    const f = fallback[key];
    const s = state[key];
    if (f && typeof f === 'object' && !Array.isArray(f)) {
      out[key] = merge(s, f);
    } else {
      out[key] = s;
    }
  }
  return out;
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    return merge(JSON.parse(raw), defaultState());
  } catch {
    return defaultState();
  }
}

export function save(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function resetAll() {
  localStorage.removeItem(KEY);
}

export function exportJson(state) {
  return JSON.stringify(state, null, 2);
}

export function importJson(text) {
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || !('subjects' in parsed)) {
    throw new Error('Archivo no válido: falta el campo "subjects"');
  }
  const state = merge(parsed, defaultState());
  save(state);
  return state;
}

export function toProgressCode(jsonText) {
  const bytes = new TextEncoder().encode(jsonText);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function fromProgressCode(code) {
  const bin = atob(code.trim());
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
