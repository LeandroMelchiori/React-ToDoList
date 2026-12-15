import * as oidc from 'openid-client';
import {randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';

import {proxyAddress} from './ingress.mjs';

const flowCookie='__Host-taskflow-flow';
const sessionCookie='__Host-taskflow-session';
const cookie=(name,value,seconds)=>name+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+seconds;
const token=()=>randomBytes(32).toString('hex');
function getCookie(req,name) {
  return (req.headers.cookie || '').split('; ').find(part=>part.startsWith(name+'='))?.slice(name.length+1);
}
function redirect(res,location,cookies) {
  res.writeHead(303,{Location:location,'Set-Cookie':cookies});
  res.end();
}
function httpsURL(value) {
  const url=new URL(value);
  if(url.protocol!=='https:' || url.username || url.password || url.search || url.hash)
    throw Error('Se requiere una URL HTTPS canónica');
  return url;
}
export async function configuration(env) {
  const proxy=proxyAddress(env);
  const required=['APP_ORIGIN','OIDC_ISSUER','OIDC_CLIENT_ID','OIDC_OWNER_SUB'];
  if(!proxy) required.push('TLS_CERT_FILE','TLS_KEY_FILE');
  for(const key of required)
    if(!env[key]?.trim()) throw Error('Falta '+key);
  const origin=httpsURL(env.APP_ORIGIN).origin;
  if(env.APP_ORIGIN!==origin) throw Error('APP_ORIGIN debe ser un origen sin ruta');
  const issuer=httpsURL(env.OIDC_ISSUER);
  const port=Number(env.APP_PORT || 4190);
  if(!Number.isInteger(port) || port<1 || port>65535) throw Error('APP_PORT inválido');
  const tls=proxy ? undefined : {cert:await readFile(env.TLS_CERT_FILE),key:await readFile(env.TLS_KEY_FILE)};
  const config=await oidc.discovery(issuer,env.OIDC_CLIENT_ID,{token_endpoint_auth_method:'none'},oidc.None());
  if(config.serverMetadata().issuer!==env.OIDC_ISSUER || !config.serverMetadata().supportsPKCE())
    throw Error('El emisor debe coincidir y anunciar PKCE S256');
  oidc.enableNonRepudiationChecks(config);
  return {origin,port,tls,proxy,allowed:{issuer:env.OIDC_ISSUER,subject:env.OIDC_OWNER_SUB},config};
}

// Single process. Restart intentionally revokes outstanding sessions and login attempts.
export function authentication({origin,allowed,config}) {
  const flows=new Map(), sessions=new Map();
  const callback=origin+'/auth/callback';
  function current(map,key) {
    const record=map.get(key);
    if(record && record.until>Date.now()) return record;
    map.delete(key);
  }
  function collect(map) {
    for(const key of map.keys()) current(map,key);
    if(map.size>=256) throw Error('Capacidad temporal agotada');
  }
  const verifySession=req=>current(sessions,getCookie(req,sessionCookie))?.identity;
  async function handle(req,res,url) {
    const reject=code=>{res.writeHead(code);res.end('Acceso restringido');};
    if(url.pathname==='/auth/login' && req.method==='GET') {
      collect(flows);
      const key=token(), verifier=oidc.randomPKCECodeVerifier();
      const state=oidc.randomState(), nonce=oidc.randomNonce();
      const location=oidc.buildAuthorizationUrl(config,{
        response_type:'code',redirect_uri:callback,scope:'openid',state,nonce,
        code_challenge:await oidc.calculatePKCECodeChallenge(verifier),code_challenge_method:'S256'
      });
      flows.delete(getCookie(req,flowCookie));
      flows.set(key,{verifier,state,nonce,until:Date.now()+300_000});
      return redirect(res,location.href,[cookie(flowCookie,key,300)]);
    }
    if(url.pathname==='/auth/callback' && req.method==='GET') {
      const key=getCookie(req,flowCookie), flow=current(flows,key);
      flows.delete(key);
      res.setHeader('Set-Cookie',cookie(flowCookie,'',0));
      if(!flow) return reject(403);
      const tokens=await oidc.authorizationCodeGrant(config,url,{
        expectedState:flow.state,expectedNonce:flow.nonce,pkceCodeVerifier:flow.verifier,idTokenExpected:true
      });
      const claims=tokens.claims();
      if(claims?.iss!==allowed.issuer || claims.sub!==allowed.subject) return reject(403);
      collect(sessions);
      sessions.delete(getCookie(req,sessionCookie));
      const sid=token(), until=Math.min(claims.exp*1000,Date.now()+3_600_000);
      sessions.set(sid,{identity:{issuer:claims.iss,subject:claims.sub},until});
      return redirect(res,'/',[cookie(flowCookie,'',0),cookie(sessionCookie,sid,Math.max(0,Math.floor((until-Date.now())/1000)))]);
    }
    if(url.pathname==='/auth/logout' && req.method==='POST' && req.headers.origin===origin) {
      sessions.delete(getCookie(req,sessionCookie));
      flows.delete(getCookie(req,flowCookie));
      return redirect(res,'/',[cookie(sessionCookie,'',0),cookie(flowCookie,'',0)]);
    }
    reject(403);
  }
  return {verifySession,handle};
}
