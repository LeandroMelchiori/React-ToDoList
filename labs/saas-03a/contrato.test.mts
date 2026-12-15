import test from 'node:test';
import assert from 'node:assert/strict';
import { Client, Conflict, MemoryContract, restore } from './contrato.mts';
import type { Task, Command } from './contrato.mts';

const task: Task = { title: 'Preparar muestra', completed: false, block: null };
const create: Command = { key: 'alta', id: 'local-1', expected: 0, value: task };
function fixture() {
  const server = new MemoryContract();
  return { server, phone: new Client(server, 'Ana'), desktop: new Client(server, 'Ana'), other: new Client(server, 'Bruno') };
}

test('dos clientes convergen después de perder el acuse y reservar', async () => {
  const { server, phone, desktop, other } = fixture();
  phone.enqueue(create);
  assert.throws(() => phone.flush(true), /Acuse perdido/);
  assert.deepEqual(phone.pending, [create]);
  phone.flush();
  await desktop.pull();
  assert.deepEqual(desktop.visible.get(create.id), task);
  const reserved: Task = { ...task, block: [600, 630] };
  desktop.enqueue({ ...create, key: 'reserva', expected: 1, value: reserved });
  desktop.flush();
  await Promise.all([phone.pull(), desktop.pull(), other.pull()]);
  assert.deepEqual(phone.visible, desktop.visible);
  assert.deepEqual(phone.visible.get(create.id), reserved);
  assert.equal(other.visible.size, 0);
  assert.deepEqual(server.changes(server.open('Ana'), 0).map(c => c.revision), [1, 2]);
});

test('cola, respuesta tardía y recibos quedan aislados al cambiar de cuenta', async () => {
  const { server, phone, other } = fixture();
  phone.enqueue(create);
  phone.flush();
  await phone.pull();
  assert.deepEqual(phone.visible.get(create.id), task);
  const update = { ...create, key: 'cambio', expected: 1, value: { ...task, title: 'Solo Ana' } };
  phone.enqueue(update);
  phone.flush();
  const gate = Promise.withResolvers<void>();
  const late = phone.pull(gate.promise);
  phone.enqueue({ ...create, id: 'otro', key: 'solo-ana' });
  phone.switchDiscardingPending('Bruno');
  assert.equal(phone.visible.size, 0);
  assert.equal(phone.pending.length, 0);
  phone.flush();
  gate.resolve();
  await late;
  assert.equal(phone.visible.size, 0);
  const own = { ...task, title: 'Solo Bruno' };
  other.enqueue({ ...create, value: own });
  other.flush();
  await phone.pull();
  assert.deepEqual([...phone.visible.values()], [own]);
  const expired = server.open('Ana');
  server.close(expired);
  assert.throws(() => server.write(expired, create), /Sesión cerrada/);
});

test('conserva borrador en conflicto y un tombstone impide resurrección', async () => {
  const { phone, desktop, server } = fixture();
  phone.enqueue(create);
  phone.flush();
  await desktop.pull();
  const draft = { ...create, key: 'edicion', expected: 1, value: { ...task, title: 'Borrador offline' } };
  desktop.enqueue(draft);
  phone.enqueue({ ...create, key: 'borrar', expected: 1, value: null });
  phone.flush();
  assert.throws(() => desktop.flush(), Conflict);
  assert.deepEqual(desktop.pending, [draft]);
  await desktop.pull();
  assert.equal(desktop.visible.size, 0);
  const token = server.open('Ana');
  for (const expected of [0, 2]) assert.throws(() => server.write(token, { ...draft, expected }), Conflict);
  assert.deepEqual(server.write(token, create).revision, 1);
  assert.equal(server.changes(token, 0).at(-1)?.value, null);
});

test('restauración repetida desde dos dispositivos conserva origen y edición posterior', async () => {
  const { phone, desktop, server } = fixture();
  const rows = [{ id: 'antigua', task: structuredClone(task) }];
  const original = structuredClone(rows);
  restore(phone, 'archivo-ficticio', rows);
  desktop.enqueue({ ...create, id: 'antigua', key: 'editar', expected: 1, value: { ...task, completed: true } });
  desktop.flush();
  restore(desktop, 'archivo-ficticio', rows);
  await phone.pull();
  assert.deepEqual(rows, original);
  assert.equal(phone.visible.size, 1);
  assert.equal(phone.visible.get('antigua')?.completed, true);
  assert.throws(() => restore(phone, 'archivo-ficticio', [{ id: 'antigua', task: { ...task, title: 'Distinta' } }]), Conflict);
  assert.equal(server.changes(server.open('Ana'), 0).length, 2);
});
