import { todayStr, uid } from './store.js';

export const TASK_XP = { easy: 15, medium: 30, hard: 60 };
export const TASK_XP_LABEL = { easy: 'Fácil · 15 XP', medium: 'Media · 30 XP', hard: 'Difícil · 60 XP' };
export const TOPIC_DONE_XP = 20;
export const POMO_XP = 15;
export const BOSS_XP = 100;

export function totalXpForLevel(level) {
  return 50 * (level - 1) * (level - 1);
}

export function levelFromXp(xp) {
  return Math.floor(Math.sqrt(xp / 50)) + 1;
}

export function levelProgress(xp) {
  const level = levelFromXp(xp);
  const base = totalXpForLevel(level);
  const next = totalXpForLevel(level + 1);
  return { level, inLevel: xp - base, needed: next - base, pct: Math.min(100, Math.round(((xp - base) / (next - base)) * 100)) };
}

export function bumpHistory(state, field, amount) {
  const d = state.daily.date;
  if (!d) return;
  if (!state.history[d]) state.history[d] = { xp: 0, minutes: 0, cards: 0, tasks: 0 };
  state.history[d][field] = (state.history[d][field] || 0) + amount;
}

export function ensureDaily(state) {
  const today = todayStr();
  if (state.daily.date === today) return;
  state.daily = { date: today, xp: 0, minutes: 0, cards: 0, tasks: 0, claimed: [] };
}

export function dailyQuests(state) {
  const goal = state.settings;
  return [
    { id: 'q_pomo', icon: '⏳', name: `Entrena ${goal.pomoWork} min con Pomodoro`, field: 'minutes', target: goal.pomoWork, reward: 40 },
    { id: 'q_cards', icon: '🃏', name: 'Repasa 10 tarjetas del Dojo', field: 'cards', target: 10, reward: 30 },
    { id: 'q_tasks', icon: '⚔️', name: 'Completa 2 misiones', field: 'tasks', target: 2, reward: 30 }
  ];
}

const STREAK_REWARD_COINS = 10;

export function addXp(state, amount, reason = '') {
  ensureDaily(state);
  const before = levelFromXp(state.xp);
  state.xp += amount;
  state.daily.xp += amount;
  bumpHistory(state, 'xp', amount);
  const after = levelFromXp(state.xp);
  const result = { leveledUp: after > before, level: after, reason, amount };

  if (state.daily.xp >= state.settings.dailyGoalXp && state.streak.lastGoalDay !== state.daily.date) {
    const yesterday = todayStr(-1);
    const beforeYesterday = todayStr(-2);
    if (state.streak.lastGoalDay === yesterday) {
      state.streak.count += 1;
    } else if (state.streak.lastGoalDay === beforeYesterday && state.streak.freezes > 0) {
      state.streak.freezes -= 1;
      state.streak.count += 1;
      result.freezeUsed = true;
    } else {
      state.streak.count = 1;
    }
    state.streak.lastGoalDay = state.daily.date;
    state.player.coins += STREAK_REWARD_COINS;
    result.streakUp = true;
    result.streakCount = state.streak.count;
  }
  return result;
}

export const ACHIEVEMENTS = [
  { id: 'first_task', icon: '⚔️', name: 'Primera sangre', desc: 'Completa tu primera misión' },
  { id: 'tasks_25', icon: '🗡️', name: 'Aventurero', desc: 'Completa 25 misiones' },
  { id: 'streak_3', icon: '🔥', name: 'Llama viva', desc: 'Racha de 3 días' },
  { id: 'streak_7', icon: '☄️', name: 'Semana legendaria', desc: 'Racha de 7 días' },
  { id: 'streak_30', icon: '🌟', name: 'Mes de acero', desc: 'Racha de 30 días' },
  { id: 'level_5', icon: '🛡️', name: 'Caballero', desc: 'Alcanza el nivel 5' },
  { id: 'level_10', icon: '👑', name: 'Leyenda', desc: 'Alcanza el nivel 10' },
  { id: 'pomos_10', icon: '⏳', name: 'Maestro del foco', desc: 'Completa 10 Pomodoros' },
  { id: 'pomos_50', icon: '🧙', name: 'Archimago del foco', desc: 'Completa 50 Pomodoros' },
  { id: 'cards_50', icon: '🃏', name: 'Aprendiz del Dojo', desc: 'Repasa 50 tarjetas' },
  { id: 'cards_200', icon: '🐉', name: 'Domador del Dojo', desc: 'Repasa 200 tarjetas' },
  { id: 'world_clear', icon: '🚩', name: 'Conquistador', desc: 'Termina todos los temas de una asignatura (mín. 3)' },
  { id: 'boss_slayer', icon: '👹', name: 'Cazador de jefes', desc: 'Derrota tu primer examen' }
];

export function achievementCheckers(state) {
  return {
    first_task: state.tasks.filter((t) => t.done).length >= 1,
    tasks_25: state.tasks.filter((t) => t.done).length >= 25,
    streak_3: state.streak.count >= 3,
    streak_7: state.streak.count >= 7,
    streak_30: state.streak.count >= 30,
    level_5: levelFromXp(state.xp) >= 5,
    level_10: levelFromXp(state.xp) >= 10,
    pomos_10: state.pomos >= 10,
    pomos_50: state.pomos >= 50,
    cards_50: state.cardsReviewed >= 50,
    cards_200: state.cardsReviewed >= 200,
    world_clear: state.subjects.some((s) => s.topics.length >= 3 && s.topics.every((t) => t.status === 'done')),
    boss_slayer: state.exams.some((e) => e.defeated)
  };
}

export function checkAchievements(state) {
  const checks = achievementCheckers(state);
  const unlocked = [];
  for (const a of ACHIEVEMENTS) {
    if (checks[a.id] && !state.achievements[a.id]) {
      state.achievements[a.id] = todayStr();
      unlocked.push(a);
    }
  }
  return unlocked;
}

export function dueCards(state) {
  const today = todayStr();
  return state.cards.filter((c) => (c.due || '') <= today);
}

export function subjectProgress(subject) {
  if (!subject.topics.length) return { done: 0, total: 0, pct: 0 };
  const done = subject.topics.filter((t) => t.status === 'done').length;
  return { done, total: subject.topics.length, pct: Math.round((done / subject.topics.length) * 100) };
}

export function newCard(subjectId, front, back) {
  return { id: uid(), subjectId, front, back, ease: 2.5, interval: 0, due: todayStr(), reps: 0 };
}

export function gradeCard(card, grade, today = todayStr()) {
  if (grade === 'again') {
    card.ease = Math.max(1.3, card.ease - 0.2);
    card.interval = 0;
    card.reps = 0;
    card.due = today;
  } else if (grade === 'hard') {
    card.ease = Math.max(1.3, card.ease - 0.15);
    card.interval = card.interval === 0 ? 1 : Math.max(1, Math.round(card.interval * 1.2));
    card.reps += 1;
    card.due = todayStr(card.interval);
  } else if (grade === 'good') {
    card.interval = card.interval === 0 ? 1 : card.interval === 1 ? 3 : Math.round(card.interval * card.ease);
    card.reps += 1;
    card.due = todayStr(card.interval);
  } else {
    card.ease += 0.15;
    card.interval = card.interval === 0 ? 3 : Math.round(card.interval * card.ease * 1.3);
    card.reps += 1;
    card.due = todayStr(card.interval);
  }
  return card;
}
