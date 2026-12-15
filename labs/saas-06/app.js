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
let token = null;
let timer;
let lastFeed = null;
let online = false;
let saving = false;
const offline = 'Sin conexión. Lectura pendiente; escritura deshabilitada.';

function controls() {
  $('create').disabled = !online || saving;
  for (const button of $('list').querySelectorAll('button')) button.disabled = !online || saving;
  $('confirm').disabled = !online || saving;
  $('cancel').disabled = saving;
}
function leave() {
  ++generation;
  clearTimeout(timer);
  token = null;
  online = saving = false;
  selected = attempt = lastFeed = null;
  modal.close();
  document.querySelector('form').reset();
  for (const id of ['event','list','title','error']) $(id).replaceChildren();
  $('empty').hidden = true;
  $('session').textContent = 'Abrir sesión de prueba';
  $('status').textContent = 'Sesión cerrada.';
  controls();
}
async function enter() {
  const epoch = ++generation;
  const fixture = await window.takeLabSession();
  if (epoch !== generation || !fixture) return;
  token = fixture;
  $('session').textContent = 'Cerrar sesión';
  $('status').textContent = 'Lectura pendiente.';
  poll();
}
async function poll() {
  clearTimeout(timer);
  if (!token) return;
  const epoch = ++generation;
  try {
    if (!navigator.onLine) throw new Error();
    const response = await fetch('/changes', {cache:'no-store',headers:{Authorization:'Bearer ' + token},signal:AbortSignal.timeout(8000)});
    if (epoch !== generation) return;
    if (response.status === 401) { leave(); return; }
    if (!response.ok) throw new Error();
    const changes = await response.json();
    if (epoch !== generation) return;
    online = true;
    const snapshot = JSON.stringify(changes);
    if (snapshot !== lastFeed) {
      render(changes);
      lastFeed = snapshot;
    }
    $('status').textContent = saving ? 'Guardado pendiente de confirmación.' : 'Agenda actualizada.';
  } catch {
    if (epoch !== generation) return;
    online = false;
    $('status').textContent = navigator.onLine ? 'Lectura pendiente. No se pudo contactar al servidor.' : offline;
  } finally {
    if (epoch === generation) {
      controls();
      timer = setTimeout(poll, 1200);
    }
  }
}
function render(changes) {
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
$('session').onclick = () => token ? leave() : enter();
window.addEventListener('online', poll);
window.addEventListener('offline', poll);
$('cancel').onclick = () => modal.close();
$('theme').onclick = () => {
  $('theme').textContent = document.documentElement.classList.toggle('dark') ? 'Modo claro' : 'Modo oscuro';
};
modal.oncancel = event => { if (saving) event.preventDefault(); };
document.querySelector('form').onsubmit = async event => {
  event.preventDefault();
  if ($('confirm').disabled) return;
  const body = selected ? {id:selected.id,revision:selected.revision,date:day,start:$('start').value,end:$('end').value} : {title:$('name').value.trim()};
  const serialized = JSON.stringify(body);
  if (attempt?.body !== serialized) attempt = {body:serialized,key:crypto.randomUUID()};
  const session = token;
  saving = true;
  controls();
  $('status').textContent = 'Guardado pendiente de confirmación.';
  try {
    const response = await fetch(selected ? '/blocks' : '/tasks', {method:'POST',headers:{
      Authorization:'Bearer ' + session,'Content-Type':'application/json','Idempotency-Key':attempt.key},body:serialized,signal:AbortSignal.timeout(8000)});
    if (token !== session) return;
    if (!response.ok) throw new Error(response.status === 409 ? 'La tarea cambió. Cancelá y actualizá la agenda.' : 'Revisá los datos e intentá de nuevo.');
    modal.close();
    poll();
  } catch (error) {
    if (token === session) $('error').textContent = error instanceof TypeError || error.name === 'TimeoutError'
      ? 'Sin confirmación. Reintentá con los mismos datos cuando vuelva la conexión.' : error.message;
  } finally { if (token === session) { saving = false; controls(); } }
};
enter();
