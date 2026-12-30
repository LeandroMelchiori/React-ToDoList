import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {planImportacion} from './respaldo-formacion.mjs';

const ficha={id:randomUUID(),tema:'Arcilla',area:'Arte',objetivo:'',practica:'Modelar',notas:'',
  material:'https://example.org/',prioridad:'Media',estado:'Por empezar',practicas:2};
test('v1 conserva el contador y reconoce una reimportación v2',()=>{
  const p=planImportacion({version:1,fichas:[ficha]},[]);
  assert.equal(p.nuevas[0].practicas,2);
  assert.deepEqual(p.nuevas[0].historial,[]);
  assert.deepEqual(planImportacion({version:2,fichas:p.nuevas},[ficha]).duplicadas,['Arcilla']);
});
test('rechaza campos desconocidos, identidades, IDs repetidos y enlaces no admitidos',()=>{
  for(const v of [{...ficha,titular:'otra'},{...ficha,material:'file:///muestra'},{...ficha,practicas:-1}])
    assert.throws(()=>planImportacion({version:1,fichas:[v]},[]));
  assert.throws(()=>planImportacion({version:1,fichas:[ficha,ficha]},[]));
});
