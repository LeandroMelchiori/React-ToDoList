import {importarFormacion} from './importar-formacion.js';
import {detalleAprendizaje} from './aprendizaje.js';
import './formacion.css';
const campos=[
  ['tema','Tema',120],['area','Área',100],['prioridad','Prioridad',['Alta','Media','Baja']],
  ['estado','Estado',['Por empezar','En curso','Pausada','Finalizada']],
  ['objetivo','Objetivo',500],['practica','Próximo paso de práctica',120],
  ['material','Enlace al material',2000],['notas','Notas Markdown · ejercicios, preguntas y evidencia',8000]
];
function elemento(tag,texto='') {
  const nodo=document.createElement(tag);
  nodo.textContent=texto;
  return nodo;
}
function notasMarkdown(texto) {
  const bloque=elemento('div');
  let lista;
  for(const linea of texto.split('\n')) {
    if(linea.startsWith('- ')) {
      if(!lista) {lista=elemento('ul');bloque.append(lista);}
      lista.append(elemento('li',linea.slice(2)));
    } else {
      lista=undefined;
      if(linea.startsWith('# ')) bloque.append(elemento('h4',linea.slice(2)));
      else if(linea) bloque.append(elemento('p',linea));
    }
  }
  return bloque;
}

export function iniciarFormacion(api,crearTarea) {
  const seccion=document.querySelector('#training'), panel=document.querySelector('#training-view');
  const mensaje=document.querySelector('#training-status');
  let vista,turno=0,ocupado=false;
  function boton(nombre,accion) {
    const b=elemento('button',nombre);
    b.type='button';
    b.onclick=async()=>{
      if(ocupado) return;
      try {await accion();} catch(error) {mensaje.textContent=error.message;}
    };
    return b;
  }
  async function cambiar(accion,id,datos) {
    if(ocupado) return;
    ocupado=true;
    try {
      const respuesta=await api([accion,vista.revision,id,datos]);
      if(seccion.open) {
        vista=respuesta; mostrar();
        const tarjeta=[...panel.querySelectorAll('article')].find(a=>a.dataset.ficha===id);
        const destino=accion==='configurarRepaso' ? tarjeta?.querySelector('details:last-child summary') : tarjeta?.querySelector('h3');
        (destino??panel.querySelector('button'))?.focus();
      }
    } finally {ocupado=false;}
  }
  function formulario(ficha) {
    const form=elemento('form'), controles={};
    for(const [clave,nombre,opciones] of campos) {
      const etiqueta=elemento('label',nombre);
      const input=elemento(Array.isArray(opciones)?'select':clave==='notas'?'textarea':'input');
      if(Array.isArray(opciones)) for(const valor of opciones) input.append(elemento('option',valor));
      else input.maxLength=opciones;
      if(clave==='material') input.type='url';
      input.required=['tema','practica'].includes(clave);
      input.value=ficha?.[clave]??(clave==='prioridad'?'Media':Array.isArray(opciones)?opciones[0]:'');
      etiqueta.append(input);form.append(etiqueta);controles[clave]=input;
    }
    const guardar=elemento('button','Guardar ficha');
    form.append(guardar,boton('Cancelar edición',mostrar));
    form.onsubmit=async evento=>{
      evento.preventDefault();
      try {
        const datos=Object.fromEntries(Object.entries(controles).map(([k,input])=>[k,input.value]));
        await cambiar(ficha?'editar':'crear',ficha?.id,datos);
      } catch(error) {mensaje.textContent=error.message;}
    };
    panel.replaceChildren(form);controles.tema.focus();
  }
  async function exportar() {
    const actual=await api(['leer']);
    if(!actual.activa) {vista=actual;mostrar();return;}
    const url=URL.createObjectURL(new Blob([JSON.stringify({version:2,fichas:actual.fichas},null,2)],{type:'application/json'}));
    const enlace=elemento('a');enlace.href=url;enlace.download='formacion.json';enlace.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function mostrar() {
    panel.replaceChildren();mensaje.textContent='';
    if(!vista.activa) {document.querySelector('#formacion-importacion')?.close();panel.append(boton('Activar Formación',()=>cambiar('activar')));return;}
    const importar=boton('Importar JSON',()=>importarFormacion(api,consultar,importar));
    panel.append(boton('Nueva ficha',()=>formulario()),boton('Exportar JSON',exportar),importar);
    for(const ficha of vista.fichas) {
      const tarjeta=elemento('article');tarjeta.dataset.ficha=ficha.id;
      tarjeta.append(elemento('h3',ficha.tema),elemento('p',[ficha.area,ficha.prioridad,ficha.estado].filter(Boolean).join(' · ')));
      tarjeta.querySelector('h3').tabIndex=-1;
      if(ficha.objetivo) tarjeta.append(elemento('p',ficha.objetivo));
      tarjeta.append(elemento('p','Próximo paso: '+ficha.practica),notasMarkdown(ficha.notas));
      tarjeta.append(elemento('p','Prácticas realizadas: '+ficha.practicas),
        ...detalleAprendizaje(ficha,cambiar,boton,crearTarea),
        boton('Preparar tarea',()=>crearTarea(ficha.practica)),boton('Editar ficha',()=>formulario(ficha)),
        boton('Eliminar ficha',()=>{if(confirm('¿Eliminar esta ficha de Formación?')) return cambiar('eliminar',ficha.id);}));
      panel.append(tarjeta);
    }
    panel.append(boton('Desactivar Formación',()=>cambiar('desactivar')));
  }
  async function consultar() {
    const actual=++turno;
    if(!seccion.open) {vista=undefined;panel.replaceChildren();mensaje.textContent='';return;}
    try {
      const nueva=await api(['leer']);
      if(actual!==turno || !seccion.open || ocupado) return;
      if(!vista || vista.activa!==nueva.activa || (!panel.querySelector(':scope > form, article details[open]') && nueva.revision!==vista.revision)) {
        vista=nueva;mostrar();
      }
    } catch(error) {
      if(actual===turno) {document.querySelector('#formacion-importacion')?.close();vista=undefined;panel.replaceChildren();mensaje.textContent=error.message;}
    }
  }
  seccion.ontoggle=consultar;
  setInterval(()=>{if(seccion.open && !ocupado) consultar();},2000);
}
