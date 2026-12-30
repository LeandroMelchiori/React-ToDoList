import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createServer} from 'node:https';
import {readFile} from 'node:fs/promises';
import {generateKeyPairSync,randomBytes,X509Certificate,createHash} from 'node:crypto';
import {chromium,expect} from '@playwright/test';
import Provider from 'oidc-provider';
import {authentication,configuration} from './oidc.mjs';
import {start} from './server.mjs';

if(process.env.NODE_ENV!=='test') throw Error('Solo para pruebas locales');
const issuer='https://127.0.0.1:4291', origin='https://localhost:4290';
const env={...process.env,OIDC_ISSUER:issuer,OIDC_CLIENT_ID:'taskflow-local',APP_PORT:'4290',
  OIDC_OWNER_SUB:'titular-ficticio',APP_ORIGIN:origin};
const incomplete=spawnSync(process.execPath,['server.mjs'],{env:{...env,OIDC_OWNER_SUB:''},encoding:'utf8',timeout:5000});
assert.equal(incomplete.status,1);
assert.match(incomplete.stderr,/Falta OIDC_OWNER_SUB/);
await assert.rejects(configuration({...env,OIDC_OWNER_SUB:''}),/Falta OIDC_OWNER_SUB/);
const tls={cert:await readFile(env.TLS_CERT_FILE),key:await readFile(env.TLS_KEY_FILE)};
const spki=new X509Certificate(tls.cert).publicKey.export({type:'spki',format:'der'});
const provider=new Provider(issuer,{
  clients:[{client_id:env.OIDC_CLIENT_ID,redirect_uris:[origin+'/auth/callback'],
    token_endpoint_auth_method:'none',response_types:['code'],grant_types:['authorization_code']}],
  cookies:{keys:[randomBytes(32).toString('hex')]},
  jwks:{keys:[generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({format:'jwk'})]},
  findAccount:async(_,sub)=>({accountId:sub,claims:async()=>({sub})})
});
const idp=createServer(tls,provider.callback());
await new Promise((ok,no)=>idp.once('error',no).listen(4291,'127.0.0.1',ok));
let stop,browser;
try {
  async function boot() {
    const options=await configuration(env);
    const auth=authentication(options);
    return start({...options,auth,verifySession:auth.verifySession});
  }
  stop=await boot();
  browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined,
    args:['--ignore-certificate-errors-spki-list='+createHash('sha256').update(spki).digest('base64')]});
  async function signIn(subject) {
    const context=await browser.newContext();
    context.setDefaultTimeout(10000);
    await context.route('**/*',r=>[origin,issuer].includes(new URL(r.request().url()).origin)?r.continue():r.abort());
    const page=await context.newPage();
    await page.goto(origin);
    await page.getByRole('link',{name:'Iniciar sesión'}).click();
    await page.locator('[name=login]').fill(subject);
    await page.locator('[name=password]').fill(randomBytes(16).toString('hex'));
    await page.getByRole('button',{name:'Sign-in'}).click();
    await page.getByRole('button',{name:'Continue'}).click();
    return page;
  }
  const status=page=>page.evaluate(async()=>(await fetch('/api/read')).status);
  const anon=await browser.newPage();
  await anon.goto(origin);
  assert.equal(await status(anon),403);
  const other=await signIn('otra-persona');
  await expect(other.getByText('Acceso restringido')).toBeVisible();
  assert.equal(await status(other),403);
  const owner=await signIn(env.OIDC_OWNER_SUB);
  await expect(owner.getByRole('heading',{name:'Hoy'})).toBeVisible();
  assert.equal(await status(owner),200);
  const name='Agenda OIDC '+randomBytes(4).toString('hex');
  await owner.getByRole('button',{name:/Crear/}).click();
  await owner.getByLabel('Nombre').fill(name);
  await owner.getByLabel('Nombre').press('Enter');
  await expect(owner.locator('#tasks').getByText(name,{exact:true})).toBeVisible();
  const second=await signIn(env.OIDC_OWNER_SUB);
  await expect(second.locator('#tasks').getByText(name,{exact:true})).toBeVisible();
  const readScope=async page=>(await (await page.request.get(origin+'/api/read')).json()).recoveryScope;
  assert.notEqual(await readScope(owner),await readScope(second));
  await owner.route('**/api/create',route=>route.abort('connectionreset'),{times:1});
  await owner.locator('#create').click();
  await owner.getByLabel('Nombre').fill('Intento sin datos persistidos');
  await owner.locator('#submit').click();
  await expect(owner.getByRole('alert')).toBeVisible();
  await owner.locator('#cancel').click();
  assert.equal(await owner.evaluate(()=>sessionStorage.length),1);
  await owner.getByRole('button',{name:'Cerrar sesión'}).click();
  await owner.waitForURL(origin+'/');
  await expect(owner.getByRole('link',{name:'Iniciar sesión'})).toBeVisible();
  assert.equal(await owner.evaluate(()=>sessionStorage.length),0);
  assert.equal(await status(owner),403);
  assert.equal(await status(second),200);
  console.log('PASS sesión ausente, segunda identidad, titular y cierre de sesión');
  await stop(); stop=undefined;
  stop=await boot();
  assert.equal(await status(second),403);
  const again=await signIn(env.OIDC_OWNER_SUB);
  await expect(again.locator('#tasks').getByText(name,{exact:true})).toBeVisible();
  console.log('PASS configuración, anónimo, otra identidad, dos sesiones, escritura, logout, reinicio y reingreso');
} finally {
  await browser?.close(); await stop?.(); await new Promise(ok=>idp.close(ok));
}
