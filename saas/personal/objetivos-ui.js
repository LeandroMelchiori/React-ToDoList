const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
const by=id=>document.getElementById(id);
function button(label,run) {
  const b=el('button',label); b.type='button'; b.onclick=run; return b;
}
function field(parent,label,control) {
  control.setAttribute('aria-label',label); const wrap=el('label',label+' '); wrap.append(control); parent.append(wrap); return control;
}
function input(type,value) {
  const item=el('input'); item.type=type; item.value=value; return item;
}
function shift(day,delta) {
  const d=new Date(day+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+delta); return d.toISOString().slice(0,10);
}
export function weeklyGoals(request) {
  const section=by('weekly-goals'), editor=by('goal-editor'), list=by('goal-list'), status=by('goal-status');
  let view,week,data,version=0,reading=false,signature='';
  function reset() {
    version++; data=null; signature=''; list.replaceChildren(); editor.replaceChildren(); status.textContent='';
    by('goal-add').disabled=true;
  }
  function isOpen() {return section.open && by('weekly').open;}
  async function refresh() {
    if(!view || !isOpen() || reading) return;
    const token=version; reading=true;
    try {
      const result=await request(['list',week]);
      if(token!==version) return;
      const next=JSON.stringify(result);
      data=result; by('goal-add').disabled=false;
      if(signature===next) return;
      signature=next;
      const items=data.items.map(g=>{
        const item=el('section'); item.append(el('h3',g.category),el('p','Meta '+g.target+' · Planificado '+g.planned+' · Realizado '+g.actual+' ('+g.unit+')'),
          button('Editar '+g.category,e=>edit(g,false,e.currentTarget)),button('Registrar realizado para '+g.category,e=>edit(g,true,e.currentTarget)));
        return item;
      });
      list.replaceChildren(...(items.length?items:[el('p','Sin objetivos esta semana.')]));
    } catch(e) {if(token===version) status.textContent=e.message;}
    finally {reading=false;}
  }
  function edit(goal,record,opener) {
    const token=version;
    const form=el('form'), title=el('h3',record?'Registrar realizado':goal?'Editar objetivo':'Nuevo objetivo');
    const close=()=>{editor.replaceChildren(); (opener.isConnected?opener:by('goal-add')).focus();};
    form.append(title);
    let payload;
    if(record) {
      const day=field(form,'Día de práctica',input('date',view.today<week?week:view.today>shift(week,6)?shift(week,6):view.today));
      day.min=week; day.max=view.today<shift(week,6)?view.today:shift(week,6); day.required=true;
      const minutes=input('number',''); minutes.min='1'; minutes.max='1440'; minutes.required=true;
      if(goal.unit==='minutos') field(form,'Minutos realizados',minutes);
      const operation=crypto.randomUUID();
      payload=()=>({id:goal.id,revision:goal.revision,operation,day:day.value,minutes:goal.unit==='minutos'?minutes.valueAsNumber:null});
    } else {
      const name=field(form,'Categoría',input('text',goal?.category??'')); name.maxLength=80; name.required=true;
      const unit=field(form,'Unidad',el('select'));
      for(const value of ['minutos','sesiones']) unit.append(new Option(value,value));
      unit.value=goal?.unit??'minutos'; unit.disabled=!!goal;
      const target=field(form,'Meta semanal',input('number',goal?.target??'')); target.required=true; target.min='1';target.max='10080';
      const links=el('fieldset'); links.append(el('legend','Reservas que cuentan para el plan'));
      const choices=goal?.choices??data.choices;
      const controls=choices.map(b=>{
        const cb=input('checkbox',b.id); cb.checked=goal?.links.includes(b.id)??false;
        field(links,b.title+' · '+b.date+' · '+b.minutes+' min',cb); return cb;
      });
      if(!choices.length) links.append(el('p','Sin reservas en esta semana.'));
      form.append(links);
      const id=goal?.id??crypto.randomUUID();
      payload=()=>({id,revision:goal?.revision,category:name.value,unit:unit.value,target:target.valueAsNumber,
        links:[...(goal?.links??[]).filter(id=>!choices.some(b=>b.id===id)),...controls.filter(c=>c.checked).map(c=>c.value)]});
    }
    const save=el('button',record?'Confirmar registro':'Guardar objetivo'); save.type='submit';
    form.append(save,button('Cancelar',close));
    form.onsubmit=async e=>{
      e.preventDefault(); if(token!==version || save.disabled) return;
      save.disabled=true;
      try {
        await request([record?'record':goal?'edit':'create',week,payload()]);
        if(token!==version) return;
        close(); status.textContent=record?'Práctica registrada.':'Objetivo guardado.'; await refresh();
      } catch(error) {if(token===version) status.textContent=error.message;}
      finally {save.disabled=false;}
    };
    editor.replaceChildren(form); form.querySelector('input').focus();
  }
  by('goal-add').onclick=e=>edit(null,false,e.currentTarget);
  function move(delta) {reset(); week=shift(week,delta); by('goal-week').textContent='Semana del '+week; refresh();}
  by('goal-prev').onclick=()=>move(-7); by('goal-next').onclick=()=>move(7);
  section.ontoggle=()=>{if(isOpen()) refresh(); else reset();};
  return next=>{
    if(next?.recoveryScope!==view?.recoveryScope) {reset();week=next?.week.first;}
    view=next; by('goal-panel').hidden=!view;
    if(!view) {status.textContent='Sin conexión. Reconectate para consultar tus objetivos.';return;}
    by('goal-week').textContent='Semana del '+week;
    refresh();
  };
}
