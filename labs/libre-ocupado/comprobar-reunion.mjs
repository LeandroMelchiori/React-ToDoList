import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {expect} from '@playwright/test';

export async function comprobarReunion({db,a,b,perfil}) {
  const grupo='Taller de muestra',externo='Grupo de lectura';
  await db.query('INSERT INTO grupo_lab VALUES ($1,$2)',[externo,'Bruno']);
  await db.query('INSERT INTO miembro_lab VALUES ($1,$2,$3,true)',[externo,'Carla',randomUUID()]);
  async function entrar(app,actor) {
    const p=await perfil(app,actor,actor==='Ana'?1280:390);
    await p.goto(app.origen+'/grupo');
    return p;
  }
  const ana=await entrar(a,'Ana'),bruno=await entrar(b,'Bruno');
  const carlaA=await entrar(a,'Carla'),carlaB=await entrar(b,'Carla');
  const ver=async(p,app)=>(await p.request.get(app.origen+'/grupo/vista')).json();
  const post=async(p,app,ruta)=>(await p.request.post(app.origen+'/grupo/'+ruta,{headers:{Origin:app.origen}})).status();
  const click=(p,name)=>p.getByRole('button',{name,exact:true}).click();
  assert.deepEqual(await ver(bruno,b),{rol:'Sin acceso'});
  assert.deepEqual(await ver(carlaA,a),{rol:'Sin acceso'});
  assert.equal(await post(bruno,b,'invitar/Carla'),403);
  for(const [nombre,p] of [['Bruno',bruno],['Carla',carlaB]]) {
    await click(ana,'Invitar a '+nombre);await click(p,'Aceptar invitación');
  }
  async function proponer() {
    await click(ana,'Proponer reunión');
    await click(bruno,'Aceptar reunión');
    return (await ver(ana,a)).reunion;
  }
  const caduca=await proponer();
  await db.query('UPDATE propuesta_lab SET vence=clock_timestamp() WHERE id=$1',[caduca.id]);
  assert.equal(await post(carlaB,b,'confirmar/'+caduca.id),409);
  assert.equal((await ver(ana,a)).reunion.estado,'Caducada');
  const ocupada=await proponer();
  await db.query('INSERT INTO ocupacion_lab(persona,inicio,fin) VALUES ($1,$2,$3)',['Carla',ocupada.inicio,ocupada.fin]);
  await click(carlaA,'Aceptar reunión');
  await expect(bruno.getByText(/UTC · Horario ocupado/)).toBeVisible();
  assert.equal((await db.query('SELECT count(*) FROM ocupacion_lab WHERE propuesta IS NOT NULL')).rows[0].count,'0');
  await db.query('DELETE FROM ocupacion_lab WHERE propuesta IS NULL AND persona=$1',['Carla']);
  const ultima=await proponer();
  const otraId=randomUUID();
  await db.query(`INSERT INTO propuesta_lab(grupo,id,inicio,fin,vence,estado,permisos,votos)
    VALUES ($1,$2,$3,$4,clock_timestamp()+interval '1 hour','Pendiente','{}',ARRAY['Bruno'])`,
    [externo,otraId,ultima.inicio,ultima.fin]);
  assert.equal((await ver(ana,a)).reunion.id,ultima.id);
  assert.equal(await post(bruno,b,'confirmar/'+otraId),409);
  const respuestas=await Promise.all([[carlaA,a],[carlaB,b]].map(([p,app])=>post(p,app,'confirmar/'+ultima.id)));
  assert.deepEqual(respuestas,[200,200]);
  await expect(bruno.getByText(/UTC · Reservada/)).toBeVisible();
  const reservas=await db.query('SELECT persona FROM ocupacion_lab WHERE propuesta=$1 ORDER BY persona',[ultima.id]);
  assert.deepEqual(reservas.rows.map(r=>r.persona),['Ana','Bruno','Carla']);
  const otra=await db.query('SELECT estado,votos FROM propuesta_lab WHERE grupo=$1 AND id=$2',[externo,otraId]);
  assert.deepEqual(otra.rows,[{estado:'Pendiente',votos:['Bruno']}]);
  assert.equal((await db.query('SELECT count(*) FROM propuesta_lab WHERE grupo=$1',[grupo])).rows[0].count,'3');
  return ultima.id;
}
