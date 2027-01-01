import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {laboratorio,ventana} from './permiso.mjs';

const servicio=laboratorio();
const html=await readFile(new URL('./panel.html',import.meta.url),'utf8');
const demo=process.argv.includes('--demo');
const browser=await chromium.launch({headless:!demo,executablePath:process.env.CHROMIUM});
const paginas=[];
let demorar,fallar=false;
async function perfil(actor,width) {
  const contexto=await browser.newContext({viewport:{width,height:844}});
  const pagina=await contexto.newPage();
  await pagina.route('https://fixture.invalid/',route=>route.fulfill({contentType:'text/html',body:html}));
  await pagina.exposeFunction('leer',async()=>{
    const datos=servicio.leer(actor);
    if (actor==='Bruno' && fallar) throw Error('Lectura interrumpida');
    if (actor==='Bruno' && demorar) {
      const retener=demorar;
      demorar=undefined;
      await retener();
    }
    return {...datos,titular:actor==='Ana',...(actor==='Ana'||datos.estado!=='cerrado'?{ventana}:{})};
  });
  await pagina.exposeFunction('actuar',async(accion,valor)=>{
    servicio.actuar(actor,accion,valor);
    await Promise.all(paginas.filter(p=>p!==pagina).map(p=>p.evaluate(()=>window.actualizar())));
  });
  await pagina.goto('https://fixture.invalid/');
  paginas.push(pagina);
  return pagina;
}
try {
  const ana=await perfil('Ana',1280), bruno=await perfil('Bruno',390);
  if (demo) {
    console.log('Ana y Bruno en ventanas separadas. Ctrl+C para cerrar.');
    await new Promise(resolve=>process.once('SIGINT',resolve));
  } else {
    await expect(bruno.getByText('Sin acceso compartido')).toBeVisible();
    await ana.getByRole('button',{name:'Invitar a Bruno'}).click();
    const anterior=servicio.leer('Bruno').invitacion;
    assert.deepEqual(Object.keys(servicio.leer('Bruno')).sort(),['estado','invitacion']);
    assert.throws(()=>servicio.actuar('Carla','aceptar',anterior));
    await bruno.getByRole('button',{name:'Aceptar invitación'}).click();
    const esperado=[{inicio:'09:00',fin:'10:00',estado:'Ocupado'},{inicio:'10:00',fin:'12:00',estado:'Libre'}];
    assert.deepEqual(servicio.leer('Bruno').intervalos,esperado);
    assert.deepEqual(servicio.leer('Carla'),{estado:'cerrado'});
    await expect(bruno.getByText('09:00–10:00 · Ocupado')).toBeVisible();
    fallar=true;
    await bruno.evaluate(()=>window.actualizar());
    await expect(bruno.getByText('Disponibilidad no disponible')).toBeVisible();
    await expect(bruno.getByText(/Ocupado/)).toHaveCount(0);
    fallar=false;
    let soltar,iniciar;
    const iniciada=new Promise(resolve=>{iniciar=resolve;});
    demorar=()=>new Promise(resolve=>{soltar=resolve; iniciar();});
    const vieja=bruno.evaluate(()=>window.actualizar());
    await iniciada;
    await ana.getByRole('button',{name:'Revocar acceso'}).click();
    await expect(bruno.getByText('Sin acceso compartido')).toBeVisible();
    soltar();
    await vieja;
    await expect(bruno.getByText(/Ocupado/)).toHaveCount(0);
    await ana.getByRole('button',{name:'Invitar a Bruno'}).click();
    assert.throws(()=>servicio.actuar('Bruno','aceptar',anterior));
    console.log('PASS consentimiento, destinatario, ventana UTC, campos mínimos, error de lectura, revocación y respuesta tardía.');
  }
} finally {await browser.close();}
