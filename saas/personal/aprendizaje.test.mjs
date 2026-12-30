import test from 'node:test';
import assert from 'node:assert/strict';
import {ampliarFicha,cambiarAprendizaje} from './aprendizaje-store.mjs';

test('la ficha anterior conserva el material y las prácticas sin inventar fechas',()=>{
  const anterior={material:'https://example.org/guia',practica:'Probar el torno',practicas:3,notas:'# Bitácora'};
  const actual=ampliarFicha(anterior);
  assert.deepEqual(actual,{...anterior,materiales:[],pasos:[],historial:[],dominio:'Sin evaluar'});
  cambiarAprendizaje(actual,'practicar',{fecha:'2026-07-02',resultado:'Completo',dificultades:'',aprendido:'Humedad'});
  assert.equal(actual.practicas,4);
  assert.equal(actual.historial.length,1);
  assert.deepEqual(ampliarFicha(actual),actual);
  assert.equal(anterior.practicas,3);
});
test('registrar lectura o dominio no suma prácticas y los datos inválidos se rechazan',()=>{
  const actual=ampliarFicha({practicas:0});
  for(const nivel of ['Conocer','Comprender','Aplicar']) cambiarAprendizaje(actual,'dominio',{nivel});
  assert.throws(()=>cambiarAprendizaje(actual,'material',{nombre:'Guía',url:'file:///guia',nota:''}));
  assert.throws(()=>cambiarAprendizaje(actual,'practicar',{fecha:'2026-02-30',resultado:'Hecho',dificultades:'',aprendido:''}));
  assert.equal(actual.practicas,0);
  assert.equal(actual.historial.length,0);
});
