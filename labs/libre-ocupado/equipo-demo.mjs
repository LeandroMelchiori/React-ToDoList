import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {grupoPrivado} from './grupo.mjs';
import {reuniones,inicio} from './reunion.mjs';
import {laboratorio} from './permiso.mjs';

const grupo=grupoPrivado();
const disponibilidad=laboratorio();
let ahora=inicio-3_600_000;
const agendas=new Map(['Ana','Bruno','Carla'].map(p=>[p,[]]));
const reunionesGrupo=reuniones(grupo,agendas,()=>ahora);
const consultar=actor=>({...grupo.leer(actor),reunion:reunionesGrupo.leer(actor)});
function operar(actor,accion,valor) {
  if(['proponer','confirmar'].includes(accion)) reunionesGrupo.actuar(actor,accion,valor);
  else grupo.actuar(actor,accion,valor);
}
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
    await pulsar(ana,'Invitar a Carla');
    await pulsar(carla,'Aceptar invitación');
    async function iniciar() {
      await pulsar(ana,'Proponer reunión');
      await pulsar(bruno,'Aceptar reunión');
      await expect(ana.getByText('2 de 3 aceptaciones')).toBeVisible();
      assert.equal(agendas.get('Ana').length,0);
    }
    await iniciar();
    const anterior=reunionesGrupo.leer('Carla').id;
    await pulsar(ana,'Revocar a Bruno');
    await expect(carla.getByText(/UTC · Revocada/)).toBeVisible();
    assert.throws(()=>reunionesGrupo.actuar('Carla','confirmar',anterior));
    await pulsar(ana,'Invitar a Bruno');
    await pulsar(bruno,'Aceptar invitación');
    await iniciar();
    ahora+=300_000;
    await carla.reload();
    await expect(carla.getByText(/UTC · Caducada/)).toBeVisible();
    assert.throws(()=>reunionesGrupo.actuar('Carla','confirmar',reunionesGrupo.leer('Ana').id));
    await iniciar();
    agendas.get('Bruno').push({inicio:inicio+60_000,fin:inicio+120_000,titulo:'Dato privado'});
    await pulsar(carla,'Aceptar reunión');
    await expect(ana.getByText(/UTC · Horario ocupado/)).toBeVisible();
    assert.deepEqual([...agendas.values()].map(a=>a.length),[0,1,0]);
    agendas.get('Bruno').pop();
    await iniciar();
    assert.throws(()=>reunionesGrupo.actuar('Carla','confirmar',anterior));
    await pulsar(carla,'Aceptar reunión');
    await expect(bruno.getByText(/UTC · Reservada/)).toBeVisible();
    assert.throws(()=>reunionesGrupo.actuar('Carla','confirmar',reunionesGrupo.leer('Ana').id));
    assert.deepEqual([...agendas.values()].map(a=>a.length),[1,1,1]);
    console.log('PASS unanimidad, caducidad, revocación, revalidación y reserva única.');
    console.log('PASS grupo privado, roles, consentimiento, revocación y aislamiento.');
  }
} finally {await navegador.close();}
