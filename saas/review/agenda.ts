import { createTodo, normalizeTimeBlocks } from '../../src/shared/calendar/todoModel';
import type { Todo, TodoTimeBlock } from '../../src/shared/calendar/todoModel';

export type Slot = {date:string; startTime:string; endTime:string};
export type Request = {duration:number; deadline:string};
type AgendaView = {today:string; lastDay:string; tasks:Todo[]; events:(Slot & {title:string})[]};
export interface Agenda {
  read(): Promise<AgendaView>;
  create(title:string): Promise<string>;
  suggest(id:string, request:Request): Promise<Slot[]>;
  reserve(id:string, request:Request, slot:Slot): Promise<void>;
}

type Window = {today:string; lastDay:string; earliest:string; events:AgendaView['events']};
const fixture:Window = {today:'2026-12-15',lastDay:'2026-12-16',earliest:'00:00',
  events:[{title:'Reunión de diseño',date:'2026-12-15',startTime:'10:00',endTime:'10:30'}]};
const clock = (minutes:number) => [Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':');

export function memoryAgenda(savedTasks?: Todo[], window:Window=fixture): Agenda {
  const {today,lastDay,earliest,events}=window;
  const tasks = savedTasks ?? [createTodo('Enviar propuesta', {dueDate:today})];
  function pending(id:string) {
    const task = tasks.find(t=>t.id === id && !t.completed);
    if (!task) throw new Error('La tarea ya no está pendiente.');
    return task;
  }
  function slots(id:string, {duration,deadline}:Request) {
    pending(id);
    if (![30,60,120].includes(duration) || ![today,lastDay].includes(deadline))
      throw new Error('Revisá la duración y la fecha límite.');
    const busy:Slot[] = [...events, ...tasks.flatMap(t=>t.id === id ? [] : t.timeBlocks)];
    const options:Slot[] = [];
    for (const date of [today,lastDay]) {
      if (date > deadline) continue;
      for (let t=540; t+duration<=720; t+=30) {
        const startTime=clock(t), endTime=clock(t+duration);
        if (date===today && startTime<earliest) continue;
        if (busy.every(b=>b.date !== date || endTime <= b.startTime || startTime >= b.endTime))
          options.push({date,startTime,endTime});
      }
    }
    return options;
  }
  return {
    async read() { return structuredClone({today,lastDay,tasks,events}); },
    async create(title) {
      if (!title.trim() || title.trim().length>200) throw new Error('Escribí un nombre de hasta 200 caracteres.');
      const task = createTodo(title.trim());
      tasks.unshift(task);
      return task.id;
    },
    async suggest(id,request) { return slots(id,request).slice(0,3); },
    async reserve(id,request,slot) {
      if (!slots(id,request).some(s=>s.date===slot.date && s.startTime===slot.startTime && s.endTime===slot.endTime))
        throw new Error('Ese horario ya no está libre. Volvé a buscar.');
      const block:TodoTimeBlock = {...slot,id:crypto.randomUUID()};
      pending(id).timeBlocks = normalizeTimeBlocks([block]);
    }
  };
}
