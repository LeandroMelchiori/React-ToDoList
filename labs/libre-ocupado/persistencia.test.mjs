import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {chromium,expect} from '@playwright/test';
import pg from 'pg';
import {preparar,servir} from './persistencia.mjs';

if(process.env.NODE_ENV!=='test'||process.env.PGHOST!=='127.0.0.1'||process.env.PGDATABASE!=='postgres')
  throw Error('Usar la instancia ficticia desechable indicada en el README.');
const db=new pg.Pool();
const sesiones=new Map();
let app,navegador;
try {
  await preparar(db);
  assert.equal((await db.query('SELECT count(*) FROM disponibilidad_lab')).rows[0].count,'0');
  app=await servir(db,sesiones);
  navegador=await chromium.launch({executablePath:process.env.CHROMIUM});
  async function perfil(actor,width) {
    const contexto=await navegador.newContext({viewport:{width,height:844}});
    const token=randomBytes(32).toString('hex');
    sesiones.set(token,actor);
    await contexto.addCookies([{name:'sesion',value:token,url:app.origen,httpOnly:true,sameSite:'Strict'}]);
    const p=await contexto.newPage();
    await p.goto(app.origen);
    return p;
  }
  async function reiniciar() {
    const puerto=app.puerto;
    await app.cerrar();
    sesiones.clear();
    app=await servir(db,sesiones,puerto);
  }
  let ana=await perfil('Ana',1280), bruno=await perfil('Bruno',390);
  const ajena=await perfil('Carla',390);
  assert.equal((await ajena.request.get(app.origen+'/vista')).status(),403);
  const vista=async p=>(await p.request.get(app.origen+'/vista')).json();
  const pulsar=(p,name)=>p.getByRole('button',{name,exact:true}).click();
  await pulsar(ana,'Invitar a Bruno');
  const invitacion=await vista(bruno);
  assert.equal(invitacion.intervalos,undefined);
  assert.equal((await ajena.request.post(app.origen+'/aceptar/'+invitacion.invitacion,{headers:{Origin:app.origen}})).status(),403);
  await pulsar(bruno,'Aceptar invitación');
  const esperado=[{inicio:'09:00',fin:'10:00',estado:'Ocupado'},{inicio:'10:00',fin:'12:00',estado:'Libre'}];
  assert.deepEqual((await vista(bruno)).intervalos,esperado);
  await reiniciar();
  assert.equal((await bruno.request.get(app.origen+'/vista')).status(),403);
  ana=await perfil('Ana',1280);
  bruno=await perfil('Bruno',390);
  const otra=await perfil('Bruno',1280);
  for(const p of [bruno,otra]) await expect(p.getByText('09:00–10:00 · Ocupado')).toBeVisible();
  await pulsar(ana,'Revocar acceso');
  await expect(ana.getByRole('button',{name:'Invitar a Bruno'})).toBeVisible();
  for(const p of [bruno,otra]) {
    assert.deepEqual(await vista(p),{estado:'cerrado'});
    await expect(p.getByText('Sin acceso compartido')).toBeVisible();
    await expect(p.getByText(/Ocupado/)).toHaveCount(0);
  }
  await reiniciar();
  bruno=await perfil('Bruno',390);
  assert.deepEqual(await vista(bruno),{estado:'cerrado'});
  await expect(bruno.getByText('Sin acceso compartido')).toBeVisible();
  console.log('PASS consentimiento, identidad ajena, proyección mínima, persistencia, revocación en dos sesiones y reinicio.');
} finally {
  await navegador?.close();
  await app?.cerrar();
  await db.end();
}
