export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (value !== false && value != null) node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function xpBar(pct, label = '') {
  const fill = el('div', { class: 'bar-fill', style: `width:${Math.max(0, Math.min(100, pct))}%` });
  if (label) fill.append(el('span', { text: label }));
  return el('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': Math.round(pct) }, fill);
}

export function panel(title, icon = '', ...children) {
  const head = title
    ? el('div', { class: 'panel-head' }, el('h2', {}, icon ? `${icon} ` : '', title))
    : null;
  return el('section', { class: 'panel' }, head, ...children);
}

export function fieldRow(label, input) {
  return el('label', { class: 'field' }, el('span', { class: 'field-label', text: label }), input);
}

export function toast(message, kind = 'info') {
  const root = document.getElementById('toast-root');
  const node = el('div', { class: `toast toast-${kind}`, text: message });
  root.append(node);
  setTimeout(() => node.classList.add('out'), 2600);
  setTimeout(() => node.remove(), 3200);
}

export function closeModal() {
  document.getElementById('modal-root').replaceChildren();
}

export function modal(title, body, buttons = []) {
  closeModal();
  const close = () => closeModal();
  const actions = el('div', { class: 'modal-actions' },
    ...buttons.map((b) => el('button', {
      class: `btn ${b.class || ''}`,
      type: 'button',
      text: b.label,
      onclick: () => (b.onClick ? b.onClick(close) : close())
    }))
  );
  const box = el('div', { class: 'modal-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    el('div', { class: 'modal-head' },
      el('h2', { text: title }),
      el('button', { class: 'btn btn-ghost btn-x', type: 'button', text: '✕', 'aria-label': 'Cerrar', onclick: close })
    ),
    el('div', { class: 'modal-body' }, body),
    actions
  );
  document.getElementById('modal-root').append(el('div', { class: 'modal-backdrop' }, box));
  return close;
}

export function confirmDialog(message, okLabel = 'Sí, hacer') {
  return new Promise((resolve) => {
    modal('¿Seguro?', el('p', { class: 'modal-text', text: message }), [
      { label: 'Cancelar', class: 'btn-ghost' },
      { label: okLabel, class: 'btn-danger', onClick: (close) => { close(); resolve(true); } }
    ]);
    const backdrop = document.querySelector('.modal-backdrop');
    backdrop?.addEventListener('click', (e) => { if (e.target === backdrop) resolve(false); });
  });
}

export function fmtDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function daysUntil(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.UTC(y, m - 1, d) - today) / 86400000);
}

export function mmss(totalSeconds) {
  const m = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const s = String(totalSeconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function beep(times = 2) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < times; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 660;
      gain.gain.setValueAtTime(0.06, ctx.currentTime + i * 0.3);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.3 + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.3);
      osc.stop(ctx.currentTime + i * 0.3 + 0.25);
    }
  } catch {
    /* sin audio disponible */
  }
}
