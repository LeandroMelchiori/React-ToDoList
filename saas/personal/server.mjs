import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,extname,sep} from 'node:path';
import {ownerFor} from './identity.mjs';
import {openPool,init,operate} from './store.mjs';

export async function start({verifySession,allowed,port=4190}={}) {
  const origin='http://127.0.0.1:'+port;
  const root=fileURLToPath(new URL('./dist/',import.meta.url));
  const pool=openPool();
  await init(pool);
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    const fail=code=>{res.writeHead(code);res.end();};
    try {
      if(req.headers.host!==new URL(origin).host) return fail(400);
      if(req.url.startsWith('/api/')) {
        const owner=await ownerFor(req,verifySession,allowed);
        if(!owner) return fail(403);
        const method=req.url.slice(5);
        if(!['read','create','suggest','reserve'].includes(method)) return fail(404);
        if(req.method!==(method==='read'?'GET':'POST')) return fail(405);
        let args=[];
        if(req.method==='POST'){
          if(req.headers.origin!==origin || req.headers['content-type']!=='application/json') return fail(403);
          let body='';
          for await(const chunk of req){body+=chunk;if(body.length>4096) return fail(413);}
          try {args=JSON.parse(body);} catch {return fail(400);}
          if(!Array.isArray(args)) return fail(400);
        }
        const result=await operate(pool,owner,method,args);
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
      res.end(content);
    } catch {fail(400);}
  });
  await new Promise((ok,no)=>server.once('error',no).listen(port,'127.0.0.1',ok));
  return async()=>{await new Promise(ok=>server.close(ok));await pool.end();};
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) await start();
