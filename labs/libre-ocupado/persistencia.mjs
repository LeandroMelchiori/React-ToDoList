import {prepararReunion,vistaEquipo,votarReunion} from './reunion-sql.mjs';
import {prepararGrupo,cambiarGrupo} from './grupo-sql.mjs';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {intervalos,ventana} from './permiso.mjs';

// Una única ventana ficticia y un único par de identidades en esta base de ensayo.
export async function preparar(db) {
  await prepararGrupo(db);
  await prepararReunion(db);
  await db.query(`CREATE TABLE IF NOT EXISTS disponibilidad_lab (
    titular text PRIMARY KEY, destinatario text NOT NULL, invitacion uuid NOT NULL,
    aceptada boolean NOT NULL DEFAULT false, tramos jsonb NOT NULL);
    CREATE OR REPLACE FUNCTION disponibilidad_lab_aviso() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        PERFORM pg_notify('disponibilidad_lab_cambio','');
        RETURN NULL;
      END;
    $$;
    CREATE OR REPLACE TRIGGER disponibilidad_lab_cambio
      AFTER INSERT OR UPDATE OR DELETE ON disponibilidad_lab
      FOR EACH ROW EXECUTE FUNCTION disponibilidad_lab_aviso()`);
}

export async function servir(db,sesiones,puerto=0) {
  const panel=await readFile(new URL('./panel.html',import.meta.url),'utf8');
  const puente=await readFile(new URL('./transporte.js',import.meta.url),'utf8');
  const equipo=await readFile(new URL('./equipo.html',import.meta.url),'utf8');
  const clientes=new Set();
  // LISTEN necesita una conexión dedicada. Cada aviso obliga a releer el permiso.
  const escucha=await db.connect();
  let disponible=true;
  function desconectar() {
    disponible=false;
    for(const cliente of clientes) cliente.end();
  }
  escucha.on('error',desconectar);
  escucha.on('end',desconectar);
  escucha.on('notification',()=>{
    for(const cliente of clientes) cliente.write('data: actualizar\n\n');
  });
  try {await escucha.query('LISTEN disponibilidad_lab_cambio');}
  catch(error) {escucha.release(true); throw error;}
  let origen;
  const servidor=http.createServer(async(req,res)=>{
    const responder=(codigo,dato)=>{
      res.writeHead(codigo,{'Content-Type':'application/json'});
      res.end(JSON.stringify(dato));
    };
    res.setHeader('Cache-Control','no-store');
    if(req.headers.host!==new URL(origen).host) return responder(403,null);
    const actor=sesiones.get(req.headers.cookie?.match(/(?:^|; )sesion=([a-f0-9]+)(?:;|$)/)?.[1]);
    const rutaGrupo=req.url==='/grupo' || req.url.startsWith('/grupo/');
    const permitidos=rutaGrupo?['Ana','Bruno','Carla']:['Ana','Bruno'];
    if(!permitidos.includes(actor)) return responder(403,null);
    if(!disponible) return responder(503,null);
    try {
      if(rutaGrupo) {
        if(req.method==='GET' && req.url==='/grupo') {
          res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
          return res.end(equipo.replace('<script>','<script src="/grupo/transporte.js"></script><script>'));
        }
        if(req.method==='GET' && req.url==='/grupo/transporte.js') {
          res.writeHead(200,{'Content-Type':'text/javascript'});
          return res.end(`window.consultar=async()=>{
            const r=await fetch('/grupo/vista'); if(!r.ok) throw Error(); return r.json();
          };
          window.operar=async(a,v)=>{
            const r=await fetch('/grupo/'+encodeURIComponent(a)+(v===undefined?'':'/'+encodeURIComponent(v)),{method:'POST'});
            if(!r.ok) throw Error('Operación no disponible');
          };`);
        }
        if(req.method==='GET' && req.url==='/grupo/vista') return responder(200,await vistaEquipo(db,actor));
        if(req.method!=='POST' || req.headers.origin!==origen) return responder(403,null);
        if(req.url==='/grupo/proponer') return responder(await votarReunion(db,actor,'proponer'),null);
        const voto=/^\/grupo\/confirmar\/([0-9a-f-]{36})$/.exec(req.url);
        if(voto) return responder(await votarReunion(db,actor,'confirmar',voto[1]),null);
        const ruta=/^\/grupo\/(invitar|revocar|unirse)\/([a-zA-Z0-9-]{1,64})$/.exec(req.url);
        return responder(ruta?await cambiarGrupo(db,actor,ruta[1],ruta[2]):404,null);
      }
      if(req.method==='GET' && req.url==='/') {
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
        return res.end(panel.replace('<script>','<script src="/transporte.js"></script><script>'));
      }
      if(req.method==='GET' && req.url==='/transporte.js') {
        res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});
        return res.end(puente);
      }
      if(req.method==='GET' && req.url==='/avisos') {
        res.writeHead(200,{'Content-Type':'text/event-stream'});
        res.write('data: actualizar\n\n');
        clientes.add(res);
        res.on('close',()=>clientes.delete(res));
        return;
      }
      if(req.method==='GET' && req.url==='/vista') {
        if(actor==='Ana') {
          const {rows}=await db.query('SELECT aceptada FROM disponibilidad_lab WHERE titular=$1',[actor]);
          return responder(200,{titular:true,ventana,estado:rows.length?(rows[0].aceptada?'aceptado':'invitado'):'cerrado'});
        }
        const {rows}=await db.query(`SELECT aceptada,
          CASE WHEN aceptada THEN tramos END AS intervalos,
          CASE WHEN NOT aceptada THEN invitacion END AS invitacion
          FROM disponibilidad_lab WHERE titular='Ana' AND destinatario=$1`,[actor]);
        const fila=rows[0];
        if(!fila) return responder(200,{estado:'cerrado'});
        return responder(200,fila.aceptada?{estado:'aceptado',ventana,intervalos:fila.intervalos}:
          {estado:'invitado',ventana,invitacion:fila.invitacion});
      }
      if(req.method!=='POST' || req.headers.origin!==origen) return responder(403,null);
      let resultado;
      if(actor==='Ana' && req.url==='/invitar/Bruno')
        resultado=await db.query(`INSERT INTO disponibilidad_lab(titular,destinatario,invitacion,tramos)
          VALUES ($1,'Bruno',$2,$3) ON CONFLICT DO NOTHING`,[actor,randomUUID(),JSON.stringify(intervalos())]);
      else if(actor==='Ana' && req.url==='/revocar')
        resultado=await db.query('DELETE FROM disponibilidad_lab WHERE titular=$1',[actor]);
      else if(actor==='Bruno' && /^\/aceptar\/[0-9a-f-]{36}$/.test(req.url))
        resultado=await db.query(`UPDATE disponibilidad_lab SET aceptada=true
          WHERE titular='Ana' AND destinatario=$1 AND invitacion=$2 AND NOT aceptada`,[actor,req.url.slice(9)]);
      else return responder(403,null);
      if(!resultado.rowCount) return responder(409,null);
      responder(200,null);
    } catch {responder(503,null);}
  });
  try {await new Promise((ok,no)=>servidor.once('error',no).listen(puerto,'127.0.0.1',ok));}
  catch(error) {escucha.release(true); throw error;}
  origen='http://127.0.0.1:'+servidor.address().port;
  return {origen,puerto:servidor.address().port,cerrar:async()=>{
    for(const c of clientes) c.end();
    const cerrado=new Promise(ok=>servidor.close(ok));
    servidor.closeAllConnections();
    await cerrado;
    escucha.release(true);
  }};
}
