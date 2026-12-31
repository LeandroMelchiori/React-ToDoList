import './agenda-personal.css';
import {Temporal} from '@js-temporal/polyfill';

const vistas={hoy:'Hoy',agenda:'Agenda',tareas:'Tareas'};

export function vistaAgenda() {
  const el=id=>document.getElementById(id);
  const dia=el('agenda-dia'), modo=el('agenda-modo'), tipo=el('agenda-tipo'), lista=el('agenda-lista');
  let view;
  modo.value=matchMedia('(max-width:680px)').matches?'day':'week';
  function navegar() {
    const hash=location.hash.slice(1);
    const activa=Object.hasOwn(vistas,hash)?hash:'hoy';
    for(const id of Object.keys(vistas)) {
      el(id).hidden=id!==activa;
      const link=document.querySelector('nav a[href="#'+id+'"]');
      if(id===activa) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    document.title=vistas[activa]+' · TaskFlow';
    dibujar();
  }
  function dibujar() {
    lista.replaceChildren();
    if(el('agenda').hidden) return;
    if(!view || !dia.value) {
      lista.textContent=view?'Elegí una fecha.':'Sin conexión.';
      return;
    }
    const fecha=Temporal.PlainDate.from(dia.value);
    const semana=modo.value==='week';
    const inicio=semana?fecha.subtract({days:fecha.dayOfWeek-1}):fecha;
    for(let i=0;i<(semana?7:1);i++) {
      const date=inicio.add({days:i}).toString(), entries=[];
      function agregar(clase,title,interval) {
        if(tipo.value && tipo.value!==clase) return;
        let hora=''; let orden='99:99';
        if(interval) {
          if(interval.date>date || interval.endDate<date ||
            (interval.endDate===date && interval.endTime==='00:00' && interval.date<date)) return;
          orden=interval.diaInicio?'':interval.date<date?'00:00':interval.startTime;
          hora=interval.diaInicio?'Día completo':orden+'–'+(interval.endDate>date?'24:00':interval.endTime);
        }
        entries.push({orden,texto:[clase,hora,title].filter(Boolean).join(' · ')});
      }
      for(const evento of view.events) agregar('Compromiso',evento.title,evento);
      for(const tarea of view.tasks) {
        for(const bloque of tarea.timeBlocks) agregar('Reserva',tarea.archivedAt?tarea.text+' (archivada)':tarea.text,bloque);
        if(!tarea.archivedAt && tarea.dueDate===date) agregar('Vencimiento',tarea.text);
      }
      const h=document.createElement('h2');
      h.textContent=date;
      lista.append(h);
      const ul=document.createElement('ul');
      for(const item of entries.sort((a,b)=>a.orden.localeCompare(b.orden))) {
        const li=document.createElement('li');
        li.textContent=item.texto; li.style.overflowWrap='anywhere'; ul.append(li);
      }
      if(entries.length) lista.append(ul);
      else {const p=document.createElement('p');p.textContent='Sin elementos.';lista.append(p);}
    }
  }
  function desplazar(sentido) {
    if(!dia.value || !view) return;
    const paso=modo.value==='week'?7:1;
    dia.value=Temporal.PlainDate.from(dia.value).add({days:sentido*paso}).toString();
    dibujar();
  }
  el('agenda-atras').onclick=()=>desplazar(-1);
  el('agenda-adelante').onclick=()=>desplazar(1);
  el('agenda-hoy').onclick=()=>{if(view) {dia.value=view.today;dibujar();}};
  for(const control of [dia,modo,tipo]) control.addEventListener('change',dibujar);
  window.addEventListener('hashchange',navegar); navegar();
  return next=>{
    if(!view || next?.recoveryScope!==view.recoveryScope) dia.value=next?.today ?? '';
    view=next;
    el('agenda-zona').textContent=view?.timeZone ?? '';
    dibujar();
  };
}
