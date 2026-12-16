import {trustedIngress,probe} from './ingress.mjs';
import http from 'node:http';
import https from 'node:https';
import {configuration,authentication} from './oidc.mjs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,extname,sep} from 'node:path';
import {ownerFor} from './identity.mjs';
import {openPool,init,operate} from './store.mjs';

export async function start({verifySession,allowed,calendarOptions,port=4190,tls,auth,proxy,listenAddress=proxy ? '0.0.0.0' : '127.0.0.1',origin='http://127.0.0.1:'+port}={}) {
  if(proxy && (!auth || !verifySession || !origin.startsWith('https://'))) throw Error('Ingreso HTTPS autenticado obligatorio');
  if(!proxy && !tls && process.env.NODE_ENV!=='development') throw Error('TLS obligatorio');
  const root=fileURLToPath(new URL('./dist/',import.meta.url));
  const pool=openPool();
  await init(pool);
  const handler=async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    const fail=code=>{res.writeHead(code);res.end();};
    try {
      if(await probe(req,res,pool)) return;
      if(!trustedIngress(req,proxy)) return fail(403);
      if(req.headers.host!==new URL(origin).host) return fail(400);
      const url=new URL(req.url,origin);
      if(url.origin!==origin) return fail(400);
      res.setHeader('Referrer-Policy','strict-origin');
      if(auth && url.pathname.startsWith('/auth/')) return await auth.handle(req,res,url);
      if(auth && url.pathname==='/' && !verifySession(req)) {
        res.setHeader('Content-Type','text/html; charset=utf-8');
        return res.end('<html lang="es"><title>TaskFlow personal</title><main><h1>TaskFlow personal</h1><a href="/auth/login">Iniciar sesión</a></main></html>');
      }
      if(req.url.startsWith('/api/')) {
        const owner=await ownerFor(req,verifySession,allowed);
        if(!owner) return fail(403);
        const method=req.url.slice(5);
        if(!['read','create','suggest','reserve','previewLite','confirmLite','followUp','review'].includes(method)) return fail(404);
        if(req.method!==(method==='read'?'GET':'POST')) return fail(405);
        let args=[];
        if(req.method==='POST'){
          if(req.headers.origin!==origin || req.headers['content-type']!=='application/json') return fail(403);
          const limit=['previewLite','confirmLite'].includes(method) ? 1100000 : 4096;
          const chunks=[];
          let size=0;
          for await(const chunk of req){size+=chunk.length;if(size>limit) return fail(413);chunks.push(chunk);}
          try {args=JSON.parse(Buffer.concat(chunks).toString('utf8'));} catch {return fail(400);}
          if(!Array.isArray(args)) return fail(400);
        }
        const result=await operate(pool,owner,method,args,calendarOptions);
        res.setHeader('Content-Type','application/json');
        return res.end(JSON.stringify(result));
      }
      if(req.method!=='GET') return fail(405);
      const path=new URL(req.url,origin).pathname;
      if(path!=='/' && !/^\/assets\/[\w.-]+$/.test(path)) return fail(404);
      const file=resolve(root,path==='/'?'index.html':path.slice(1));
      if(!file.startsWith(resolve(root)+sep)) return fail(404);
      const content=await readFile(file);
      res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript'})[extname(file)] || 'application/octet-stream');
      if(auth && path==='/') {
        return res.end(content.toString().replace('</header>','<form action="/auth/logout" method="post"><button>Cerrar sesión</button></form></header>'));
      }
      res.end(content);
    } catch (error) {fail(['SLOT_UNAVAILABLE','IMPORT_CONFLICT'].includes(error.code) ? 409 : error.code==='INVALID_BACKUP' ? 422 : 400);}
  };
  const server=tls ? https.createServer(tls,handler) : http.createServer(handler);
  const sockets=new Set();
  server.on('connection',socket=>{sockets.add(socket);socket.once('close',()=>sockets.delete(socket));});
  await new Promise((ok,no)=>server.once('error',no).listen(port,listenAddress,ok));
  return async()=>{
    const closed=new Promise(ok=>server.close(ok));
    for(const socket of sockets) socket.destroy();
    await closed;
    await pool.end();
  };
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const options=await configuration(process.env);
  const auth=authentication(options);
  await start({...options,auth,verifySession:auth.verifySession});
}
