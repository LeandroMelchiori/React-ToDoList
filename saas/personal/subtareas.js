// Los cambios se confirman junto con el resto del detalle, con la revisión original.
export function checklist(section) {
  const list=section.querySelector('ul'), add=section.querySelector('button');
  let dirty=false;
  function row(item) {
    const li=document.createElement('li');
    li.dataset.id=item.id;
    const name=document.createElement('input');
    name.type='text'; name.required=true; name.maxLength=80; name.value=item.text;
    name.pattern='.*\\S.*';
    name.title='Escribí un nombre de subtarea.';
    name.oninvalid=()=>{section.open=true;};
    name.setAttribute('aria-label','Nombre de subtarea');
    const label=document.createElement('label');
    const done=document.createElement('input');
    done.type='checkbox'; done.checked=item.completed;
    label.append(done,' Realizada');
    const remove=document.createElement('button');
    remove.type='button'; remove.textContent='Eliminar subtarea';
    remove.onclick=()=>{
      const next=li.nextElementSibling ?? li.previousElementSibling;
      dirty=true; li.remove(); add.disabled=false;
      (next?.querySelector('input') ?? add).focus();
    };
    li.append(name,label,remove); list.append(li);
    add.disabled=list.children.length>=12;
    return name;
  }
  list.oninput=()=>{dirty=true;};
  add.onclick=()=>{dirty=true;row({id:crypto.randomUUID(),text:'',completed:false}).focus();};
  return {
    open(items) {
      list.replaceChildren(); section.open=false; dirty=false; add.disabled=false;
      for(const item of items) row(item);
    },
    changed:()=>dirty,
    values:()=>Array.from(list.children,li=>({id:li.dataset.id,text:li.querySelector('[type=text]').value,
      completed:li.querySelector('[type=checkbox]').checked}))
  };
}
