import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {grupoPrivado} from './grupo.mjs';
import {laboratorio} from './permiso.mjs';

const grupo=grupoPrivado();
const disponibilidad=laboratorio();
const consultar=actor=>grupo.leer(actor);
const operar=(actor,accion,valor)=>grupo.actuar(actor,accion,valor);
const html=await readFile(new URL('./equipo.html',import.meta.url),'utf8');
const demo=process.argv.includes('--demo');
const navegador=await chromium.launch({headless:!demo,executablePath:process.env.CHROMIUM});
const paginas=[];
async function perfil(actor,width) {
  const contexto=await navegador.newContext({viewport:{width,height:844}});
  const pagina=await contexto.newPage();
  await pagina.route('https://fixture.invalid/',r=>r.fulfill({contentType:'text/html',body:html}));
  await pagina.exposeFunction('consultar',()=>consultar(actor));
  await pagina.exposeFunction('operar',async(accion,valor)=>{
    operar(actor,accion,valor);
    await Promise.all(paginas.filter(p=>p!==pagina).map(p=>p.evaluate(()=>window.actualizar())));
  });
  await pagina.goto('https://fixture.invalid/');
  paginas.push(pagina);
  return pagina;
}
const pulsar=(p,nombre)=>p.getByRole('button',{name:nombre,exact:true}).click();
try {
  const ana=await perfil('Ana',1280), bruno=await perfil('Bruno',390), carla=await perfil('Carla',390);
  if(demo) await new Promise(r=>process.once('SIGINT',r));
  else {
    await pulsar(ana,'Invitar a Bruno');
    const vieja=grupo.leer('Bruno').invitacion;
    assert.throws(()=>grupo.actuar('Carla','unirse',vieja));
    await expect(carla.getByText('Sin acceso',{exact:true})).toBeVisible();
    await pulsar(bruno,'Aceptar invitación');
    await expect(ana.getByText('Bruno · Miembro')).toBeVisible();
    assert.deepEqual(grupo.leer('Bruno'),{rol:'Miembro'});
    assert.deepEqual(disponibilidad.leer('Bruno'),{estado:'cerrado'});
    assert.throws(()=>grupo.actuar('Bruno','invitar','Carla'));
    await pulsar(ana,'Revocar a Bruno');
    await expect(bruno.getByText('Sin acceso',{exact:true})).toBeVisible();
    await pulsar(ana,'Invitar a Bruno');
    assert.throws(()=>grupo.actuar('Bruno','unirse',vieja));
    await pulsar(bruno,'Aceptar invitación');
    console.log('PASS grupo privado, roles, consentimiento, revocación y aislamiento.');
  }
} finally {await navegador.close();}
