import {
  load, save, uid, todayStr, daysBetween, SUBJECT_COLORS, exportJson, importJson, resetAll, fromProgressCode, toProgressCode
} from './store.js';
import { planWindow, generatePlan } from './planner.js';
import { buildQuiz } from './quiz.js';
import {
  TASK_XP, TASK_XP_LABEL, TOPIC_DONE_XP, POMO_XP, BOSS_XP,
  levelFromXp, levelProgress, ensureDaily, dailyQuests, addXp, bumpHistory,
  ACHIEVEMENTS, checkAchievements, dueCards, subjectProgress, newCard, gradeCard
} from './gamify.js';
import {
  el, panel, xpBar, fieldRow, toast, modal, confirmDialog, closeModal,
  fmtDate, daysUntil, mmss, beep
} from './ui.js';

let state = load();
let tab = 'dash';

const TABS = [
  { id: 'dash', label: '🗺️ Aventura' },
  { id: 'week', label: '🗓️ Semana' },
  { id: 'worlds', label: '📚 Mundos' },
  { id: 'quests', label: '⚔️ Misiones' },
  { id: 'training', label: '🧠 Entrenar' },
  { id: 'bosses', label: '👹 Jefes' },
  { id: 'achievements', label: '🏆 Logros' }
];

const TITLES = ['Novato', 'Aprendiz', 'Escudero', 'Caballero', 'Paladín', 'Mago', 'Archimago', 'Leyenda'];
const AVATARS = ['🐣', '⚔️', '🛡️', '🏹', '🧙', '🦅', '🐉', '👑'];

function avatarFor(level) { return AVATARS[Math.min(AVATARS.length - 1, Math.floor((level - 1) / 3))]; }
function titleFor(level) { return TITLES[Math.min(TITLES.length - 1, Math.floor((level - 1) / 2))]; }

function subjectById(id) { return state.subjects.find((s) => s.id === id); }
function subjectColor(id) { return subjectById(id)?.color || '#94a1c9'; }

function persist() { save(state); }

function reward(result) {
  if (!result) return;
  if (result.streakUp) toast(`🔥 ¡Racha de ${result.streakCount} día(s)! +monedas`, 'good');
  if (result.freezeUsed) toast('🧊 Usaste un congelamiento de racha', 'info');
  if (result.leveledUp) toast(`⬆️ ¡NIVEL ${result.level}! ${titleFor(result.level)}`, 'good');
}

function gainXp(amount, reason) {
  reward(addXp(state, amount, reason));
}

function afterMutation() {
  claimDailyQuests();
  const unlocked = checkAchievements(state);
  for (const a of unlocked) toast(`🏆 Logro: ${a.icon} ${a.name}`, 'good');
  persist();
  render();
}

function claimDailyQuests() {
  for (const q of dailyQuests(state)) {
    const value = state.daily[q.field] || 0;
    if (value >= q.target && !state.daily.claimed.includes(q.id)) {
      state.daily.claimed.push(q.id);
      state.player.coins += 5;
      gainXp(q.reward, 'misión diaria');
      toast(`✅ Misión diaria: ${q.name} (+${q.reward} XP)`, 'good');
    }
  }
}

/* ================= topbar / tabs ================= */

function renderTopbar() {
  const lp = levelProgress(state.xp);
  document.getElementById('topbar').replaceChildren(
    el('div', { class: 'player-card' },
      el('div', { class: 'avatar', text: avatarFor(lp.level), 'aria-hidden': 'true' }),
      el('div', { class: 'player-main' },
        el('div', { class: 'player-name' },
          el('span', { class: 'lvl', text: `Nv.${lp.level} ${state.player.name}` }),
          el('span', { class: 'panel-sub', text: titleFor(lp.level) })
        ),
        xpBar(lp.pct, `${lp.inLevel}/${lp.needed} XP`)
      ),
      el('div', { class: 'stat-chips' },
        el('span', { class: 'chip chip-fire', text: `🔥${state.streak.count}` }),
        el('span', { class: 'chip chip-coin', text: `🪙${state.player.coins}` }),
        el('span', { class: 'chip chip-ice', text: `🧊${state.streak.freezes}` })
      )
    )
  );
}

function renderTabs() {
  const overdue = state.tasks.filter((t) => !t.done && t.due && t.due < todayStr()).length;
  const due = dueCards(state).length;
  const planToday = (state.plan || []).filter((p) => p.date === todayStr() && !p.done).length;
  const badges = { training: due, quests: overdue, week: planToday };
  document.getElementById('tabs').replaceChildren(
    ...TABS.map((t) => {
      const btn = el('button', { class: `tab${tab === t.id ? ' active' : ''}`, type: 'button', text: t.label, onclick: () => { tab = t.id; render(); } });
      if (badges[t.id] > 0) btn.append(el('span', { class: 'dot', text: String(badges[t.id]) }));
      return btn;
    })
  );
}

/* ================= pantallas ================= */

function screenDash() {
  const lp = levelProgress(state.xp);
  const today = state.history[todayStr()] || { xp: 0, minutes: 0, cards: 0, tasks: 0 };

  const questRows = dailyQuests(state).map((q) => {
    const value = Math.min(state.daily[q.field] || 0, q.target);
    const claimed = state.daily.claimed.includes(q.id);
    return el('div', { class: 'row' },
      el('span', { text: q.icon }),
      el('div', { class: 'row-main quest-progress' },
        el('div', { class: 'row-title', text: `${claimed ? '✅ ' : ''}${q.name}` }),
        xpBar((value / q.target) * 100)
      ),
      el('span', { class: 'tag', text: `${value}/${q.target}` })
    );
  });

  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = todayStr(-i);
    const [y, m, day] = d.split('-').map(Number);
    const label = new Date(Date.UTC(y, m - 1, day)).toLocaleDateString('es-ES', { weekday: 'short', timeZone: 'UTC' });
    days.push({ label, xp: state.history[d]?.xp || 0 });
  }
  const maxXp = Math.max(50, ...days.map((d) => d.xp));
  const chart = el('div', { class: 'week-chart' },
    ...days.map((d) => el('div', { class: 'week-col' },
      el('div', { class: 'week-bar', style: `height:${Math.max(3, Math.round((d.xp / maxXp) * 70))}px`, title: `${d.xp} XP` }),
      el('span', { class: 'week-day', text: d.label })
    ))
  );

  const due = dueCards(state).length;
  const openTasks = state.tasks.filter((t) => !t.done).length;

  return [
    panel('Tu héroe', '🧙',
      el('div', { class: 'hero-day' },
        el('div', { class: 'avatar', style: 'width:56px;height:56px;font-size:28px', text: avatarFor(lp.level) }),
        el('div', {},
          el('p', { class: 'row-title', text: `${state.player.name} · Nivel ${lp.level}` }),
          el('p', { class: 'panel-sub', text: `${titleFor(lp.level)} · ${state.xp} XP totales` })
        )
      ),
      el('div', { class: 'stack', style: 'margin-top:10px' }, xpBar(lp.pct, `${lp.inLevel}/${lp.needed} XP al Nv.${lp.level + 1}`))
    ),
    panel('Misiones diarias', '📜', ...questRows),
    panel('Actividad (7 días)', '📈',
      chart,
      el('p', { class: 'panel-sub', style: 'margin-top:8px', text: `Hoy: ${today.xp} XP · ${today.minutes} min · ${today.cards} tarjetas · ${today.tasks} misiones` })
    ),
    panel('Estado del reino', '🏰',
      el('div', { class: 'stat-chips' },
        el('span', { class: 'chip', text: `🔥 Racha: ${state.streak.count} días` }),
        el('span', { class: 'chip', text: `🃏 ${due} tarjetas pendientes` }),
        el('span', { class: 'chip', text: `⚔️ ${openTasks} misiones abiertas` })
      )
    )
  ];
}

function screenWorlds() {
  const screens = [];

  const addForm = el('form', { class: 'form-row', onsubmit: (e) => {
    e.preventDefault();
    const name = e.target.elements['s-name'].value.trim();
    if (!name) return;
    state.subjects.push({ id: uid(), name, color: e.target.elements['s-color'].value, topics: [] });
    e.target.reset();
    afterMutation();
  } },
    el('input', { name: 's-name', placeholder: 'Nombre de la asignatura', required: true, maxlength: '40' }),
    el('select', { name: 's-color', 'aria-label': 'Color' },
      ...SUBJECT_COLORS.map((c) => el('option', { value: c.hex, text: c.name }))
    ),
    el('button', { class: 'btn btn-primary', type: 'submit', text: 'Añadir' })
  );
  screens.push(panel('Nueva asignatura', '➕', addForm));

  if (!state.subjects.length) {
    screens.push(panel('Mundos', '📚', el('p', { class: 'empty', text: 'Aún no hay asignaturas. ¡Crea tu primer mundo!' })));
    return screens;
  }

  for (const subject of state.subjects) {
    const prog = subjectProgress(subject);
    const topicRows = subject.topics.map((t) => {
      const labels = { todo: 'PENDIENTE', learning: 'EN CURSO', done: 'HECHO' };
      const cycle = { todo: 'learning', learning: 'done', done: 'todo' };
      return el('div', { class: 'row' },
        el('button', {
          class: `status-cycle st-${t.status}`, type: 'button', text: labels[t.status],
          onclick: () => {
            const next = cycle[t.status];
            if (next === 'done' && t.status !== 'done' && !t.rewarded) {
              t.rewarded = true;
              gainXp(TOPIC_DONE_XP, 'tema dominado');
            }
            t.status = next;
            afterMutation();
          }
        }),
        el('div', { class: 'row-main' }, el('div', { class: 'row-title', text: t.name })),
        el('button', {
          class: 'btn btn-ghost btn-small', type: 'button', text: '🗑', 'aria-label': `Borrar ${t.name}`,
          onclick: async () => {
            if (await confirmDialog(`¿Borrar el tema "${t.name}"?`)) {
              subject.topics = subject.topics.filter((x) => x.id !== t.id);
              afterMutation();
            }
          }
        })
      );
    });

    const topicForm = el('form', { class: 'form-row', onsubmit: (e) => {
      e.preventDefault();
      const name = e.target.elements['t-name'].value.trim();
      if (!name) return;
      subject.topics.push({ id: uid(), name, status: 'todo', rewarded: false });
      afterMutation();
    } },
      el('input', { name: 't-name', placeholder: 'Nuevo tema…', required: true, maxlength: '60' }),
      el('button', { class: 'btn btn-small btn-primary', type: 'submit', text: '＋ Tema' })
    );

    const conquered = prog.total > 0 && prog.done === prog.total;
    screens.push(panel(null,
      el('div', { class: 'panel-head' },
        el('h2', {}, el('span', { class: 'color-dot', style: `background:${subject.color}` }), ` ${subject.name}`),
        el('button', {
          class: 'btn btn-ghost btn-small', type: 'button', text: '🗑',
          onclick: async () => {
            if (await confirmDialog(`¿Borrar "${subject.name}" con sus ${prog.total} temas, misiones y tarjetas?`, 'Borrar')) {
              state.subjects = state.subjects.filter((s) => s.id !== subject.id);
              state.tasks = state.tasks.filter((t) => t.subjectId !== subject.id);
              state.cards = state.cards.filter((c) => c.subjectId !== subject.id);
              state.exams = state.exams.filter((e) => e.subjectId !== subject.id);
              afterMutation();
            }
          }
        })
      ),
      el('p', { class: 'panel-sub' }, `${prog.done}/${prog.total} temas${conquered ? ' · 🚩 ¡MUNDO CONQUISTADO!' : ''}`),
      xpBar(prog.pct),
      el('div', { style: 'margin-top:8px' }, ...topicRows, topicRows.length ? null : el('p', { class: 'empty', text: 'Sin temas todavía' })),
      el('div', { style: 'margin-top:8px' }, topicForm)
    ));
  }
  return screens;
}

function screenQuests() {
  const screens = [];
  const addForm = el('form', { class: 'stack', onsubmit: (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const title = f['q-title'].value.trim();
    if (!title) return;
    state.tasks.push({
      id: uid(), title, subjectId: f['q-subject'].value || null,
      due: f['q-due'].value || null, difficulty: f['q-diff'].value,
      done: false, rewarded: false, doneAt: null
    });
    afterMutation();
  } },
    fieldRow('Qué hay que hacer', el('input', { name: 'q-title', placeholder: 'Ej: Ejercicios 1-10 pág. 54', required: true, maxlength: '80' })),
    el('div', { class: 'form-row' },
      fieldRow('Asignatura', el('select', { name: 'q-subject' },
        el('option', { value: '', text: '— ninguna —' }),
        ...state.subjects.map((s) => el('option', { value: s.id, text: s.name }))
      )),
      fieldRow('Límite', el('input', { name: 'q-due', type: 'date' }))
    ),
    fieldRow('Dificultad', el('select', { name: 'q-diff' },
      ...Object.keys(TASK_XP).map((d) => el('option', { value: d, text: TASK_XP_LABEL[d] }))
    )),
    el('button', { class: 'btn btn-primary', type: 'submit', text: '⚔️ Añadir misión' })
  );
  screens.push(panel('Nueva misión', '📜', addForm));

  const open = state.tasks.filter((t) => !t.done).sort((a, b) => (a.due || '9999') < (b.due || '9999') ? -1 : 1);
  const done = state.tasks.filter((t) => t.done).slice(-8).reverse();

  const taskRow = (t) => {
    const left = t.due ? daysUntil(t.due) : null;
    let dueTag = null;
    if (t.due) {
      if (!t.done && left < 0) dueTag = el('span', { class: 'tag tag-overdue', text: `⚠️ ${fmtDate(t.due)}` });
      else if (!t.done && left === 0) dueTag = el('span', { class: 'tag tag-due', text: 'HOY' });
      else if (!t.done && left === 1) dueTag = el('span', { class: 'tag tag-due', text: 'MAÑANA' });
      else dueTag = el('span', { class: 'tag', text: fmtDate(t.due) });
    }
    return el('div', { class: `row${t.done ? ' done' : ''}${!t.done && left < 0 ? ' overdue' : ''}` },
      el('button', {
        class: 'btn btn-small', type: 'button', text: t.done ? '✅' : '⬜', 'aria-label': t.done ? 'Reabrir' : 'Completar',
        onclick: () => {
          t.done = !t.done;
          if (t.done && !t.rewarded) {
            t.rewarded = true;
            t.doneAt = todayStr();
            state.daily.tasks = (state.daily.tasks || 0) + 1;
            bumpHistory(state, 'tasks', 1);
            gainXp(TASK_XP[t.difficulty] || 15, 'misión completada');
          }
          afterMutation();
        }
      }),
      el('div', { class: 'row-main' },
        el('div', { class: 'row-title', text: t.title }),
        el('div', { class: 'row-meta' },
          t.subjectId && subjectById(t.subjectId)
            ? el('span', { class: 'color-dot', style: `background:${subjectColor(t.subjectId)};width:10px;height:10px;vertical-align:middle` })
            : null,
          ` ${TASK_XP[t.difficulty]} XP `,
          dueTag
        )
      ),
      el('button', {
        class: 'btn btn-ghost btn-small', type: 'button', text: '🗑', 'aria-label': `Borrar ${t.title}`,
        onclick: async () => { if (await confirmDialog(`¿Borrar la misión "${t.title}"?`)) { state.tasks = state.tasks.filter((x) => x.id !== t.id); afterMutation(); } }
      })
    );
  };

  screens.push(panel(`Misiones abiertas (${open.length})`, '⚔️',
    ...open.map(taskRow), open.length ? null : el('p', { class: 'empty', text: 'Ninguna misión abierta. ¡Añade una!' })
  ));
  if (done.length) screens.push(panel('Completadas', '🏁', ...done.map(taskRow)));
  return screens;
}

/* ---------- entrenamiento ---------- */

const pomo = { mode: 'work', remaining: null, running: false, timer: null, completed: 0 };

function pomoReset(mode = 'work') {
  pomo.mode = mode;
  pomo.remaining = (mode === 'work' ? state.settings.pomoWork : state.settings.pomoBreak) * 60;
  pomo.running = false;
  if (pomo.timer) { clearInterval(pomo.timer); pomo.timer = null; }
}

function pomoFinish() {
  if (pomo.mode === 'work') {
    pomo.completed += 1;
    state.pomos += 1;
    state.daily.minutes = (state.daily.minutes || 0) + state.settings.pomoWork;
    bumpHistory(state, 'minutes', state.settings.pomoWork);
    state.sessions.push({ date: todayStr(), minutes: state.settings.pomoWork });
    beep(3);
    gainXp(POMO_XP, 'pomodoro');
    afterMutation();
    pomoReset('break');
    pomo.running = true;
    pomo.timer = setInterval(pomoTick, 1000);
    toast(`⏳ ¡Pomodoro completado! Descansa ${state.settings.pomoBreak} min`, 'good');
  } else {
    beep(2);
    toast('💪 ¡Descanso terminado! A por otro bloque', 'info');
    pomoReset('work');
  }
  render();
}

function pomoTick() {
  pomo.remaining -= 1;
  if (pomo.remaining <= 0) { pomoFinish(); return; }
  const display = document.getElementById('pomo-display');
  if (display) {
    display.textContent = mmss(pomo.remaining);
    if (pomo.remaining <= 3) beep(1);
  }
}

function pomoToggle() {
  if (pomo.remaining == null) pomoReset('work');
  pomo.running = !pomo.running;
  if (pomo.running) {
    pomo.timer = setInterval(pomoTick, 1000);
  } else if (pomo.timer) {
    clearInterval(pomo.timer);
    pomo.timer = null;
  }
  render();
}

function pomoSkip() {
  pomoFinish();
}

function pomodoroSection() {
  if (pomo.remaining == null) pomoReset('work');
  const isWork = pomo.mode === 'work';
  return panel('Técnica Pomodoro', '⏳',
    el('div', { class: 'timer-phase', text: isWork ? '⚔️ FOCO — estudia sin parar' : '☕ DESCANSO — levántate y estira' }),
    el('div', { id: 'pomo-display', class: `timer-display${isWork ? '' : ' break'}`, text: mmss(pomo.remaining) }),
    el('div', { class: 'timer-actions' },
      el('button', { class: 'btn btn-primary', type: 'button', text: pomo.running ? '⏸ Pausa' : '▶ Empezar', onclick: pomoToggle }),
      el('button', { class: 'btn', type: 'button', text: '↺ Reiniciar', onclick: () => { pomoReset(pomo.mode); render(); } }),
      el('button', { class: 'btn btn-ghost', type: 'button', text: '⏭ Saltar fase', onclick: pomoSkip })
    ),
    el('p', { class: 'panel-sub', style: 'text-align:center;margin-top:10px' },
      `🍅 Pomodoros hoy: ${pomo.completed} · totales: ${state.pomos} · +${POMO_XP} XP por bloque`)
  );
}

const review = { queue: [], idx: 0, revealed: false, finished: 0 };

function startReview() {
  review.queue = dueCards(state).map((c) => c.id);
  review.idx = 0;
  review.revealed = false;
  review.finished = 0;
  render();
}

function dojoSection() {
  if (review.queue.length && review.idx < review.queue.length) {
    const card = state.cards.find((c) => c.id === review.queue[review.idx]);
    if (!card) { review.idx += 1; return dojoSection(); }
    return panel(`Tarjeta ${review.idx + 1} de ${review.queue.length}`, '🃏',
      el('div', { class: 'flashcard' },
        el('div', { text: card.front }),
        review.revealed ? el('div', { class: 'answer', text: card.back }) : null
      ),
      review.revealed
        ? el('div', { class: 'grade-row' },
            el('button', { class: 'btn g-again', type: 'button', text: '😖 Otra vez', onclick: () => gradeNow('again') }),
            el('button', { class: 'btn g-hard', type: 'button', text: '😅 Difícil', onclick: () => gradeNow('hard') }),
            el('button', { class: 'btn g-good', type: 'button', text: '🙂 Bien', onclick: () => gradeNow('good') }),
            el('button', { class: 'btn g-easy', type: 'button', text: '😎 Fácil', onclick: () => gradeNow('easy') })
          )
        : el('div', { class: 'grade-row' },
            el('button', { class: 'btn btn-primary', type: 'button', text: '👁 Ver respuesta', onclick: () => { review.revealed = true; render(); } }),
            el('button', { class: 'btn btn-ghost', type: 'button', text: '✋ Terminar', onclick: () => { review.queue = []; render(); } })
          ),
      el('p', { class: 'panel-sub', style: 'text-align:center' }, `Próxima revisión según tu respuesta · +2 XP por tarjeta`)
    );
  }

  if (review.queue.length && review.idx >= review.queue.length) {
    const summary = review.finished;
    review.queue = [];
    return panel('Sesión terminada', '🎉',
      el('p', { class: 'modal-text', text: `¡Has repasado ${summary} tarjeta(s)! El algoritmo ya programó cuándo volver a verlas.` }),
      el('div', { class: 'timer-actions' }, el('button', { class: 'btn btn-primary', type: 'button', text: 'Volver al Dojo', onclick: render }))
    );
  }

  const due = dueCards(state);
  const addForm = el('form', { class: 'stack', onsubmit: (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const front = f['c-front'].value.trim();
    const back = f['c-back'].value.trim();
    if (!front || !back) return;
    state.cards.push(newCard(f['c-subject'].value || null, front, back));
    afterMutation();
  } },
    fieldRow('Asignatura', el('select', { name: 'c-subject' },
      el('option', { value: '', text: '— general —' }),
      ...state.subjects.map((s) => el('option', { value: s.id, text: s.name }))
    )),
    fieldRow('Pregunta (anverso)', el('textarea', { name: 'c-front', rows: '2', required: true, maxlength: '200' })),
    fieldRow('Respuesta (reverso)', el('textarea', { name: 'c-back', rows: '2', required: true, maxlength: '200' })),
    el('button', { class: 'btn btn-primary', type: 'submit', text: '＋ Añadir tarjeta' })
  );

  return panel('Dojo de tarjetas', '🥋',
    el('p', { class: 'panel-sub' },
      `Repetición espaciada: repites hoy ${due.length} tarjeta(s). El algoritmo decide cuándo repasar cada una según cuánto la dominas.`),
    el('div', { class: 'timer-actions', style: 'margin:10px 0' },
      el('button', { class: 'btn btn-primary', type: 'button', text: `🥋 Estudiar (${due.length})`, onclick: startReview, disabled: due.length === 0 })
    ),
    addForm
  );
}

function gradeNow(grade) {
  const card = state.cards.find((c) => c.id === review.queue[review.idx]);
  if (card) {
    gradeCard(card, grade);
    state.cardsReviewed += 1;
    state.daily.cards = (state.daily.cards || 0) + 1;
    bumpHistory(state, 'cards', 1);
    gainXp(2, 'repaso');
    review.finished += 1;
    afterMutation();
  }
  review.idx += 1;
  review.revealed = false;
  render();
}

function screenTraining() {
  let sub = screenTraining.sub || 'pomo';
  const switcher = el('div', { class: 'subtabs' },
    el('button', { class: `subtab${sub === 'pomo' ? ' active' : ''}`, type: 'button', text: '⏳ Pomodoro', onclick: () => { screenTraining.sub = 'pomo'; render(); } }),
    el('button', { class: `subtab${sub === 'dojo' ? ' active' : ''}`, type: 'button', text: '🃏 Dojo', onclick: () => { screenTraining.sub = 'dojo'; render(); } }),
    el('button', { class: `subtab${sub === 'examen' ? ' active' : ''}`, type: 'button', text: '📝 Examen', onclick: () => { screenTraining.sub = 'examen'; render(); } })
  );
  const sections = { pomo: pomodoroSection, dojo: dojoSection, examen: quizSection };
  return [switcher, sections[sub]()];
}

/* ---------- jefes ---------- */

function screenBosses() {
  const addForm = el('form', { class: 'stack', onsubmit: (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const title = f['e-title'].value.trim();
    const date = f['e-date'].value;
    if (!title || !date) return;
    state.exams.push({ id: uid(), title, subjectId: f['e-subject'].value || null, date, defeated: false });
    afterMutation();
  } },
    fieldRow('Nombre del examen', el('input', { name: 'e-title', placeholder: 'Ej: Examen de Mate — Temas 1-3', required: true, maxlength: '80' })),
    el('div', { class: 'form-row' },
      fieldRow('Asignatura', el('select', { name: 'e-subject' },
        el('option', { value: '', text: '— ninguna —' }),
        ...state.subjects.map((s) => el('option', { value: s.id, text: s.name }))
      )),
      fieldRow('Fecha', el('input', { name: 'e-date', type: 'date', required: true }))
    ),
    el('button', { class: 'btn btn-danger', type: 'submit', text: '👹 Invocar jefe' })
  );
  const screens = [panel('Invocar jefe', '👹', addForm)];

  const exams = [...state.exams.filter((e) => !e.defeated).sort((a, b) => (a.date < b.date ? -1 : 1)),
    ...state.exams.filter((e) => e.defeated)];
  if (!exams.length) {
    screens.push(panel('Calendario de jefes', '🗓', el('p', { class: 'empty', text: 'Sin exámenes a la vista. Añade el próximo y prepáralo por temas.' })));
    return screens;
  }

  screens.push(panel('Calendario de jefes', '🗓', ...exams.map((exam) => {
    const left = daysUntil(exam.date);
    const subj = subjectById(exam.subjectId);
    let countdown;
    if (exam.defeated) countdown = el('span', { class: 'tag', text: '☠️ DERROTADO' });
    else if (left < 0) countdown = el('span', { class: 'tag tag-overdue', text: '¡Pasado!' });
    else if (left === 0) countdown = el('span', { class: 'tag tag-overdue', text: '¡HOY!' });
    else if (left === 1) countdown = el('span', { class: 'tag tag-soon', text: 'MAÑANA' });
    else countdown = el('span', { class: `tag${left <= 7 ? ' tag-soon' : ''}`, text: `en ${left} días` });

    const prog = subj ? subjectProgress(subj) : null;
    return el('div', { class: 'row' },
      el('span', { text: exam.defeated ? '☠️' : '👹' }),
      el('div', { class: 'row-main' },
        el('div', { class: 'row-title', text: exam.title }),
        el('div', { class: 'row-meta' },
          subj ? el('span', { class: 'color-dot', style: `background:${subj.color};width:10px;height:10px;vertical-align:middle` }) : null,
          ` ${fmtDate(exam.date)} · `,
          countdown,
          prog ? ` · temas: ${prog.done}/${prog.total}` : ''
        ),
        prog ? xpBar(prog.pct) : null
      ),
      !exam.defeated
        ? el('button', {
            class: 'btn btn-small btn-danger', type: 'button', text: '⚔️',
            'aria-label': `Marcar ${exam.title} como derrotado`,
            onclick: async () => {
              if (await confirmDialog(`¿Marcar "${exam.title}" como derrotado? (+${BOSS_XP} XP)`, '¡Derrotar!')) {
                exam.defeated = true;
                gainXp(BOSS_XP, 'jefe derrotado');
                afterMutation();
              }
            }
          })
        : null,
      el('button', {
        class: 'btn btn-ghost btn-small', type: 'button', text: '🗑', 'aria-label': `Borrar ${exam.title}`,
        onclick: async () => { if (await confirmDialog(`¿Borrar "${exam.title}"?`)) { state.exams = state.exams.filter((x) => x.id !== exam.id); afterMutation(); } }
      })
    );
  })));
  return screens;
}

function screenAchievements() {
  return [panel('Sala de trofeos', '🏆',
    el('div', { class: 'ach-grid' },
      ...ACHIEVEMENTS.map((a) => {
        const unlockedAt = state.achievements[a.id];
        return el('div', { class: `ach${unlockedAt ? '' : ' locked'}` },
          el('div', { class: 'ach-icon', text: unlockedAt ? a.icon : '❓' }),
          el('div', { class: 'ach-name', text: a.name }),
          el('div', { class: 'ach-desc', text: unlockedAt ? `Conseguido: ${fmtDate(unlockedAt)}` : a.desc })
        );
      })
    )
  )];
}

/* ---------- semana / planificador ---------- */

function dayLabel(date) {
  const left = daysUntil(date);
  if (left === 0) return 'HOY';
  if (left === 1) return 'MAÑANA';
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d))
    .toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', timeZone: 'UTC' })
    .toUpperCase();
}

function planRow(item) {
  const subject = subjectById(item.subjectId);
  return el('div', { class: `row${item.done ? ' done' : ''}` },
    el('button', {
      class: 'btn btn-small', type: 'button', text: item.done ? '✅' : '⬜', 'aria-label': 'Completar bloque',
      onclick: () => {
        item.done = !item.done;
        if (item.done && !item.rewarded) {
          item.rewarded = true;
          gainXp(10, 'plan cumplido');
        }
        afterMutation();
      }
    }),
    el('div', { class: 'row-main' },
      el('div', { class: 'row-title', text: item.text }),
      el('div', { class: 'row-meta' },
        subject ? el('span', { class: 'color-dot', style: `background:${subject.color};width:10px;height:10px;vertical-align:middle` }) : null,
        ` ${item.minutes} min`
      )
    ),
    el('button', {
      class: 'btn btn-ghost btn-small', type: 'button', text: '🗑', 'aria-label': `Quitar ${item.text}`,
      onclick: async () => {
        if (await confirmDialog(`¿Quitar "${item.text}" del plan?`)) {
          state.plan = state.plan.filter((x) => x.id !== item.id);
          afterMutation();
        }
      }
    })
  );
}

function screenWeek() {
  const days = planWindow();

  const addForm = el('form', { class: 'stack', onsubmit: (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const text = f['p-text'].value.trim();
    if (!text) return;
    state.plan = state.plan || [];
    state.plan.push({
      id: uid(), date: f['p-date'].value, subjectId: f['p-subject'].value || null,
      text, minutes: Number(f['p-min'].value) || 25, done: false, auto: false
    });
    afterMutation();
  } },
    fieldRow('Día', el('select', { name: 'p-date' },
      ...days.map((d) => el('option', { value: d, text: `${dayLabel(d)} · ${fmtDate(d)}` }))
    )),
    el('div', { class: 'form-row' },
      fieldRow('Asignatura', el('select', { name: 'p-subject' },
        el('option', { value: '', text: '— general —' }),
        ...state.subjects.map((s) => el('option', { value: s.id, text: s.name }))
      )),
      fieldRow('Minutos', el('input', { name: 'p-min', type: 'number', min: '5', max: '180', value: '25' }))
    ),
    fieldRow('Qué estudiar', el('input', { name: 'p-text', placeholder: 'Ej: Repasar Tema 3', required: true, maxlength: '80' })),
    el('button', { class: 'btn btn-primary', type: 'submit', text: '＋ Añadir al plan' })
  );

  const sections = days.map((date) => {
    const items = (state.plan || []).filter((p) => p.date === date);
    return panel(null,
      el('div', { class: 'panel-head' },
        el('h2', { text: dayLabel(date) }),
        el('span', { class: 'panel-sub', text: fmtDate(date) })
      ),
      ...items.map(planRow),
      items.length ? null : el('p', { class: 'empty', text: 'Nada planificado' })
    );
  });

  return [
    panel('Plan de la semana', '🗓',
      el('p', { class: 'panel-sub' },
        'Qué estudiar cada día. El plan automático reparte tus misiones pendientes y los temas que faltan antes de cada examen.'),
      el('div', { class: 'timer-actions', style: 'margin:10px 0' },
        el('button', {
          class: 'btn btn-primary', type: 'button', text: '✨ Generar plan automático',
          onclick: async () => {
            if (await confirmDialog('Se regenerarán los bloques automáticos con tus misiones pendientes, temas y exámenes. Los bloques manuales se conservan.', 'Generar')) {
              const n = generatePlan(state);
              if (!n) toast('No había misiones, temas ni exámenes que planificar', 'info');
              afterMutation();
            }
          }
        })
      ),
      addForm
    ),
    ...sections
  ];
}

/* ---------- examen simulado ---------- */

const quizRun = { questions: null, answers: [], idx: 0, picked: null, score: 0, subjectId: null, result: null };

function quizSection() {
  if (quizRun.questions) return quizQuestionSection();
  if (quizRun.result) return quizResultSection();

  const form = el('form', { class: 'stack', onsubmit: (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const subjectId = f['z-subject'].value || null;
    const qs = buildQuiz(state, subjectId, Number(f['z-count'].value) || 10);
    if (!qs) {
      toast('❌ Necesitas al menos 4 tarjetas en esa selección (créalas en el Dojo)', 'bad');
      return;
    }
    Object.assign(quizRun, { questions: qs, answers: [], idx: 0, picked: null, score: 0, subjectId, result: null });
    render();
  } },
    fieldRow('Asignatura', el('select', { name: 'z-subject' },
      el('option', { value: '', text: '— todas —' }),
      ...state.subjects.map((s) => el('option', { value: s.id, text: s.name }))
    )),
    fieldRow('Número de preguntas', el('select', { name: 'z-count' },
      el('option', { value: '5', text: '5 preguntas' }),
      el('option', { value: '10', selected: true, text: '10 preguntas' }),
      el('option', { value: '15', text: '15 preguntas' })
    )),
    el('button', { class: 'btn btn-danger', type: 'submit', text: '📝 Empezar examen' })
  );

  return panel('Modo examen', '📝',
    el('p', { class: 'panel-sub' },
      'Test tipo examen con tus tarjetas: elige la respuesta correcta entre 4 opciones. Las falladas vuelven al repaso de hoy en el Dojo.'),
    form
  );
}

function quizQuestionSection() {
  const q = quizRun.questions[quizRun.idx];
  const total = quizRun.questions.length;
  return panel(`Pregunta ${quizRun.idx + 1} de ${total} · ✅ ${quizRun.score}`, '📝',
    el('div', { class: 'flashcard' }, el('div', { text: q.front })),
    el('div', { class: 'stack' },
      ...q.options.map((opt) => {
        let cls = 'btn';
        let disabled = false;
        if (quizRun.picked != null) {
          disabled = true;
          if (opt === q.correct) cls += ' g-good';
          else if (opt === quizRun.picked) cls += ' g-again';
        }
        return el('button', {
          class: cls, type: 'button', text: opt, disabled,
          onclick: () => {
            if (quizRun.picked != null) return;
            quizRun.picked = opt;
            quizRun.answers.push(opt);
            if (opt === q.correct) quizRun.score += 1;
            render();
          }
        });
      })
    ),
    quizRun.picked != null
      ? el('div', { class: 'timer-actions', style: 'margin-top:10px' },
          el('button', {
            class: 'btn btn-primary', type: 'button',
            text: quizRun.idx + 1 < total ? 'Siguiente ▶' : 'Ver resultado 🏁',
            onclick: () => {
              quizRun.idx += 1;
              quizRun.picked = null;
              if (quizRun.idx >= total) finishQuiz();
              else render();
            }
          })
        )
      : null
  );
}

function finishQuiz() {
  const total = quizRun.questions.length;
  const failedIds = [];
  quizRun.questions.forEach((q, i) => {
    if (quizRun.answers[i] !== q.correct) failedIds.push(q.cardId);
  });
  for (const id of failedIds) {
    const card = state.cards.find((c) => c.id === id);
    if (card) gradeCard(card, 'again');
  }
  const xp = quizRun.score * 3;
  state.quizzes = state.quizzes || [];
  state.quizzes.push({ date: todayStr(), subjectId: quizRun.subjectId, score: quizRun.score, total });
  quizRun.result = { score: quizRun.score, total, failed: failedIds.length, xp };
  quizRun.questions = null;
  quizRun.answers = [];
  if (xp > 0) gainXp(xp, 'examen simulado');
  afterMutation();
}

function quizResultSection() {
  const r = quizRun.result;
  const pct = Math.round((r.score / r.total) * 100);
  const verdict = pct >= 80 ? '🏆 ¡Aprobado con honores!'
    : pct >= 50 ? '⚔️ Aprobado, pero se puede afilar más'
      : '💀 El jefe gana esta vez: repasa los fallos y repite';
  return panel('Resultado del examen', '🏁',
    el('div', { class: 'timer-display', text: `${r.score}/${r.total}` }),
    el('p', { class: 'modal-text', style: 'text-align:center', text: `${verdict} (${pct}%) · +${r.xp} XP` }),
    r.failed > 0
      ? el('p', { class: 'panel-sub', style: 'text-align:center', text: `${r.failed} tarjeta(s) falladas programadas para hoy en el Dojo.` })
      : null,
    el('div', { class: 'timer-actions' },
      el('button', { class: 'btn btn-primary', type: 'button', text: '🔁 Otro examen', onclick: () => { quizRun.result = null; render(); } })
    )
  );
}

/* ---------- ajustes ---------- */

function openSettings() {
  const body = el('form', { class: 'stack', onsubmit: (e) => {
    e.preventDefault();
    const f = e.target.elements;
    state.player.name = f['set-name'].value.trim() || 'Héroe';
    state.settings.dailyGoalXp = Math.max(10, Number(f['set-goal'].value) || 100);
    state.settings.pomoWork = Math.min(120, Math.max(5, Number(f['set-work'].value) || 25));
    state.settings.pomoBreak = Math.min(60, Math.max(1, Number(f['set-break'].value) || 5));
    pomoReset(pomo.mode);
    persist();
    closeModal();
    toast('⚙️ Ajustes guardados', 'good');
    render();
  } },
    fieldRow('Nombre del héroe', el('input', { name: 'set-name', value: state.player.name, maxlength: '20' })),
    fieldRow('Objetivo diario de XP', el('input', { name: 'set-goal', type: 'number', min: '10', max: '500', value: state.settings.dailyGoalXp })),
    el('div', { class: 'form-row' },
      fieldRow('Pomodoro (min)', el('input', { name: 'set-work', type: 'number', min: '5', max: '120', value: state.settings.pomoWork })),
      fieldRow('Descanso (min)', el('input', { name: 'set-break', type: 'number', min: '1', max: '60', value: state.settings.pomoBreak }))
    ),
    el('button', { class: 'btn btn-primary', type: 'submit', text: '💾 Guardar' })
  );

  const tools = el('div', { class: 'stack', style: 'margin-top:12px' },
    el('button', { class: 'btn', type: 'button', text: '📤 Exportar progreso (JSON)', onclick: () => {
      const blob = new Blob([exportJson(state)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = el('a', { href: url, download: `estudio-quest-${todayStr()}.json` });
      a.click();
      URL.revokeObjectURL(url);
    } }),
    el('label', { class: 'btn', style: 'text-align:center' },
      '📥 Importar progreso',
      el('input', {
        type: 'file', accept: 'application/json', style: 'display:none',
        onchange: async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          try {
            state = importJson(await file.text());
            ensureDaily(state);
            pomoReset('work');
            review.queue = [];
            toast('📥 Progreso importado', 'good');
            closeModal();
            render();
          } catch (err) {
            toast(`❌ ${err.message}`, 'bad');
          }
        }
      })
    ),
    el('button', { class: 'btn', type: 'button', text: '📋 Copiar código de progreso', onclick: async () => {
      const code = toProgressCode(exportJson(state));
      try {
        await navigator.clipboard.writeText(code);
        toast('📋 Código copiado: pégalo en el otro dispositivo', 'good');
      } catch {
        modal('Código de progreso', el('textarea', { rows: '6', readonly: true, text: code }), []);
      }
    } }),
    el('button', { class: 'btn', type: 'button', text: '📲 Pegar código de otro dispositivo', onclick: () => {
      const ta = el('textarea', { rows: '6', placeholder: 'Pega aquí el código copiado en el otro dispositivo' });
      modal('Transferir progreso', ta, [
        { label: 'Cancelar', class: 'btn-ghost' },
        { label: 'Importar', class: 'btn-primary', onClick: (close) => {
          try {
            state = importJson(fromProgressCode(ta.value));
            ensureDaily(state);
            pomoReset('work');
            review.queue = [];
            toast('📲 Progreso transferido', 'good');
            close();
            render();
          } catch {
            toast('❌ Código no válido', 'bad');
          }
        } }
      ]);
    } }),
    el('button', { class: 'btn btn-danger', type: 'button', text: '💣 Borrar todo el progreso', onclick: async () => {
      closeModal();
      if (await confirmDialog('Se borrará TODO (nivel, asignaturas, tarjetas, racha). Esta acción no se puede deshacer.', 'Borrar todo')) {
        resetAll();
        state = load();
        ensureDaily(state);
        pomoReset('work');
        review.queue = [];
        tab = 'dash';
        toast('💣 Progreso reiniciado', 'bad');
        render();
      }
    } })
  );

  modal('⚙️ Ajustes', el('div', {}, body, tools), []);
}

/* ================= render ================= */

const SCREENS = {
  dash: screenDash,
  week: screenWeek,
  worlds: screenWorlds,
  quests: screenQuests,
  training: screenTraining,
  bosses: screenBosses,
  achievements: screenAchievements
};

function render() {
  ensureDaily(state);
  renderTopbar();
  renderTabs();
  const screen = document.getElementById('screen');
  screen.replaceChildren(...SCREENS[tab]());
}

/* ================= init ================= */

document.getElementById('btn-settings').addEventListener('click', openSettings);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('js/sw.js').catch(() => {}));
}

ensureDaily(state);
claimDailyQuests();
persist();
render();
