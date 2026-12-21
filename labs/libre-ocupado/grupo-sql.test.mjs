import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {chromium,expect} from '@playwright/test';
import pg from 'pg';
import {preparar,servir} from './persistencia.mjs';

if(process.env.NODE_ENV!=='test'||process.env.PGHOST!=='127.0.0.1'||process.env.PGDATABASE!=='postgres')
  throw Error('Usar PostgreSQL local desechable');
const db=new pg.Pool(), sesiones=new Map();
let app,browser;
try {
  await preparar(db);
  assert.equal((await db.query('SELECT count(*) FROM miembro_lab')).rows[0].count,'0');
  app=await servir(db,sesiones);
  browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  async function perfil(actor,width) {
    const contexto=await browser.newContext({viewport:{width,height:844}});
    const token=randomBytes(32).toString('hex');
    sesiones.set(token,actor);
    await contexto.addCookies([{name:'sesion',value:token,url:app.origen,httpOnly:true,sameSite:'Strict'}]);
    const p=await contexto.newPage();
    await p.goto(app.origen+'/grupo');
    return p;
  }
  async function reiniciar() {
    await app.cerrar();
    sesiones.clear();
    app=await servir(db,sesiones);
  }
  const pulsar=(p,n)=>p.getByRole('button',{name:n,exact:true}).click();
  const vista=async p=>(await p.request.get(app.origen+'/grupo/vista')).json();
  const escribir=(p,ruta)=>p.request.post(app.origen+'/grupo/'+ruta,{headers:{Origin:app.origen}});
  let ana=await perfil('Ana',1280),bruno=await perfil('Bruno',390);
  const carla=await perfil('Carla',390);
  assert.deepEqual(await vista(carla),{rol:'Sin acceso'});
  await pulsar(ana,'Invitar a Bruno');
  const {invitacion}=await vista(bruno);
  assert.equal((await escribir(carla,'unirse/'+invitacion)).status(),403);
  await pulsar(bruno,'Aceptar invitación');
  await expect(bruno.getByText('Taller de muestra')).toBeVisible();
  assert.equal((await escribir(bruno,'invitar/Carla')).status(),403);
  assert.deepEqual(await (await bruno.request.get(app.origen+'/vista')).json(),{estado:'cerrado'});
  await reiniciar();
  ana=await perfil('Ana',1280);bruno=await perfil('Bruno',390);
  await expect(ana.getByText('Bruno · Miembro')).toBeVisible();
  await expect(bruno.getByText('Taller de muestra')).toBeVisible();
  await pulsar(ana,'Revocar a Bruno');
  await expect(ana.getByRole('button',{name:'Invitar a Bruno'})).toBeVisible();
  assert.deepEqual(await vista(bruno),{rol:'Sin acceso'});
  await expect(bruno.getByText('Taller de muestra')).toHaveCount(0);
  await reiniciar();
  bruno=await perfil('Bruno',390);
  await expect(bruno.getByText('Sin acceso')).toBeVisible();
  assert.equal((await escribir(bruno,'unirse/'+invitacion)).status(),403);
  console.log('PASS grupo privado HTTP/SQL, consentimiento, roles, aislamiento, revocación y dos reinicios');
} finally {await browser?.close();await app?.cerrar();await db.end();}
