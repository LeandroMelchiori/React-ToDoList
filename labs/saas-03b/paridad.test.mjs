import { expect, test } from 'vitest';
import { isTodoRecurringOnDate } from '../../src/shared/calendar/todoModel.ts';
import { preview, Agenda, validateWrite } from './laboratorio.mjs';
import { workspace } from './fixtures.mjs';

const zones = new Map([['personal','America/New_York'], ['taller','America/Argentina/Buenos_Aires']]);
test.each([1, 2])('v%i: previsualización, copia multitablero y reintento', version => {
  const raw = workspace(version), original = structuredClone(raw);
  const plan = preview(raw, zones);
  expect(plan.accepted.map(row => [row.board, row.value.clientId])).toEqual([['personal','local-1'],['taller','local-1']]);
  expect(plan.excluded).toHaveLength(1);
  expect(plan.excluded[0].reasons[0]).toMatchObject({ instancePath: '/todo/text', keyword: 'maxLength' });
  expect(plan.ordersExcluded).toBe(version === 2 ? 1 : 0);
  const db = new Agenda();
  expect(db.page('Ana', null, 1).changes).toEqual([]);
  expect(db.import('Ana', plan.accepted)).toBe(2);
  expect(db.import('Ana', preview(raw, zones).accepted)).toBe(0);
  expect(db.page('Ana', null, 10).changes.map(row => row.value)).toEqual(plan.accepted.map(row => row.value));
  expect(raw).toEqual(original);
});
test('fecha civil, excepción y bloque en una semana con cambio de huso', () => {
  const { value } = preview(workspace(2), zones).accepted[0];
  expect(value.timeZone).toBe('America/New_York');
  expect(isTodoRecurringOnDate(value.todo,'2026-03-08')).toBe(false);
  expect(isTodoRecurringOnDate(value.todo,'2026-03-09')).toBe(true);
  expect(isTodoRecurringOnDate(value.todo,'2026-03-11')).toBe(false);
  expect(value.todo.completedOccurrences).toEqual(['2026-03-07']);
  expect(value.todo.timeBlocks[0]).toMatchObject({date:'2026-03-09',startTime:'09:00'});
  expect(() => preview(workspace(2), new Map([['personal','Desconocida/X']]))).toThrow();
  expect(() => preview(workspace(2), new Map())).toThrow(/zona/);
  expect(validateWrite({ ...value, todo: { ...value.todo, dueDate: '2026-02-30' } })).toBe(false);
});
test('archivo inválido o ambiguo no genera un plan parcial', () => {
  const raw = workspace(2);
  expect(() => preview({...raw, orders:[{}]}, zones)).toThrow();
  expect(() => preview({...raw, version:3}, zones)).toThrow();
  raw.boards[0].todos.push({text:' '});
  expect(() => preview(raw,zones)).toThrow(/omitidas/);
});
test('páginas por actor, replay y escritura entre páginas', () => {
  const db = new Agenda();
  const rows = preview(workspace(1), zones).accepted;
  db.import('Ana', rows);
  const first = db.page('Ana', null, 1);
  expect(first.hasMore).toBe(true);
  db.import('Bruno', [rows[0]]);
  expect(() => db.page('Bruno',first.cursor,1)).toThrow(/Cursor/);
  db.import('Ana', [{ ...rows[0], board: 'estudio' }]);
  const next = db.page('Ana', first.cursor, 1);
  expect(db.page('Ana', first.cursor, 1).changes).toEqual(next.changes);
  const last = db.page('Ana', next.cursor, 1);
  expect(last.hasMore).toBe(false);
  expect([...first.changes,...next.changes,...last.changes].map(c=>JSON.parse(c.key)[0])).toEqual(['personal','taller','estudio']);
  expect(db.page('Ana',last.cursor,1).changes).toEqual([]);
  expect(db.page('Bruno',null,100).changes).toHaveLength(1);
  for (const n of [0,101,1.5]) expect(() => db.page('Ana',null,n)).toThrow(/Límite/);
});
test('una colisión al final del lote no confirma la primera fila', () => {
  const db = new Agenda();
  const [row] = preview(workspace(1),zones).accepted;
  db.import('Ana',[row]);
  const changed = structuredClone(row);
  changed.value.todo.text = 'Otra versión';
  expect(() => db.import('Ana',[{ ...row, board:'nuevo' }, changed])).toThrow(/Conflicto/);
  expect(db.page('Ana',null,10).changes).toHaveLength(1);
  expect(() => db.page('Ana','desconocido',1)).toThrow(/Cursor/);
});
