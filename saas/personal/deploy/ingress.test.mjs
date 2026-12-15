import test from 'node:test';
import assert from 'node:assert/strict';
import {proxyAddress,trustedIngress,probe} from '../ingress.mjs';

const proxy='192.0.2.9';
test('el despliegue requiere una IP exacta y el proxy HTTPS esperado',()=>{
  assert.equal(proxyAddress({}),undefined);
  assert.throws(()=>proxyAddress({NODE_ENV:'development',TASKFLOW_PROXY_IP:proxy}));
  assert.throws(()=>proxyAddress({NODE_ENV:'production',TASKFLOW_PROXY_IP:'192.0.2.0/24'}));
  assert.equal(proxyAddress({NODE_ENV:'production',TASKFLOW_PROXY_IP:proxy}),proxy);
  const request=(peer,proto)=>({socket:{remoteAddress:peer},headers:{'x-forwarded-proto':proto}});
  assert.equal(trustedIngress(request(proxy,'https'),proxy),true);
  assert.equal(trustedIngress(request(proxy,'http'),proxy),false);
  assert.equal(trustedIngress(request('192.0.2.8','https'),proxy),false);
});

test('sondas locales separan proceso vivo y tabla disponible',async()=>{
  async function status(path,peer,db){
    const req={url:path,method:'GET',socket:{remoteAddress:peer}};
    let status;
    const res={writeHead(code){status=code; return this;},end(){}};
    await probe(req,res,db);
    return status;
  }
  const ok={query:async sql=>assert.equal(sql,'SELECT owner FROM personal_agenda LIMIT 0')};
  const down={query:async()=>{throw Error('offline');}};
  assert.equal(await status('/healthz','127.0.0.1',down),204);
  assert.equal(await status('/readyz','127.0.0.1',ok),204);
  assert.equal(await status('/readyz','127.0.0.1',down),503);
  assert.equal(await status('/readyz',proxy,ok),404);
});
