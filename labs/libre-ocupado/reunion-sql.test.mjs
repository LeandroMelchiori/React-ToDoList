import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {chromium,expect} from '@playwright/test';
import pg from 'pg';
import {preparar,servir} from './persistencia.mjs';

if(process.env.NODE_ENV!=='test' || process.env.PGHOST!=='127.0.0.1' || process.env.PGDATABASE!=='postgres')
  throw Error('Se requiere una base local descartable');
const db=new pg.Pool();
let server,browser;
const sesiones=new Map();
async function perfil(actor,ancho) {
  const token=randomBytes(32).toString('hex');
  sesiones.set(token,actor);
  const ctx=await browser.newContext({viewport:{width:ancho,height:844}});
  await ctx.addCookies([{name:'sesion',value:token,url:server.origen,httpOnly:true}]);
  const pagina=await ctx.newPage();
  await pagina.goto(server.origen+'/grupo');
  return pagina;
}
const click=(p,nombre)=>p.getByRole('button',{name:nombre,exact:true}).click();
const vista=async p=>(await p.request.get(server.origen+'/grupo/vista')).json();
const confirmar=async(p,id)=>(await p.request.post(server.origen+'/grupo/confirmar/'+id,{headers:{Origin:server.origen}})).status();
const reservas=async()=>(await db.query('SELECT count(*)::int AS total FROM ocupacion_lab WHERE propuesta IS NOT NULL')).rows[0].total;
try {
  await preparar(db);
  assert.equal((await db.query('SELECT count(*) FROM propuesta_lab')).rows[0].count,'0');
  server=await servir(db,sesiones);
  browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  let ana=await perfil('Ana',1280),bruno=await perfil('Bruno',390),carla=await perfil('Carla',390);
  const tercero=await perfil('Diego',390);
  for(const [nombre,p] of [['Bruno',bruno],['Carla',carla]]) {
    await click(ana,'Invitar a '+nombre);
    await click(p,'Aceptar invitación');
  }
  async function proponer() {
    await click(ana,'Proponer reunión');
    await expect(ana.getByText(/UTC · Pendiente/)).toBeVisible();
    return (await vista(ana)).reunion;
  }
  let propuesta=await proponer();
  assert.equal(await confirmar(tercero,propuesta.id),403);
  await click(bruno,'Aceptar reunión');
  assert.equal(await reservas(),0);
  await click(ana,'Revocar a Bruno');
  assert.equal(await confirmar(bruno,propuesta.id),403);
  await click(ana,'Invitar a Bruno');
  await click(bruno,'Aceptar invitación');
  assert.equal(await confirmar(carla,propuesta.id),409);
  assert.equal((await vista(ana)).reunion.estado,'Revocada');
  propuesta=await proponer();
  await db.query("UPDATE propuesta_lab SET vence=clock_timestamp() WHERE id=$1",[propuesta.id]);
  assert.equal(await confirmar(bruno,propuesta.id),409);
  assert.equal((await vista(ana)).reunion.estado,'Caducada');
  propuesta=await proponer();
  await click(bruno,'Aceptar reunión');
  await db.query("INSERT INTO ocupacion_lab(persona,inicio,fin) VALUES ('Bruno',$1,$2)",[propuesta.inicio,propuesta.fin]);
  await click(carla,'Aceptar reunión');
  await expect(ana.getByText(/UTC · Horario ocupado/)).toBeVisible();
  assert.equal(await reservas(),0);
  await db.query("DELETE FROM ocupacion_lab WHERE propuesta IS NULL AND persona='Bruno'");
  propuesta=await proponer();
  await click(bruno,'Aceptar reunión');
  await server.cerrar(); sesiones.clear(); server=await servir(db,sesiones);
  ana=await perfil('Ana',1280); carla=await perfil('Carla',390);
  const segunda=await perfil('Carla',1280);
  await expect(carla.getByText('2 de 3 aceptaciones')).toBeVisible();
  assert.deepEqual(await Promise.all([confirmar(carla,propuesta.id),confirmar(segunda,propuesta.id)]),[200,200]);
  await expect(ana.getByText(/UTC · Reservada/)).toBeVisible();
  assert.equal(await reservas(),3);
  const publica=(await vista(carla)).reunion;
  assert.deepEqual(Object.keys(publica).sort(),['aceptadas','estado','fin','id','inicio','puedeAceptar','puedeProponer'].sort());
  await server.cerrar(); sesiones.clear(); server=await servir(db,sesiones);
  bruno=await perfil('Bruno',390);
  await expect(bruno.getByText(/UTC · Reservada/)).toBeVisible();
  assert.equal(await confirmar(bruno,propuesta.id),200);
  assert.equal(await reservas(),3);
  console.log('PASS invitación, votos, terceros, revocación, vencimiento, solapamiento, concurrencia, privacidad y reinicios');
} finally {await browser?.close();await server?.cerrar();await db.end();}
