const $ = id => document.getElementById(id);
const modal = document.querySelector('dialog');
const day = '2026-12-15';
let selected;
let attempt;
let generation = 0;

function text(tag, content, cls) {
  const element = document.createElement(tag);
  element.textContent = content;
  if (cls) element.className = cls;
  return element;
}
async function refresh() {
  const current = ++generation;
  const response = await fetch('/changes', {cache:'no-store'});
  if (!response.ok) throw new Error('No se pudo leer la agenda.');
  const changes = await response.json();
  if (current !== generation) return;
  const latest = new Map();
  for (const {task} of changes) latest.set(task.id, task);
  $('list').replaceChildren();
  $('empty').hidden = latest.size > 0;
  const blocks = [];
  for (const task of latest.values()) {
    const row = document.createElement('li');
    row.append(text('strong', task.title, 'task-name'), text('p', task.completed ? 'Completada' : 'Pendiente', 'meta'));
    if (task.block) {
      row.append(text('p', 'Reservado · ' + task.block.start + '–' + task.block.end, 'meta'));
      if (task.block.date === day) blocks.push(task);
    }
    const action = text('button', task.block ? 'Cambiar reserva' : 'Reservar bloque');
    action.onclick = () => openForm(task);
    row.append(action);
    $('list').append(row);
  }
  blocks.sort((a,b) => a.block.start.localeCompare(b.block.start));
  const next = blocks[0];
  $('event').replaceChildren();
  if (next) {
    const card = text('div', '', 'event');
    card.append(text('strong',next.block.start + '–' + next.block.end),text('p',next.title));
    $('event').append(card);
  } else $('event').textContent = 'Tenés la agenda libre.';
  $('status').textContent = 'Agenda actualizada.';
}
function reload() {
  refresh().catch(error => { $('status').textContent = error.message; });
}
function openForm(task) {
  selected = task;
  attempt = null;
  $('nameField').hidden = $('name').disabled = Boolean(task);
  $('hours').hidden = $('start').disabled = $('end').disabled = !task;
  $('name').value = '';
  $('start').value = task?.block?.start ?? '09:00';
  $('end').value = task?.block?.end ?? '09:30';
  $('title').textContent = task ? 'Reservar · ' + task.title : 'Crear tarea';
  $('confirm').textContent = task ? 'Confirmar reserva' : 'Crear tarea';
  $('error').textContent = '';
  modal.showModal();
  $(task ? 'start' : 'name').focus();
}
$('create').onclick = () => openForm(null);
$('refresh').onclick = reload;
$('cancel').onclick = () => modal.close();
$('theme').onclick = () => {
  $('theme').textContent = document.documentElement.classList.toggle('dark') ? 'Modo claro' : 'Modo oscuro';
};
modal.oncancel = event => { if ($('confirm').disabled) event.preventDefault(); };
document.querySelector('form').onsubmit = async event => {
  event.preventDefault();
  if ($('confirm').disabled) return;
  const body = selected ? {id:selected.id,revision:selected.revision,date:day,start:$('start').value,end:$('end').value} : {title:$('name').value.trim()};
  const serialized = JSON.stringify(body);
  if (attempt?.body !== serialized) attempt = {body:serialized,key:crypto.randomUUID()};
  $('confirm').disabled = $('cancel').disabled = true;
  try {
    const response = await fetch(selected ? '/blocks' : '/tasks', {method:'POST',headers:{
      'Content-Type':'application/json','Idempotency-Key':attempt.key},body:serialized});
    if (!response.ok) throw new Error(response.status === 409 ? 'La tarea cambió. Cancelá y actualizá la agenda.' : 'Revisá los datos e intentá de nuevo.');
    modal.close();
    await refresh();
  } catch (error) {
    $(modal.open ? 'error' : 'status').textContent = error.message;
  } finally { $('confirm').disabled = $('cancel').disabled = false; }
};
reload();
