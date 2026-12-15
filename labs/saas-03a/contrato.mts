import { isDeepStrictEqual } from 'node:util';

export type Actor = 'Ana' | 'Bruno';
export type Task = { title: string; completed: boolean; block: [number, number] | null };
export type Command = { key: string; id: string; expected: number; value: Task | null };
type Change = { id: string; revision: number; value: Task | null };
type Receipt = { command: Command; change: Change };
type Account = { feed: Change[]; latest: Map<string, Change>; receipts: Map<string, Receipt> };

function account(): Account {
  return { feed: [], latest: new Map(), receipts: new Map() };
}

export class Conflict extends Error {}
export class MemoryContract {
  #accounts: Record<Actor, Account> = { Ana: account(), Bruno: account() };
  #sessions = new Map<symbol, Actor>();

  open(actor: Actor) {
    const token = Symbol();
    this.#sessions.set(token, actor);
    return token;
  }

  close(token: symbol) { this.#sessions.delete(token); }

  #account(token: symbol) {
    const actor = this.#sessions.get(token);
    if (!actor) throw new Error('Sesión cerrada');
    return this.#accounts[actor];
  }

  write(token: symbol, command: Command): Change {
    const state = this.#account(token);
    const prior = state.receipts.get(command.key);
    if (prior) {
      if (!isDeepStrictEqual(prior.command, command)) throw new Conflict('Clave reutilizada');
      return structuredClone(prior.change);
    }
    const existing = state.latest.get(command.id);
    const revision = existing?.revision ?? 0;
    if (command.expected !== revision || existing?.value === null || (!existing && command.value === null)) {
      throw new Conflict('Revisión incompatible');
    }
    const change = { id: command.id, revision: revision + 1, value: structuredClone(command.value) };
    state.latest.set(command.id, change);
    state.feed.push(change);
    state.receipts.set(command.key, { command: structuredClone(command), change });
    return structuredClone(change);
  }

  changes(token: symbol, offset: number) {
    return structuredClone(this.#account(token).feed.slice(offset));
  }
}

export class Client {
  readonly server: MemoryContract;
  #session: symbol;
  #queue: Command[] = [];
  #view = new Map<string, Task>();
  #offset = 0;

  constructor(server: MemoryContract, actor: Actor) {
    this.server = server;
    this.#session = server.open(actor);
  }

  switchDiscardingPending(actor: Actor) {
    this.server.close(this.#session);
    this.#session = this.server.open(actor);
    this.#queue = [];
    this.#view.clear();
    this.#offset = 0;
  }

  get pending() { return structuredClone(this.#queue); }
  get visible() { return structuredClone(this.#view); }
  enqueue(command: Command) { this.#queue.push(structuredClone(command)); }

  flush(loseFirstAck = false) {
    while (this.#queue.length) {
      this.server.write(this.#session, this.#queue[0]);
      if (loseFirstAck) throw new Error('Acuse perdido');
      this.#queue.shift();
    }
  }

  async pull(delay: Promise<void> = Promise.resolve()) {
    const session = this.#session;
    const offset = this.#offset;
    const changes = this.server.changes(session, offset);
    await delay;
    if (session !== this.#session || offset !== this.#offset) return;
    for (const change of changes) {
      if (change.value === null) this.#view.delete(change.id);
      else this.#view.set(change.id, change.value);
    }
    this.#offset += changes.length;
  }
}

// Cada fila completa es una operación reintentable de un único tablero ficticio.
export function restore(client: Client, fileId: string, rows: ReadonlyArray<{ id: string; task: Task }>) {
  for (const row of rows) {
    client.enqueue({ key: JSON.stringify(['import', fileId, row.id]), id: row.id, value: row.task, expected: 0 });
  }
  client.flush();
}
