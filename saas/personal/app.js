import {weeklyGoals} from './objetivos-ui.js';
import {vistaAgenda} from './agenda-personal.js';
import {vistaTareas} from './tareas.js';
import {iniciarFormacion} from './formacion.js';
import {calendarioICS} from './ics-ui.js';
async function api(method, args = []) {
  let response;
  try { response = await fetch('/api/' + method, {
    method: method === 'read' ? 'GET' : 'POST',
    headers: {'Content-Type':'application/json',...(['receipt','create','editTask','goals'].includes(method) ? {'X-Recovery-Scope':view.recoveryScope} : {})},
    body: method === 'read' ? undefined : JSON.stringify(args),
    cache:'no-store'
  }); } catch { throw Error('Sin conexión con el servidor. Reconectate y revisá la agenda antes de reintentar.'); }
  if (response.status === 403 && document.querySelector('form[action="/auth/logout"]')) {
    clearMarker();
    location.replace('/');
  }
  if(response.status===409 && method==='goals') throw Error('Este objetivo cambió. Cerrá el editor y revisá la versión actual.');
  if(response.status===409 && method==='editTask') throw Error('La tarea cambió en otra sesión. Cerrá y volvé a abrirla para revisar la versión actual.');
  if (response.status===412) throw Error('La reserva de esta tarea cambió. Revisá el horario actual y volvé a buscar.');
  if (response.status===409 && method==='formacion') throw Error('La ficha cambió en otra sesión. Volvé a abrir Formación para actualizar.');
  if (response.status===409 && method==='create') throw Error('Esta operación ya se usó con otro nombre. Cerrá el formulario y revisá tus tareas.');
  if (response.status===409) throw Error(method==='confirmLite' ? 'Conflicto: cambió la agenda. Actualizá la vista previa antes de confirmar.' : 'Ese hueco ya no está disponible. Volvé a buscar.');
  if (response.status===422) throw Error('El archivo no es un respaldo Lite compatible.');
  if (response.status===413) throw Error('El archivo supera el límite de importación.');
  if (!response.ok) throw new Error(response.status === 403 ? 'Acceso restringido' : 'No se pudo realizar la operación. Volvé a consultar la agenda.');
  return response.json();
}
const agenda = {
  read: () => api('read'),
  create: (title,operationId) => api('create',[title,operationId]),
  suggest: (id, request) => api('suggest',[id,request]),
  reserve: (id, request, slot) => api('reserve',[id,request,slot])
};
const $ = id => document.getElementById(id);
const dialog = document.querySelector('dialog');
const status = $('notice');
const error = document.querySelector('[role=alert]');
let view, schedulingFollowUp=false;
let createOperation, submitting=false;
let generation=0, selected, options = [];
// A copied tab can reconcile the same UUID. A fresh tab starts an independent creation.
const markerPrefix='taskflow.personal.create.';
let markerKey, consulting=false;
function clearMarker() {
  try { if(markerKey) sessionStorage.removeItem(markerKey); } catch {}
}
function updateRecovery(scope) {
  const key=markerPrefix+scope;
  if(markerKey && markerKey!==key) {
    clearMarker();
    dialog.close();
    createOperation=undefined;
  }
  markerKey=key;
  try {
    for(const stored of Object.keys(sessionStorage))
      if(stored.startsWith(markerPrefix) && stored!==key) sessionStorage.removeItem(stored);
    $('recover').hidden=!sessionStorage.getItem(key);
  } catch { $('recover').hidden=true; }
  $('recover').disabled=consulting || submitting;
}
document.querySelector('form[action="/auth/logout"]')?.addEventListener('submit',clearMarker);
function node(tag,content) {
  const el = document.createElement(tag);
  el.textContent = content;
  return el;
}
const panelGoals=weeklyGoals(args=>api('goals',args));
const panelAgenda=vistaAgenda();
const panelTareas=vistaTareas(api,render);
async function render() {
  const token=++generation;
  let nextView;
  try { nextView=await agenda.read(); }
  catch (problem) {
    if (token!==generation) return;
    $('recover').disabled=true;
    panelGoals(null);
    panelAgenda(null);
    panelTareas(null);
    view=undefined; $('week').replaceChildren();
    $('connection').textContent=problem.message;
    $('tasks').replaceChildren(); $('event').replaceChildren(); $('waiting').replaceChildren(); $('waiting-section').hidden=true;
    $('create').disabled=true;
    $('import-open').disabled=true;
    if ($('import-dialog').open) $('import-dialog').close();
    if (dialog.open && createOperation && !selected) {
      $('submit').disabled=true;
      error.textContent='Sin conexión. Al volver, podés reintentar esta creación.';
    } else if (dialog.open) dialog.close();
    return;
  }
  if (token!==generation) return;
  updateRecovery(nextView.recoveryScope);
  $('connection').textContent='En línea';
  if(dialog.open && createOperation && !submitting) {
    $('submit').disabled=false;
    if(!view) error.textContent='Conexión recuperada. Podés reintentar para confirmar esta creación.';
  }
  $('create').disabled=false;
  $('import-open').disabled=false;
  panelGoals(nextView);
  if (JSON.stringify(view)===JSON.stringify(nextView)) return;
  view=nextView;
  panelAgenda(view);
  panelTareas(view);
  $('date').textContent = view.today + ' · ' + view.timeZone;
  const commitments = [...view.events,...view.tasks.filter(t=>!t.archivedAt && !(t.followUpDate>view.today)).flatMap(t=>t.timeBlocks.map(b=>({...b,title:t.text})))]
    .filter(b=>b.date<=view.today && (b.endDate>view.today || (b.endDate===view.today && b.endTime>view.localTime))).sort((a,b)=>a.startTime.localeCompare(b.startTime));
  const next = commitments[0];
  $('event').replaceChildren(...(next ? [node('strong',next.diaInicio?'Día completo · '+next.diaInicio:next.startTime+'–'+next.endTime),node('p',next.title)] : [node('p','Agenda libre')]));
  $('tasks').replaceChildren();
  $('waiting').replaceChildren();
  for (const t of view.tasks) {
    if(t.archivedAt) continue;
    const waiting=t.followUpDate>view.today;
    const row = node('li','');
    row.append(node('strong',t.text),node('p',t.completed ? 'Completada' : 'Pendiente'));
    if (t.followUpDate) row.append(node('p','Seguimiento · '+t.followUpDate));
    if (t.dueDate) row.append(node('p','Vence '+t.dueDate));
    for (const b of t.timeBlocks) row.append(node('p','Reservado · '+b.date+' · '+b.startTime+'–'+(b.endDate!==b.date ? b.endDate+' · ' : '')+b.endTime));
    const action = node('button','Encontrar tiempo');
    action.onclick = ()=>open(t);
    row.dataset.taskId=t.id;
    if (!t.completed && !waiting) row.append(action);
    if (!t.completed) {
      const more=node('details','');
      more.append(node('summary','Opciones'));
      const follow=node('button',waiting ? 'Cambiar seguimiento' : 'En espera');
      follow.onclick=()=>openFollowUp(t);
      more.append(follow);
      if(waiting) {
        const resume=node('button','Volver a Hoy');
        resume.onclick=async()=>{
          try {await api('followUp',[t.id,null]);await render();}
          catch(problem) {status.textContent=problem.message;}
        };
        more.append(resume);
      }
      row.append(more);
    }
    $(waiting ? 'waiting' : 'tasks').append(row);
  }
  const count=$('waiting').children.length;
  $('waiting-section').hidden=!count;
  $('waiting-count').textContent='En espera ('+count+')';
  renderWeek();
}

function renderWeek() {
  const box=$('week'), week=view.week;
  const expanded=new Set(Array.from(box.querySelectorAll('details[open]'),el=>el.dataset.key));
  box.replaceChildren(node('p',week.first+' — '+week.last+' · '+view.timeZone));
  for(const [key,label] of [['planned','Con reserva'],['done','Realizadas'],['unplaced','Sin lugar']]) {
    const section=node('section','');
    section.dataset.group=key;
    section.append(node('h3',label+' ('+week[key].length+')'));
    for(const id of week[key]) {
      const task=view.tasks.find(t=>t.id===id);
      const row=node('details','');
      row.dataset.key=key+':'+id;
      row.open=expanded.has(row.dataset.key);
      row.append(node('summary',task.text));
      if(key==='planned') for(const b of task.timeBlocks) row.append(node('p',b.date+' · '+b.startTime+'–'+b.endTime));
      if(!task.completed && !task.archivedAt && !(task.followUpDate>view.today)) {
        const book=node('button',task.timeBlocks.length ? 'Reprogramar':'Encontrar tiempo');
        book.onclick=()=>open(task);
        row.append(book);
        for(const [action,title] of [['complete','Marcar realizada'],['unschedule','Dejar sin fecha'],['archive','Archivar']]) {
          const button=node('button',title);
          if(action==='archive' && task.timeBlocks.length) row.append(node('p','Archivar libera las reservas que aún no hayan terminado.'));
          button.onclick=async()=>{
            button.disabled=true;
            try {await api('review',[id,action]); await render(); status.textContent='Revisión guardada';}
            catch(problem) {status.textContent=problem.message;}
            finally {button.disabled=false;}
          };
          row.append(button);
        }
      }
      section.append(row);
    }
    box.append(section);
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
function openFollowUp(task) {
  open(task);
  schedulingFollowUp=true;
  $('title').textContent='En espera · '+task.text;
  $('fields').replaceChildren();
  const date=node('input','');
  date.type='date';
  const tomorrow=new Date(view.today+'T12:00:00Z');
  tomorrow.setUTCDate(tomorrow.getUTCDate()+1);
  date.min=tomorrow.toISOString().slice(0,10);
  date.value=task.followUpDate>=date.min ? task.followUpDate : date.min;
  field('Fecha de seguimiento',date,'follow-date');
  $('submit').textContent='Guardar seguimiento';
  date.focus();
}
function open(task) {
  schedulingFollowUp=false;
  selected=task;
  createOperation=undefined;
  $('submit').disabled=false;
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
$('fields').oninput=()=>{if(!schedulingFollowUp) reset();};
$('create').onclick=()=>{
  if(submitting || consulting) return;
  if(!$('recover').hidden && !window.confirm('Hay una creación pendiente. ¿Iniciar otra tarea independiente y dejar de recuperar la anterior?')) return;
  open(null);
};
$('recover').onclick=async()=>{
  if(!view || consulting || submitting) return;
  consulting=true;
  const key=markerKey;
  $('recover').disabled=true;
  try {
    const id=sessionStorage.getItem(key);
    if(!id) return;
    const {taskId}=await api('receipt',[id]);
    if(markerKey!==key || !view || sessionStorage.getItem(key)!==id) return;
    if(taskId) {
      clearMarker();
      await render();
      status.textContent='La tarea ya estaba creada.';
      (document.querySelector('[data-task-id="'+CSS.escape(taskId)+'"] button') ?? $('create')).focus();
    } else {
      open(null);
      createOperation={id};
      $('title').textContent='Recuperar creación';
      error.textContent='Todavía no hay recibo. Volvé a ingresar el nombre original para confirmar el mismo intento.';
    }
  } catch(problem) {status.textContent=problem.message;}
  finally {consulting=false;if(view) updateRecovery(view.recoveryScope);}
};
$('cancel').onclick=()=>{if(!submitting) dialog.close();};
dialog.addEventListener('cancel',event=>{if(submitting) event.preventDefault();});
dialog.addEventListener('close',()=>{createOperation=undefined;});
dialog.querySelector('form').onsubmit=async event=>{
  event.preventDefault();
  if(submitting || !view) return;
  submitting=true;
  $('submit').disabled=true;
  try {
    let focusId=selected?.id;
    if (schedulingFollowUp) await api('followUp',[selected.id,$('follow-date').value]);
    else if (!selected) {
      const title=$('name').value.trim();
      createOperation ??= {id:crypto.randomUUID()};
      try {
        sessionStorage.setItem(markerKey,createOperation.id);
        if(sessionStorage.getItem(markerKey)!==createOperation.id) throw Error();
      } catch {throw Error('No se pudo guardar el identificador en esta pestaña. La creación no se envió.');}
      const pendingKey=markerKey, pendingId=createOperation.id;
      $('name').readOnly=true;
      focusId=await agenda.create(title,pendingId);
      if(markerKey!==pendingKey || sessionStorage.getItem(pendingKey)!==pendingId) return;
      clearMarker();
    }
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
    status.textContent=schedulingFollowUp ? 'Seguimiento guardado.' : selected ? 'Bloque reservado. La tarea sigue pendiente.' : 'Tarea creada.';
    await render();
    if(schedulingFollowUp) $('waiting-count').focus();
    else document.querySelector('[data-task-id="'+CSS.escape(focusId)+'"] button')?.focus();
  } catch (problem) { if(!schedulingFollowUp) reset(); error.textContent=problem.message; }
  finally {
    submitting=false;
    if(view) updateRecovery(view.recoveryScope);
    if($('name')) $('name').readOnly=false;
    $('submit').disabled=!view;
  }
};
render();

setInterval(render, 1500);

window.addEventListener('pageshow',event=>{if(event.persisted) location.reload();});

const importDialog=$('import-dialog');
let importVersion=0, importFile, previewToken;
function clearPreview() {
  previewToken=undefined;
  $('import-confirm').disabled=true;
  $('import-refresh').hidden=true;
  $('import-summary').replaceChildren();
}
async function showPreview() {
  const version=++importVersion;
  clearPreview();
  const file=$('import-file').files[0];
  if (!file) return;
  try {
    if (file.size>1048576) throw Error('El límite es 1 MiB.');
    const source=await file.text();
    let parsed;
    try { parsed=JSON.parse(source); } catch { throw Error('JSON inválido. Elegí otro archivo.'); }
    const summary=await api('previewLite',[parsed]);
    if(version!==importVersion) return;
    importFile=parsed;
    previewToken=summary.token;
    const list=node('ul','');
    for(const label of summary.add) list.append(node('li','Agregar: '+label));
    for(const row of summary.skipped) list.append(node('li','Omitir: '+row.label+' · '+row.reason));
    $('import-summary').replaceChildren(node('p','Para agregar: '+summary.add.length+' · Omitidas: '+summary.skipped.length),
      ...summary.notes.map(n=>node('p',n)),list);
    $('import-confirm').disabled=!summary.add.length;
  } catch(problem) {if(version===importVersion) $('import-summary').textContent=problem.message;}
}
$('import-open').onclick=()=>importDialog.showModal();
$('import-file').onchange=showPreview;
$('import-refresh').onclick=showPreview;
$('import-close').onclick=()=>importDialog.close();
importDialog.onclose=()=>{
  ++importVersion;
  importFile=undefined;
  $('import-file').value='';
  clearPreview();
};
$('import-confirm').onclick=async()=>{
  if (!previewToken) return;
  const version=++importVersion;
  const token=previewToken;
  previewToken=undefined;
  $('import-confirm').disabled=true;
  $('import-file').disabled=true;
  $('import-close').disabled=true;
  try {
    const result=await api('confirmLite',[importFile,token]);
    if(version!==importVersion) return;
    importDialog.close();
    status.textContent='Importación terminada. Agregadas: '+result.added+' · Omitidas: '+result.skipped;
    await render();
  } catch(problem) {
    if(version===importVersion) {
      $('import-summary').textContent=problem.message;
      $('import-refresh').hidden=false;
    }
  } finally {
    $('import-file').disabled=false;
    $('import-close').disabled=false;
  }
};
importDialog.oncancel=event=>{if($('import-close').disabled) event.preventDefault();};

iniciarFormacion(args=>api('formacion',args),nombre=>{open(null); $('name').value=nombre;});
calendarioICS(api);
