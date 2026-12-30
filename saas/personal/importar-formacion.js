export function importarFormacion(api,mostrar,origen) {
  const anterior=document.getElementById('formacion-importacion');
  if(anterior?.open) return;
  anterior?.remove();
  const dialog=document.createElement('dialog');
  dialog.id='formacion-importacion';
  dialog.setAttribute('aria-labelledby','titulo-respaldo-formacion');
  dialog.innerHTML='<h2 id="titulo-respaldo-formacion">Importar fichas</h2><label>Respaldo JSON de Formación (hasta 1 MiB)<input type="file" accept=".json,application/json"></label><p role="status"></p><ul></ul><footer><button type="button">Cancelar</button><button type="button" disabled>Confirmar fichas nuevas</button></footer>';
  document.body.append(dialog);
  const archivo=dialog.querySelector('input'),estado=dialog.querySelector('p'),lista=dialog.querySelector('ul');
  const [cancelar,confirmar]=dialog.querySelectorAll('button');
  let datos,revision,turno=0;
  dialog.oncancel=evento=>{if(cancelar.disabled) evento.preventDefault();};
  cancelar.onclick=()=>dialog.close();
  dialog.onclose=()=>{turno++;if(!dialog.isConnected) return;dialog.remove();(origen.isConnected?origen:document.querySelector('#training summary')).focus();};
  archivo.onchange=async()=>{
    const actual=++turno;
    confirmar.disabled=true;lista.replaceChildren();estado.textContent='';
    try {
      const f=archivo.files[0];
      if(!f) return;
      if(f.size>1048576) throw Error('El respaldo supera 1 MiB.');
      const contenido=JSON.parse(await f.text());
      const vista=await api(['leer']);
      const plan=await api(['previsualizar',vista.revision,null,contenido]);
      if(turno!==actual) return;
      datos=contenido;revision=plan.revision;
      estado.textContent=plan.nuevas.length+' nuevas · '+plan.duplicadas.length+' duplicadas · '+plan.conflictos.length+' en conflicto.';
      for(const [grupo,titulos] of [['Agregar',plan.nuevas],['Omitir duplicada',plan.duplicadas],['Conservar ficha existente',plan.conflictos]]) {
        for(const titulo of titulos) {const li=document.createElement('li');li.textContent=grupo+' · '+titulo;lista.append(li);}
      }
      confirmar.disabled=!plan.nuevas.length;
    } catch {if(turno===actual) estado.textContent='No se pudo previsualizar. Verificá la conexión y el JSON v1/v2 de hasta 1 MiB.';}
  };
  confirmar.onclick=async()=>{
    confirmar.disabled=true;archivo.disabled=true;cancelar.disabled=true;
    try {await api(['importar',revision,null,datos]);await mostrar();dialog.close();}
    catch {estado.textContent='No se pudo confirmar. Volvé a seleccionar el archivo para revisar las diferencias actuales.';archivo.value='';}
    finally {archivo.disabled=false;cancelar.disabled=false;}
  };
  dialog.showModal();archivo.focus();
}
