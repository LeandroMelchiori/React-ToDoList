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
  $('duration').disabled = $('deadline').disabled = !selected || saving;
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
    if (response.status === 409 && selected) {
      clearOffers();
      throw new Error('El horario o la tarea cambió. Buscá un nuevo hueco.');
    }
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
      row.append(text('p', 'Reservado · ' + task.block.date + ' · ' + task.block.start + '–' + task.block.end, 'meta'));
      if (task.block.date === day) blocks.push(task);
    }
    const action = text('button', 'Encontrar tiempo');
    action.hidden = task.completed;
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
  } else $('event').textContent = 'Sin reservas de tareas.';
}
function openForm(task) {
  selected = task;
  attempt = null;
  $('nameField').hidden = $('name').disabled = Boolean(task);
  $('hours').hidden = $('duration').disabled = $('deadline').disabled = !task;
  $('name').value = '';
  clearOffers();
  $('duration').value = '30';
  $('deadline').value = day;
  $('title').textContent = task ? 'Encontrar tiempo · ' + task.title : 'Crear tarea';
  $('confirm').textContent = task ? 'Buscar huecos' : 'Crear tarea';
  $('error').textContent = '';
  modal.showModal();
  $(task ? 'duration' : 'name').focus();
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
function clearOffers() {
  $('options').replaceChildren();
  $('confirm').textContent = 'Buscar huecos';
  $('error').textContent = '';
}
$('duration').onchange = $('deadline').onchange = clearOffers;
function showOffers(offers) {
  clearOffers();
  if (!offers.length) {
    $('options').textContent = 'No hay huecos. Probá otra duración o fecha límite.';
    return;
  }
  for (const slot of offers) {
    const choice = document.createElement('input');
    choice.type = 'radio';
    choice.name = 'offer';
    choice.value = slot.offer;
    choice.style.width = 'auto';
    const label = text('label', slot.date + ' · ' + slot.start + '–' + slot.end + '. ' + slot.reason);
    label.prepend(choice);
    $('options').append(label);
  }
  const first = $('options').querySelector('input');
  first.checked = true;
  first.focus();
  $('confirm').textContent = 'Confirmar reserva';
}
document.querySelector('form').onsubmit = async event => {
  event.preventDefault();
  if ($('confirm').disabled) return;
  const offer = $('options').querySelector('input:checked')?.value;
  const route = selected ? (offer ? '/confirm' : '/suggest') : '/tasks';
  const body = !selected ? {title:$('name').value.trim()} : offer ? {offer} :
    {id:selected.id,duration:Number($('duration').value),deadline:$('deadline').value};
  const serialized = JSON.stringify(body);
  if (attempt?.body !== serialized) attempt = {body:serialized,key:crypto.randomUUID()};
  const session = token;
  saving = true;
  controls();
  $('status').textContent = 'Guardado pendiente de confirmación.';
  try {
    const response = await fetch(route, {method:'POST',headers:{
      Authorization:'Bearer ' + session,'Content-Type':'application/json','Idempotency-Key':attempt.key},body:serialized,signal:AbortSignal.timeout(8000)});
    if (token !== session) return;
    if (response.status === 409 && selected) {
      clearOffers();
      throw new Error('El horario o la tarea cambió. Buscá un nuevo hueco.');
    }
    if (!response.ok) throw new Error(response.status === 409 ? 'La tarea cambió. Cancelá y actualizá la agenda.' : 'Revisá los datos e intentá de nuevo.');
    if (route === '/suggest') {
      const offers = await response.json();
      if (token === session) showOffers(offers);
    } else {
      modal.close();
      poll();
    }
  } catch (error) {
    if (token === session) $('error').textContent = error instanceof TypeError || error.name === 'TimeoutError'
      ? 'Sin confirmación. Reintentá con los mismos datos cuando vuelva la conexión.' : error.message;
  } finally { if (token === session) { saving = false; controls(); } }
};
enter();
