import { createRequire } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
import { readTodoWorkspaceBackup } from '../../src/shared/calendar/todoWorkspaceBackup.ts';
import api from '../../docs/backend/openapi.json';

const require = createRequire(import.meta.url);
const formats = require('ajv-formats');
const Ajv = createRequire(require.resolve('ajv-formats'))('ajv/dist/2020');
const validator = new Ajv({ allErrors: true });
formats(validator);
const schemas = api.components.schemas;
export const validateWrite = validator.compile({
  ...schemas.ItemWrite, properties: { ...schemas.ItemWrite.properties, todo: schemas.Todo }
});

export function preview(raw, zones) {
  if (![1, 2].includes(raw?.version)) throw new Error('Versión no admitida');
  const parsed = readTodoWorkspaceBackup(raw);
  if (!parsed.ok) throw new Error(parsed.error);
  // Este corte acepta tableros explícitos. Detectar pérdidas del lector tolerante.
  if (!Array.isArray(raw.boards) || raw.boards.length !== parsed.backup.boards.length)
    throw new Error('Revisar tableros de origen');
  const accepted = [], excluded = [];
  for (const [index, board] of parsed.backup.boards.entries()) {
    if (!Array.isArray(raw.boards[index].todos) || raw.boards[index].todos.length !== board.todos.length)
      throw new Error('Revisar filas omitidas por normalización');
    const timeZone = zones.get(board.id);
    if (!timeZone) throw new Error('Falta zona del tablero');
    new Intl.DateTimeFormat('es', { timeZone });
    const ids = new Set();
    for (const todo of board.todos) {
      if (ids.has(todo.id)) throw new Error('ID repetido dentro del tablero');
      ids.add(todo.id);
      const value = { clientId: todo.id, timeZone, todo };
      if (validateWrite(value)) accepted.push({ board: board.id, value });
      else excluded.push({ board: board.id, id: todo.id, reasons: structuredClone(validateWrite.errors) });
    }
  }
  return { accepted, excluded, ordersExcluded: parsed.backup.orders?.length ?? 0,
    viewsExcluded: parsed.backup.savedViews.length };
}

// Una instancia por ensayo. El actor representa una sesión ficticia ya resuelta.
export class Agenda {
  #accounts = new Map();
  #cursors = new Map();
  #sequence = 0;
  #account(actor) {
    if (!this.#accounts.has(actor)) this.#accounts.set(actor, { items: new Map(), feed: [] });
    return this.#accounts.get(actor);
  }
  import(actor, rows) {
    const state = this.#account(actor);
    const additions = new Map();
    for (const { board, value } of rows) {
      const key = JSON.stringify([board, value.clientId]);
      const prior = additions.get(key) ?? state.items.get(key);
      if (prior && !isDeepStrictEqual(prior, value)) throw new Error('Conflicto de origen');
      if (!prior) additions.set(key, structuredClone(value));
    }
    for (const [key, value] of additions) {
      state.items.set(key, value);
      state.feed.push({ key, value });
    }
    return additions.size;
  }
  page(actor, cursor, limit) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error('Límite inválido');
    const { feed } = this.#account(actor);
    const from = cursor === null ? { actor, offset: 0 } : this.#cursors.get(cursor);
    if (!from || from.actor !== actor) throw new Error('Cursor inválido');
    const changes = structuredClone(feed.slice(from.offset, from.offset + limit));
    const offset = from.offset + changes.length;
    const next = 'p-' + ++this.#sequence;
    this.#cursors.set(next, { actor, offset });
    return { cursor: next, hasMore: offset < feed.length, changes };
  }
}
