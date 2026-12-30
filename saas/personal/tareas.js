export function vistaTareas(api, refresh) {
  const byId=id=>document.getElementById(id);
  const list=byId('lista-tareas'), archive=byId('ver-archivo');
  const editor=byId('editar-tarea'), form=editor.querySelector('form');
  const save=form.querySelector('[type=submit]'), message=editor.querySelector('[role=status]');
  const status=byId('estado-tareas');
  let view, original, saving=false;
  function route() {
    const active=location.hash==='#tareas' ? 'tareas' : 'hoy';
    for(const id of ['hoy','tareas']) {
      byId(id).hidden=id!==active;
      const link=document.querySelector('nav a[href="#'+id+'"]');
      if(id===active) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    document.title=(active==='hoy'?'Hoy':'Tareas')+' · TaskFlow';
    if(editor.open) editor.close();
  }
  function draw() {
    const focused=document.activeElement?.dataset.edit;
    list.replaceChildren();
    for(const task of view?.tasks ?? []) {
      if(task.archivedAt && !archive.checked) continue;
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
  archive.onchange=draw;
  form.querySelector('[type=button]').onclick=()=>{if(!saving) editor.close();};
  editor.oncancel=e=>{if(saving) e.preventDefault();};
  form.onsubmit=async e=>{
    e.preventDefault();
    if(saving || !view || !original) return;
    const task=original, scope=view.recoveryScope;
    saving=true; save.disabled=true;
    const changes=Object.fromEntries(new FormData(form));
    changes.dueDate ||= null;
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
  window.addEventListener('hashchange',route); route();
  return next=>{
    if(view?.recoveryScope!==next?.recoveryScope) {
      editor.close(); original=null; status.textContent='';
    }
    view=next;
    draw();
  };
}
