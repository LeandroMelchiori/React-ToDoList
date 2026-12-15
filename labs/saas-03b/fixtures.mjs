export function workspace(version) {
  const series = {
    id: 'local-1', text: 'Revisar muestras', dueDate: '2026-03-06', recurrence: 'daily',
    recurrenceEndDate: '2026-03-10', excludedOccurrences: ['2026-03-08'],
    completedOccurrences: ['2026-03-07'],
    timeBlocks: [{ id: 'bloque', date: '2026-03-09', startTime: '09:00', endTime: '09:30' }]
  };
  const personal = { id: 'personal', name: 'Personal', todos: [series] };
  const taller = { id: 'taller', name: 'Taller', todos: [
    { id: 'local-1', text: 'Confirmar entrega' },
    { id: 'largo', text: 'x'.repeat(201) }
  ] };
  return {
    version, kind: 'taskflow-workspace', exportedAt: '2026-03-01T12:00:00Z',
    activeBoardId: 'personal', boards: [personal, taller], todos: [structuredClone(series)], savedViews: [],
    ...(version === 2 ? { orders: [{ id: 'pedido', customerName: 'Taller ficticio',
      items: [{ description: 'Muestra', quantity: 1 }] }] } : {})
  };
}
