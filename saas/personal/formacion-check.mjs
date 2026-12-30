import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {start} from './server.mjs';

if(process.env.NODE_ENV!=='development' || process.env.PGHOST!=='127.0.0.1') throw Error('Solo ensayo local');
const allowed={issuer:'fixture.local',subject:randomUUID()};
const sesiones=new Map();
const opciones={allowed,verifySession:req=>sesiones.get(req.headers.cookie)};
let cerrar=await start(opciones),browser;
const origen='http://127.0.0.1:4190';
try {
  browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  async function perfil(width,identidad) {
    const contexto=await browser.newContext({viewport:{width,height:844}});
    const token=randomUUID();
    sesiones.set('fixture='+token,identidad);
    await contexto.addCookies([{name:'fixture',value:token,url:origen,httpOnly:true}]);
    const p=await contexto.newPage();await p.goto(origen);return p;
  }
  const movil=await perfil(390,allowed),pc=await perfil(1280,allowed);
  const otra=await perfil(390,{...allowed,subject:'otra'});
  const consultar=(page,datos)=>page.request.post(origen+'/api/formacion',{headers:{Origin:origen},data:datos});
  assert.equal((await consultar(otra,['leer'])).status(),403);
  assert.equal((await consultar(otra,['activar',0])).status(),403);
  const click=(p,n)=>p.getByRole('button',{name:n,exact:true}).click();
  await movil.locator('#training summary').focus();
  await movil.keyboard.press('Enter');
  await click(movil,'Activar Formación');await click(movil,'Nueva ficha');
  await movil.getByLabel('Tema',{exact:true}).fill('Cerámica de muestra');
  await movil.getByLabel('Área',{exact:true}).fill('Oficio');
  await movil.getByLabel('Próximo paso de práctica').fill('Modelar una pieza');
  await movil.getByLabel('Enlace al material').fill('https://example.org/material.pdf');
  await movil.getByLabel(/Notas Markdown/).fill('# Preguntas\n- ¿Qué cambió?\n<b>Texto literal</b>');
  await click(movil,'Guardar ficha');
  await expect(movil.getByRole('heading',{name:'Preguntas'})).toBeVisible();
  await expect(movil.getByText('<b>Texto literal</b>',{exact:true})).toBeVisible();
  await expect(movil.getByText('Prácticas realizadas: 0')).toBeVisible();
  const ficha=(await (await consultar(movil,['leer'])).json()).fichas[0];
  assert.equal((await consultar(movil,['editar',2,ficha.id,{...ficha,material:'file:///ejemplo'}])).status(),400);
  const abrir=(p,nombre)=>p.locator('article summary').filter({hasText:nombre}).click();
  for(const nombre of ['Guía de modelado','Video de práctica']) {
    await abrir(movil,'Biblioteca');
    await movil.getByLabel('Nombre del material').fill(nombre);
    await movil.getByLabel('URL del material').fill('https://example.org/guia');
    await movil.getByLabel('Nota del material').fill('Probar con arcilla de muestra');
    await click(movil,'Añadir material');
    await expect(movil.getByLabel('Nombre del material')).toBeHidden();
  }
  for(const nombre of ['Preparar arcilla','Modelar un asa']) {
    await abrir(movil,'Plan de estudio');
    await movil.getByLabel('Paso o ejercicio').fill(nombre);
    await click(movil,'Añadir paso');
    await expect(movil.getByLabel('Paso o ejercicio')).toBeHidden();
  }
  await abrir(movil,'Plan de estudio');
  await movil.getByRole('button',{name:'Marcar hecho'}).first().click();
  await abrir(movil,'Plan de estudio');
  await movil.getByRole('button',{name:'Preparar tarea del paso'}).last().click();
  await expect(movil.getByLabel('Nombre',{exact:true})).toHaveValue('Modelar un asa');
  await click(movil,'Cancelar');
  await abrir(movil,'Prácticas e historial');
  await movil.getByLabel('Fecha de práctica').fill('2026-07-02');
  await movil.getByLabel('Resultado',{exact:true}).fill('Asa estable');
  await movil.getByLabel('Dificultades').fill('Regular presión');
  await movil.getByLabel('Conocimiento adquirido').fill('Ajustar la humedad');
  await click(movil,'Registrar práctica');
  await abrir(movil,'Dominio');
  await movil.getByLabel('Nivel de dominio').selectOption('Aplicar');
  await click(movil,'Guardar dominio');
  await expect(movil.getByText('Dominio · Aplicar',{exact:true})).toBeVisible();
  const desfasado=await consultar(movil,['dominio',2,ficha.id,{nivel:'Conocer'}]);
  assert.equal(desfasado.status(),409);
  await click(movil,'Editar ficha');
  await movil.locator('#training').getByLabel('Prioridad').selectOption('Alta');await click(movil,'Guardar ficha');
  await pc.locator('#training summary').click();
  await expect(pc.getByText('Prácticas realizadas: 1')).toBeVisible();
  assert.equal(await movil.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await click(movil,'Preparar tarea');await click(movil,'Cancelar');
  await expect(pc.locator('#tasks li')).toHaveCount(0);
  await click(movil,'Preparar tarea');await click(movil,'Crear tarea');
  await expect(pc.locator('#tasks li')).toHaveCount(1);
  await expect(pc.locator('#tasks')).toContainText('Pendiente');
  await expect(pc.locator('#tasks')).not.toContainText('Reservado');
  await expect(pc.getByRole('button',{name:'Encontrar tiempo'})).toBeVisible();
  const descarga=pc.waitForEvent('download');await click(pc,'Exportar JSON');
  const copia=JSON.parse(await readFile(await (await descarga).path(),'utf8'));
  assert.equal(copia.fichas[0].practicas,1);assert.equal(copia.fichas[0].prioridad,'Alta');
  assert.equal(copia.version,2);
  const exportada=copia.fichas[0];
  assert.equal(exportada.material,ficha.material);
  assert.equal(exportada.materiales.length,2);
  assert.deepEqual(exportada.pasos.map(p=>p.hecho),[true,false]);
  assert.equal(exportada.historial[0].fecha,'2026-07-02');
  assert.equal(exportada.historial[0].aprendido,'Ajustar la humedad');
  assert.equal(exportada.dominio,'Aplicar');
  await abrir(pc,'Repasos espaciados');
  await pc.getByLabel('Próxima fecha sugerida').fill('2027-05-03');
  await pc.getByLabel('Intervalo',{exact:true}).selectOption('14');
  await click(pc,'Guardar sugerencia');
  await expect(pc.getByText('Repaso sugerido · 2027-05-03')).toBeVisible();
  await abrir(pc,'Repaso sugerido');
  await click(pc,'Sugerir próximo intervalo');
  const fechaBase=new Date();
  const hoy=new Date(fechaBase.getTime()-fechaBase.getTimezoneOffset()*60000).toISOString().slice(0,10);
  const avance=new Date(hoy>'2027-05-03'?hoy:'2027-05-03');
  avance.setUTCDate(avance.getUTCDate()+14);
  const siguiente=avance.toISOString().slice(0,10);
  await expect(pc.getByText('Repaso sugerido · '+siguiente)).toBeVisible();
  const nueva={...exportada,id:randomUUID(),tema:'Técnica de muestra'};
  const respaldo={version:2,fichas:[{...exportada,repaso:{dias:14,fecha:siguiente}},nueva]};
  async function seleccionar(p,datos) {
    await p.getByLabel(/Respaldo JSON de Formación/).setInputFiles({
      name:'muestra.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(datos))});
  }
  for(const ancho of [320,390,1280]) {
    await pc.setViewportSize({width:ancho,height:844});
    await pc.getByRole('button',{name:'Importar JSON'}).focus();
    await pc.keyboard.press('Enter');
    await expect(pc.getByLabel(/Respaldo JSON de Formación/)).toBeFocused();
    await seleccionar(pc,respaldo);
    await expect(pc.getByText('1 nuevas · 1 duplicadas · 0 en conflicto.')).toBeVisible();
    assert.equal(await pc.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await pc.keyboard.press('Escape');
    await expect(pc.getByRole('button',{name:'Importar JSON'})).toBeFocused();
  }
  await click(pc,'Importar JSON');
  // La reapertura puede preceder al evento nativo close del diálogo anterior.
  const cantidad=await pc.evaluate(()=>{
    const abrir=[...document.querySelectorAll('#training button')].find(b=>b.textContent==='Importar JSON');
    document.querySelector('#formacion-importacion footer button').click();
    abrir.click();
    return document.querySelectorAll('#formacion-importacion').length;
  });
  assert.equal(cantidad,1);
  await expect(pc.getByLabel(/Respaldo JSON de Formación/)).toBeFocused();
  await seleccionar(pc,respaldo);
  await expect(pc.getByRole('button',{name:'Confirmar fichas nuevas'})).toBeEnabled();
  const ahora=await (await consultar(movil,['leer'])).json();
  assert.equal((await consultar(movil,['configurarRepaso',ahora.revision,ficha.id,null])).status(),200);
  await click(pc,'Confirmar fichas nuevas');
  await expect(pc.getByText(/No se pudo confirmar/)).toBeVisible();
  await seleccionar(pc,respaldo);await expect(pc.getByText('1 nuevas · 0 duplicadas · 1 en conflicto.')).toBeVisible();
  await click(pc,'Confirmar fichas nuevas');await expect(pc.getByRole('dialog')).toHaveCount(0);
  const restaurada=(await (await consultar(pc,['leer'])).json()).fichas;
  assert.deepEqual(restaurada,[exportada,nueva]);
  assert.equal((await consultar(otra,['importar',0,null,respaldo])).status(),403);
  await expect(pc.locator('#tasks li')).toHaveCount(1);
  await expect(movil.getByText('Técnica de muestra',{exact:true})).toBeVisible();
  await click(movil,'Desactivar Formación');
  await expect(pc.getByRole('button',{name:'Activar Formación'})).toBeVisible();
  assert.equal((await (await consultar(pc,['leer'])).json()).fichas,undefined);
  await cerrar();cerrar=await start(opciones);await pc.reload();await pc.locator('#training summary').click();
  await click(pc,'Activar Formación');await expect(pc.getByText('Cerámica de muestra')).toBeVisible();
  assert.deepEqual((await (await consultar(pc,['leer'])).json()).fichas[0],exportada);
  pc.once('dialog',d=>d.accept());await pc.getByRole('button',{name:'Eliminar ficha'}).first().click();
  await expect(pc.getByText('Cerámica de muestra')).toHaveCount(0);
  await expect(pc.locator('#tasks li')).toHaveCount(1);
  console.log('PASS Formación, CRUD, dos perfiles, identidad, reinicio, exportación, práctica y tarea pendiente sin reserva');
} finally {await browser?.close();await cerrar();}
