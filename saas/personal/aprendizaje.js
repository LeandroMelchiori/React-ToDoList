function el(tag,valor='') {
  const e=document.createElement(tag);e.textContent=valor;return e;
}
function seccion(titulo) {
  const d=el('details');d.append(el('summary',titulo));return d;
}
function entrada(form,nombre,tipo='text',obligatorio=true,max=1000) {
  const label=el('label',nombre),input=el(tipo==='textarea'?'textarea':'input');
  if(tipo!=='textarea') input.type=tipo;
  input.maxLength=max;input.required=obligatorio;label.append(input);form.append(label);return input;
}
function guardar(form,titulo,accion) {
  const enviar=el('button',titulo);form.append(enviar);
  form.onsubmit=async evento=>{
    evento.preventDefault();enviar.disabled=true;
    try {await accion();} catch(error){document.querySelector('#training-status').textContent=error.message;}
    finally {enviar.disabled=false;}
  };
}
export function detalleAprendizaje(f,cambiar,boton,crearTarea) {
  const biblioteca=seccion('Biblioteca');
  const materiales=f.material ? [{nombre:'Material principal',url:f.material,nota:''},...f.materiales] : f.materiales;
  for(const m of materiales) {
    const p=el('p'),a=el('a',m.nombre);a.href=m.url;a.target='_blank';a.rel='noopener noreferrer';
    p.append(a,el('span',m.nota?' · '+m.nota:''));biblioteca.append(p);
  }
  const material=el('form'),nombre=entrada(material,'Nombre del material','text',true,120),
    url=entrada(material,'URL del material','url',true,2000),nota=entrada(material,'Nota del material','textarea',false,2000);
  guardar(material,'Añadir material',()=>cambiar('material',f.id,{nombre:nombre.value,url:url.value,nota:nota.value}));
  biblioteca.append(material);
  const plan=seccion('Plan de estudio');
  for(const p of f.pasos) {
    const fila=el('p',p.nombre+' · '+(p.hecho?'Hecho':'Pendiente'));
    fila.append(boton(p.hecho?'Reabrir paso':'Marcar hecho',()=>cambiar('marcarPaso',f.id,{id:p.id,hecho:!p.hecho})),
      boton('Preparar tarea del paso',()=>crearTarea(p.nombre)));plan.append(fila);
  }
  const paso=el('form'),ejercicio=entrada(paso,'Paso o ejercicio','text',true,120);
  guardar(paso,'Añadir paso',()=>cambiar('paso',f.id,{nombre:ejercicio.value}));plan.append(paso);
  const historia=seccion('Prácticas e historial');
  const anteriores=f.practicas-f.historial.length;
  if(anteriores) historia.append(el('p','Prácticas sin detalle: '+anteriores));
  for(const h of [...f.historial].sort((a,b)=>b.fecha.localeCompare(a.fecha))) {
    historia.append(el('h4',h.fecha),el('p',h.resultado));
    if(h.dificultades) historia.append(el('p','Dificultades: '+h.dificultades));
    if(h.aprendido) historia.append(el('p','Aprendizaje: '+h.aprendido));
  }
  const registro=el('form'),fecha=entrada(registro,'Fecha de práctica','date'),
    resultado=entrada(registro,'Resultado','textarea'),dificultades=entrada(registro,'Dificultades','textarea',false),
    aprendido=entrada(registro,'Conocimiento adquirido','textarea',false);
  const hoy=new Date();fecha.value=new Date(hoy.getTime()-hoy.getTimezoneOffset()*60000).toISOString().slice(0,10);
  guardar(registro,'Registrar práctica',()=>cambiar('practicar',f.id,{fecha:fecha.value,resultado:resultado.value,
    dificultades:dificultades.value,aprendido:aprendido.value}));historia.append(registro);
  const dominio=seccion('Dominio · '+f.dominio),form=el('form'),label=el('label','Nivel de dominio'),nivel=el('select');
  for(const [valor,descripcion] of [['Sin evaluar','Sin evaluar'],['Conocer','Conocer · reconocer conceptos'],
    ['Comprender','Comprender · explicar con palabras propias'],['Aplicar','Aplicar · resolver un ejercicio']]) {
    const opt=el('option',descripcion);opt.value=valor;nivel.append(opt);
  }
  nivel.value=f.dominio;label.append(nivel);form.append(label);
  guardar(form,'Guardar dominio',()=>cambiar('dominio',f.id,{nivel:nivel.value}));dominio.append(form);
  const repaso=seccion(f.repaso?'Repaso sugerido · '+f.repaso.fecha:'Repasos espaciados');
  const preferencias=el('form'),dia=entrada(preferencias,'Próxima fecha sugerida','date');
  dia.value=f.repaso?.fecha??fecha.value;
  const frecuencia=el('label','Intervalo'),dias=el('select');
  for(const n of [1,3,7,14,30]) {const o=el('option',n+' días');o.value=n;dias.append(o);}
  dias.setAttribute('aria-label','Intervalo');
  dias.value=f.repaso?.dias??7;frecuencia.append(dias);preferencias.append(frecuencia);
  guardar(preferencias,'Guardar sugerencia',()=>cambiar('configurarRepaso',f.id,{dias:Number(dias.value),fecha:dia.value}));
  repaso.append(preferencias);
  if(f.repaso) {
    repaso.append(boton('Sugerir próximo intervalo',()=>{
      const proxima=new Date(f.repaso.fecha>fecha.value?f.repaso.fecha:fecha.value);
      proxima.setUTCDate(proxima.getUTCDate()+f.repaso.dias);
      return cambiar('configurarRepaso',f.id,{...f.repaso,fecha:proxima.toISOString().slice(0,10)});
    }),boton('Quitar sugerencia',()=>cambiar('configurarRepaso',f.id,null)));
  }
  return [biblioteca,plan,historia,dominio,repaso];
}
