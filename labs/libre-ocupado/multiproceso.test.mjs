import {comprobarReunion} from './comprobar-reunion.mjs';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import pg from 'pg';
import {preparar,servir} from './persistencia.mjs';
import {ventana} from './permiso.mjs';

if(process.env.NODE_ENV!=='test'||process.env.PGHOST!=='127.0.0.1'||process.env.PGDATABASE!=='postgres')
  throw Error('Requiere una base local desechable de prueba.');
if(process.argv.includes('--http')) {
  const db=new pg.Pool();
  const sesiones=new Map();
  const app=await servir(db,sesiones);
  process.on('message',({actor,token})=>{
    sesiones.set(token,actor);
    process.send('sesión lista');
  });
  process.once('disconnect',async()=>{await app.cerrar();await db.end();});
  process.send(app.origen);
} else {
  const hijos=new Set();
  let navegador;
  async function arrancar() {
    const hijo=fork(new URL(import.meta.url),['--http']);
    hijos.add(hijo);
    const [origen]=await once(hijo,'message');
    return {hijo,origen};
  }
  async function detener({hijo}) {
    const salida=once(hijo,'exit');
    hijo.disconnect();
    const [codigo]=await salida;
    hijos.delete(hijo);
    assert.equal(codigo,0);
  }
  async function perfil({hijo,origen},actor,width) {
    const contexto=await navegador.newContext({viewport:{width,height:844}});
    const token=randomBytes(32).toString('hex');
    const lista=once(hijo,'message');
    hijo.send({actor,token});
    await lista;
    await contexto.addCookies([{name:'sesion',value:token,url:origen,httpOnly:true,sameSite:'Strict'}]);
    const pagina=await contexto.newPage();
    await pagina.goto(origen);
    return pagina;
  }
  const vista=async(p,app)=>(await p.request.get(app.origen+'/vista')).json();
  const pulsar=(p,name)=>p.getByRole('button',{name,exact:true}).click();
  const db=new pg.Pool();
  try {
    await preparar(db);
    assert.equal((await db.query('SELECT count(*) FROM disponibilidad_lab')).rows[0].count,'0');
    let a=await arrancar(), b=await arrancar();
    assert.notEqual(a.hijo.pid,b.hijo.pid);
    navegador=await chromium.launch({executablePath:process.env.CHROMIUM});
    const ana=await perfil(a,'Ana',1280), bruno=await perfil(b,'Bruno',390);
    const ajena=await perfil(b,'Carla',390);
    assert.equal((await ajena.request.get(b.origen+'/vista')).status(),403);
    await pulsar(ana,'Invitar a Bruno');
    await pulsar(bruno,'Aceptar invitación');
    await expect(ana.getByText('Compartido con Bruno')).toBeVisible();
    await expect(bruno.getByText('09:00–10:00 · Ocupado')).toBeVisible();
    assert.deepEqual(await vista(bruno,b),{estado:'aceptado',ventana,intervalos:[
      {inicio:'09:00',fin:'10:00',estado:'Ocupado'},{inicio:'10:00',fin:'12:00',estado:'Libre'}
    ]});
    const respuesta=ana.waitForResponse(r=>r.url()===a.origen+'/revocar' && r.status()===200);
    await pulsar(ana,'Revocar acceso');
    await respuesta;
    assert.deepEqual(await vista(bruno,b),{estado:'cerrado'});
    await expect(bruno.getByText('Sin acceso compartido')).toBeVisible();
    await expect(bruno.getByText(/Ocupado/)).toHaveCount(0);
    const reunion=await comprobarReunion({db,a,b,perfil});
    const origenes=[a.hijo.pid,b.hijo.pid];
    await detener(a); await detener(b);
    a=await arrancar(); b=await arrancar();
    for(const proceso of [a,b]) {
      const nueva=await perfil(proceso,'Bruno',390);
      await expect(nueva.getByText('Sin acceso compartido')).toBeVisible();
      assert.deepEqual(await vista(nueva,proceso),{estado:'cerrado'});
      await nueva.goto(proceso.origen+'/grupo');
      await expect(nueva.getByText(/UTC · Reservada/)).toBeVisible();
      assert.equal((await (await nueva.request.get(proceso.origen+'/grupo/vista')).json()).reunion.id,reunion);
    }
    assert.deepEqual((await db.query('SELECT persona FROM ocupacion_lab WHERE propuesta=$1 ORDER BY persona',[reunion])).rows,
      [{persona:'Ana'},{persona:'Bruno'},{persona:'Carla'}]);
    console.log('PASS grupo ajeno aislado, vencimiento, ocupación tardía, doble confirmación y tres reservas tras reinicio');
    console.log('PASS HTTP independientes %s → %s; lectura posterior al acuse cerrada, retirada por SSE sin recarga, contrato mínimo, identidad ajena rechazada y reinicio.',origenes,[a.hijo.pid,b.hijo.pid]);
  } finally {
    await navegador?.close();
    for(const hijo of hijos) await detener({hijo});
    await db.end();
  }
}
