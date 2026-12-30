export function calendarioICS(api) {
  const panel=document.querySelector('#cal-ics'),archivo=panel.querySelector('input');
  const estado=panel.querySelector('[role=status]'),lista=panel.querySelector('ul');
  const [confirmar,cancelar,descargar]=panel.querySelectorAll('button');
  let turno=0,pendiente,exportacion;
  function limpiar() {
    turno++;pendiente=null;exportacion=null;confirmar.textContent='Confirmar importación ICS';archivo.value='';lista.replaceChildren();estado.textContent='';confirmar.disabled=true;
  }
  cancelar.onclick=()=>{limpiar();archivo.focus();};
  panel.ontoggle=()=>{if(!panel.open) limpiar();};
  archivo.onchange=async()=>{
    const f=archivo.files[0],actual=++turno;
    pendiente=null;exportacion=null;confirmar.textContent='Confirmar importación ICS';lista.replaceChildren();confirmar.disabled=true;estado.textContent='';
    if(!f) return;
    try {
      if(f.size>1048576) throw Error();
      const opciones={bloquearDias:panel.querySelector('#ics-dias').checked,
        desde:panel.querySelector('#ics-desde').value,hasta:panel.querySelector('#ics-hasta').value};
      const contenido=await f.text(),plan=await api('previewICS',[contenido,opciones]);
      if(actual!==turno) return;
      estado.textContent=plan.nuevos.length+' para agregar · '+plan.omitidos.length+' omitidos · '+plan.zona;
      const formato=new Intl.DateTimeFormat('es-AR',{timeZone:plan.zona,dateStyle:'short',timeStyle:'short'});
      const filas=[...plan.nuevos.map(e=>e.title+' · '+(e.diaInicio?'Día completo ocupado (fin exclusivo) · ':'')+formato.format(new Date(e.start))+' – '+formato.format(new Date(e.end))+(plan.solapados.includes(e.uid)?' · se superpone':'')),
        ...plan.notas,...plan.omitidos.map(e=>'Evento '+e.numero+' · '+e.motivo)];
      for(const texto of filas) {const li=document.createElement('li');li.textContent=texto;lista.append(li);}
      pendiente={contenido,token:plan.token,opciones};confirmar.disabled=!plan.nuevos.length;
    } catch {if(actual===turno) estado.textContent='No se pudo leer el calendario. Revisá el formato, la conexión y el límite de 1 MiB.';}
  };
  for(const input of panel.querySelectorAll(':scope > details input')) input.onchange=()=>archivo.onchange();
  confirmar.onclick=async()=>{
    if(exportacion) {
      const url=URL.createObjectURL(new Blob([exportacion],{type:'text/calendar;charset=utf-8'}));
      const a=document.createElement('a');a.href=url;a.download='agenda-personal.ics';a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);limpiar();descargar.focus();return;
    }
    if(!pendiente) return;
    const {contenido,token,opciones}=pendiente;confirmar.disabled=true;cancelar.disabled=true;archivo.disabled=true;descargar.disabled=true;
    try {const r=await api('confirmICS',[contenido,token,opciones]);limpiar();estado.textContent='Compromisos agregados: '+r.agregados;}
    catch {limpiar();estado.textContent='No se pudo confirmar. Seleccioná el archivo para revisar la vista previa actual.';}
    finally {archivo.disabled=false;cancelar.disabled=false;descargar.disabled=false;archivo.focus();}
  };
  descargar.onclick=async()=>{
    limpiar();
    const actual=turno;
    try {
      const respuesta=await api('exportICS');
      if(actual!==turno) return;
      estado.textContent=respuesta.eventos.length+' compromisos y reservas para exportar.';
      for(const e of respuesta.eventos) {
        const li=document.createElement('li');li.textContent=e.title+' · '+(e.diaInicio?'Día completo: '+e.diaInicio+' – '+e.diaFin+' (fin exclusivo)':e.start+' – '+e.end);lista.append(li);
      }
      exportacion=respuesta.contenido;confirmar.textContent='Confirmar descarga ICS';confirmar.disabled=false;confirmar.focus();
    } catch {if(actual===turno) estado.textContent='No se pudo exportar la agenda.';}
  };
}
