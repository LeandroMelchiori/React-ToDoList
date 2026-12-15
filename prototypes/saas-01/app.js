const byId = id => document.getElementById(id);
const empty = new URLSearchParams(location.search).has('vacio');
const tasks = empty ? [] : [
  { name: 'Enviar propuesta del taller', due: true, done: false },
  { name: 'Revisar el presupuesto', due: false, done: false, block: [840, 870] },
  { name: 'Confirmar los materiales', due: false, done: true }
];
const meeting = empty ? null : [660, 705];
let editing = null;
let previous = null;
let trigger = null;
const modal = byId('dialog');
const time = minutes => [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, '0')).join(':');
function node(tag, text, cls) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function announce(message) { byId('status').textContent = message; }
function render() {
  byId('list').replaceChildren();
  byId('empty').hidden = tasks.length > 0;
  for (const task of tasks) {
    const item = node('li', '', task.done ? 'done' : '');
    const label = node('label', '', 'task-name');
    const check = node('input');
    check.type = 'checkbox';
    check.checked = task.done;
    label.append(check, node('span', task.name, 'name'));
    const state = node('p', task.done ? 'Completada' : 'Pendiente', 'meta');
    check.onchange = () => {
      task.done = check.checked;
      item.classList.toggle('done', task.done);
      state.textContent = task.done ? 'Completada' : 'Pendiente';
      reserve.hidden = task.done;
      announce(task.name + ' · ' + state.textContent);
    };
    const row = node('div', '', 'row');
    const info = node('div');
    if (task.due) info.append(node('p', 'Vence hoy', 'meta due'));
    if (task.block) info.append(node('p', 'Reservado · ' + task.block.map(time).join('–'), 'meta'));
    info.append(state);
    const reserve = node('button', task.block ? 'Cambiar reserva' : 'Reservar bloque');
    reserve.hidden = task.done;
    reserve.onclick = () => openForm(task, reserve);
    row.append(info, reserve);
    item.append(label, row);
    byId('list').append(item);
  }
  byId('undo').hidden = !previous;
}
if (meeting) {
  const card = node('div', '', 'event');
  card.append(node('strong', meeting.map(time).join('–')), node('p', 'Reunión de diseño'));
  byId('event').append(card);
} else byId('event').textContent = 'Tenés la agenda libre.';
function field(text, input) {
  const label = node('label', text);
  label.append(input);
  byId('fields').append(label);
}
function openForm(task, button) {
  trigger = button;
  editing = task;
  byId('fields').replaceChildren();
  byId('error').textContent = '';
  byId('title').textContent = task ? 'Reservar bloque' : 'Crear tarea';
  byId('confirm').textContent = task ? 'Confirmar reserva' : 'Crear tarea';
  const input = node('input');
  input.required = true;
  input.id = 'value';
  if (task) {
    byId('fields').append(node('p', task.name));
    input.type = 'time';
    input.value = time(task.block?.[0] ?? 540);
    field('Inicio de hoy', input);
    const duration = node('select');
    duration.id = 'duration';
    for (const minutes of [15, 30, 45, 60]) duration.add(new Option(minutes + ' minutos', minutes));
    duration.value = task.block ? task.block[1] - task.block[0] : 30;
    field('Duración', duration);
  } else { input.maxLength = 120; field('Nombre', input); }
  modal.showModal();
  input.focus();
}
byId('create').onclick = () => openForm(null, byId('create'));
byId('cancel').onclick = () => modal.close();
modal.onclose = () => { if (trigger?.isConnected) trigger.focus(); };
byId('form').onsubmit = event => {
  event.preventDefault();
  const value = byId('value').value.trim();
  if (!value) { byId('error').textContent = 'Escribí un nombre.'; return; }
  let task = editing;
  if (task) {
    const [h, m] = value.split(':').map(Number);
    const start = h * 60 + m;
    const end = start + Number(byId('duration').value);
    const occupied = [meeting, ...tasks.filter(t => t !== task).map(t => t.block)].filter(Boolean);
    if (end > 1440 || occupied.some(([a,b]) => start < b && end > a)) {
      byId('error').textContent = 'Ese intervalo no está libre hoy. Elegí otro horario.';
      return;
    }
    previous = { task, block: task.block };
    task.block = [start, end];
    announce('Bloque reservado de ' + time(start) + ' a ' + time(end) + '.');
  } else {
    task = { name: value, due: false, done: false };
    tasks.unshift(task);
    announce('Tarea creada.');
  }
  modal.close();
  render();
  trigger = byId('list').children[tasks.indexOf(task)].querySelector('button');
  trigger.focus();
};
byId('undo').onclick = () => {
  const { task, block } = previous;
  task.block = block;
  previous = null;
  render();
  byId('list').children[tasks.indexOf(task)].querySelector('input').focus();
  announce('Reserva deshecha.');
};
byId('theme').onclick = () => {
  const dark = document.documentElement.classList.toggle('dark');
  byId('theme').textContent = dark ? 'Modo claro' : 'Modo oscuro';
};
render();
