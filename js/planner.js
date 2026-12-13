import { uid, todayStr } from './store.js';

export function planWindow() {
  return Array.from({ length: 7 }, (_, i) => todayStr(i));
}

export function cleanPlan(state) {
  const cutoff = todayStr(-1);
  state.plan = (state.plan || []).filter((p) => p.date >= cutoff);
}

export function generatePlan(state) {
  cleanPlan(state);
  const days = planWindow();
  const items = [];

  for (const task of state.tasks) {
    if (task.done || !task.due) continue;
    if (task.due <= days[6]) {
      items.push({
        id: uid(), date: task.due < days[0] ? days[0] : task.due,
        subjectId: task.subjectId, text: `⚔️ ${task.title}`, minutes: 25, done: false, auto: true
      });
    }
  }

  for (const exam of state.exams) {
    if (exam.defeated || !exam.date) continue;
    const subject = state.subjects.find((s) => s.id === exam.subjectId);
    if (!subject) continue;
    const pending = subject.topics.filter((t) => t.status !== 'done');
    if (!pending.length) continue;

    const examIndex = days.indexOf(exam.date);
    const lastIndex = examIndex === -1 ? 6 : Math.max(0, examIndex - 1);
    const slots = days.slice(0, lastIndex + 1);

    pending.forEach((topic, i) => {
      const day = slots[Math.min(slots.length - 1, Math.floor((i * slots.length) / pending.length))];
      items.push({
        id: uid(), date: day, subjectId: subject.id,
        text: `👹 ${subject.name}: ${topic.name}`, minutes: 25, done: false, auto: true
      });
    });
  }

  state.plan = items.concat((state.plan || []).filter((p) => !p.auto));
  return items.length;
}
