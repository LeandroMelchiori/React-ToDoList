import {checklist} from './subtareas.js';
export function vistaTareas(api, refresh) {
  const byId=id=>document.getElementById(id);
  const list=byId('lista-tareas'), archive=byId('ver-archivo');
  const buscar=byId('buscar-tarea'), estado=byId('f-estado'), prioridad=byId('f-prioridad'), vence=byId('f-vence');
  const searchable=text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('es');
  const editor=byId('editar-tarea'), form=editor.querySelector('form');
  const save=form.querySelector('[type=submit]'), message=editor.querySelector('[role=status]');
  const status=byId('estado-tareas');
  const subtareas=checklist(byId('subtareas'));
  let view, original, saving=false;
  function draw() {
    const focused=document.activeElement?.dataset.edit;
    list.replaceChildren();
    for(const task of view?.tasks ?? []) {
      if(task.archivedAt && !archive.checked) continue;
      if(!searchable(task.text).includes(searchable(buscar.value.trim()))) continue;
      if(estado.value && estado.value!==(task.completed?'done':'pending')) continue;
      if(prioridad.value && prioridad.value!==(task.priority ?? 'medium')) continue;
      if(vence.value==='none' && task.dueDate || vence.value==='today' && task.dueDate!==view.today ||
        vence.value==='late' && (task.completed || !task.dueDate || task.dueDate>=view.today)) continue;
      const item=document.createElement('li');
      const title=document.createElement('strong');
      title.textContent=task.text;
      title.style.overflowWrap='anywhere';
      const detail=document.createElement('p');
      detail.textContent=[task.archivedAt?'Archivada':task.completed?'Realizada':'Pendiente',
        task.dueDate && 'Vence '+task.dueDate, task.timeBlocks.length>0 && 'Con reserva'].filter(Boolean).join(' · ');
      item.append(title,detail);
      if(!task.archivedAt) {
        const edit=document.createElement('button');
        edit.textContent='Editar'; edit.dataset.edit=task.id;
        edit.setAttribute('aria-label','Editar '+task.text);
        edit.onclick=()=>{
          original=task;
          subtareas.open(task.subtasks ?? []);
          for(const key of ['text','dueDate','priority']) form.elements[key].value=task[key] ?? (key==='priority'?'medium':'');
          form.elements.state.value=task.completed?'done':'pending';
          message.textContent=''; save.disabled=false;
          editor.showModal(); form.elements.text.focus();
        };
        item.append(edit);
      }
      list.append(item);
    }
    if(!list.children.length) list.textContent=view?'Sin tareas en esta vista.':'Sin conexión.';
    if(focused) list.querySelector('[data-edit="'+CSS.escape(focused)+'"]')?.focus();
  }
  form.elements.state.onchange=()=>{
    message.textContent=form.elements.state.value==='archived'
      ? 'Al guardar, se liberarán las reservas que aún no hayan terminado. Se conserva el historial anterior.' : '';
  };
  buscar.oninput=draw;
  for(const filtro of [archive,estado,prioridad,vence]) filtro.onchange=draw;
  byId('cancelar-edicion').onclick=()=>{if(!saving) editor.close();};
  editor.oncancel=e=>{if(saving) e.preventDefault();};
  form.onsubmit=async e=>{
    e.preventDefault();
    if(saving || !view || !original) return;
    const task=original, scope=view.recoveryScope;
    saving=true; save.disabled=true;
    const changes=Object.fromEntries(new FormData(form));
    changes.dueDate ||= null;
    if(subtareas.changed()) changes.subtasks=subtareas.values();
    try {
      await api('editTask',[task.id,task.revision,changes]);
      if(scope!==view?.recoveryScope) return;
      editor.close();
      await refresh();
      if(scope!==view?.recoveryScope) return;
      status.textContent='Cambios guardados.';
      (list.querySelector('[data-edit="'+CSS.escape(task.id)+'"]') ?? archive).focus();
    } catch(problem) {message.textContent=problem.message;}
    finally {saving=false;save.disabled=!view;}
  };
  window.addEventListener('hashchange',()=>editor.close());
  return next=>{
    if(view?.recoveryScope!==next?.recoveryScope) {
      editor.close(); original=null; status.textContent='';
    }
    view=next;
    draw();
  };
}
