window.leer=async()=>{
  const respuesta=await fetch('/vista',{cache:'no-store'});
  if(!respuesta.ok) throw Error('Lectura no disponible');
  return respuesta.json();
};
window.actuar=async(accion,valor)=>{
  const ruta='/'+accion+(valor?'/'+encodeURIComponent(valor):'');
  const respuesta=await fetch(ruta,{method:'POST'});
  if(!respuesta.ok) throw Error('Acción no disponible');
};
addEventListener('DOMContentLoaded',()=>{
  const eventos=new EventSource('/avisos');
  eventos.onmessage=()=>window.actualizar();
  eventos.onerror=()=>window.actualizar();
});
