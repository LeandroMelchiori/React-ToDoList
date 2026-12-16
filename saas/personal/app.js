async function api(method, args = []) {
  const response = await fetch('/api/' + method, {
    method: method === 'read' ? 'GET' : 'POST',
    headers: {'Content-Type':'application/json'},
    body: method === 'read' ? undefined : JSON.stringify(args),
    cache:'no-store'
  });
  if (response.status === 403 && document.querySelector('form[action="/auth/logout"]')) {
    location.replace('/');
  }
  if (response.status===409) throw Error('Ese hueco ya no está disponible. Volvé a buscar.');
  if (!response.ok) throw new Error(response.status === 403 ? 'Acceso restringido' : 'No se pudo realizar la operación. Volvé a consultar la agenda.');
  return response.json();
}
const agenda = {
  read: () => api('read'),
  create: title => api('create',[title]),
  suggest: (id, request) => api('suggest',[id,request]),
  reserve: (id, request, slot) => api('reserve',[id,request,slot])
};
const $ = id => document.getElementById(id);
const dialog = document.querySelector('dialog');
const status = $('notice');
const error = document.querySelector('[role=alert]');
let view;
let generation=0, selected, options = [];
function node(tag,content) {
  const el = document.createElement(tag);
  el.textContent = content;
  return el;
}
async function render() {
  const token=++generation;
  let nextView;
  try { nextView=await agenda.read(); }
  catch (problem) {
    if (token!==generation) return;
    $('connection').textContent=problem.message;
    $('tasks').replaceChildren(); $('event').replaceChildren();
    $('create').disabled=true;
    if (dialog.open) dialog.close();
    return;
  }
  if (token!==generation) return;
  $('connection').textContent='En línea';
  $('create').disabled=false;
  if (JSON.stringify(view)===JSON.stringify(nextView)) return;
  view=nextView;
  $('date').textContent = view.today + ' · ' + view.timeZone;
  const commitments = [...view.events,...view.tasks.flatMap(t=>t.timeBlocks.map(b=>({...b,title:t.text})))]
    .filter(b=>b.date<=view.today && (b.endDate>view.today || (b.endDate===view.today && b.endTime>view.localTime))).sort((a,b)=>a.startTime.localeCompare(b.startTime));
  const next = commitments[0];
  $('event').replaceChildren(...(next ? [node('strong',next.startTime+'–'+next.endTime),node('p',next.title)] : [node('p','Agenda libre')]));
  $('tasks').replaceChildren();
  for (const t of view.tasks) {
    const row = node('li','');
    row.append(node('strong',t.text),node('p',t.completed ? 'Completada' : 'Pendiente'));
    if (t.dueDate) row.append(node('p','Vence '+t.dueDate));
    for (const b of t.timeBlocks) row.append(node('p','Reservado · '+b.date+' · '+b.startTime+'–'+(b.endDate!==b.date ? b.endDate+' · ' : '')+b.endTime));
    const action = node('button','Encontrar tiempo');
    action.onclick = ()=>open(t);
    if (!t.completed) row.append(action);
    $('tasks').append(row);
  }
}
function field(title,input,id) {
  input.id=id;
  input.required=true;
  const label=node('label',title);
  label.append(input);
  $('fields').append(label);
}
function reset() {
  options=[];
  $('offers').replaceChildren();
  error.textContent='';
  $('submit').textContent=selected ? 'Buscar huecos' : 'Crear tarea';
}
function open(task) {
  selected=task;
  reset();
  $('fields').replaceChildren();
  $('title').textContent=task ? 'Encontrar tiempo · '+task.text : 'Crear tarea';
  if (task) {
    const duration=node('select','');
    for (const minutes of [30,60,120]) duration.add(new Option(minutes+' minutos',minutes));
    field('Duración',duration,'duration');
    for (const [id,label,value] of [['from','Disponible desde','09:00'],['until','Disponible hasta','18:00']]) {
      const input=node('input','');
      input.type='time';
      input.value=value;
      field(label,input,id);
    }
    const deadline=node('input','');
    deadline.type='date';
    deadline.value=deadline.min=view.today;
    deadline.max=view.lastDay;
    field('Fecha límite',deadline,'deadline');
  } else {
    const input=node('input','');
    input.maxLength=200;
    field('Nombre',input,'name');
  }
  dialog.showModal();
  $(task ? 'duration':'name').focus();
}
$('fields').oninput=reset;
$('create').onclick=()=>open(null);
$('cancel').onclick=()=>dialog.close();
dialog.querySelector('form').onsubmit=async event=>{
  event.preventDefault();
  $('submit').disabled=true;
  try {
    let focusId=selected?.id;
    if (!selected) focusId=await agenda.create($('name').value);
    else {
      const request={duration:Number($('duration').value),deadline:$('deadline').value,from:$('from').value,until:$('until').value};
      if(request.from>=request.until) throw Error('Elegí un horario final posterior al inicial.');
      if (!options.length) {
        options=await agenda.suggest(selected.id,request);
        $('offers').replaceChildren();
        if (!options.length) {error.textContent='No hay huecos. Probá otra duración o fecha límite.';return;}
        for (const [i,slot] of options.entries()) {
          const label=node('label',slot.date+' · '+slot.startTime+'–'+slot.endTime+' · '+request.duration+' min libres · '+view.timeZone);
          const radio=node('input','');
          radio.type='radio'; radio.name='slot'; radio.value=i; radio.checked=i===0;
          radio.style.width='auto';
          label.prepend(radio);
          $('offers').append(label);
        }
        $('submit').textContent='Confirmar reserva';
        $('offers').querySelector('input').focus();
        return;
      }
      await agenda.reserve(selected.id,request,options[Number(document.querySelector('input[name=slot]:checked').value)]);
    }
    dialog.close();
    status.textContent=selected ? 'Bloque reservado. La tarea sigue pendiente.' : 'Tarea creada.';
    await render();
    $('tasks').children[view.tasks.findIndex(t=>t.id===focusId)]?.querySelector('button')?.focus();
  } catch (problem) { reset(); error.textContent=problem.message; }
  finally { $('submit').disabled=false; }
};
render();

setInterval(render, 1500);

window.addEventListener('pageshow',event=>{if(event.persisted) location.reload();});
