import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

async function openTools(page, sectionName) {
  const options = page.getByRole('button', { name: 'Opciones', exact: true });
  if (await options.getAttribute('aria-expanded') === 'true') {
    const back = page.getByRole('button', { name: 'Volver a opciones', exact: true });
    if (await back.isVisible()) await back.click();
  } else {
    await options.click();
  }
  await page.getByRole('button', { name: new RegExp(sectionName) }).click();
}

function getBoardSwitcher(page) {
  return page.getByRole('group', { name: 'Cambiar tablero' });
}

async function selectView(page, name) {
  if (['Calendario', 'Semana', 'Agenda', 'Hoy'].includes(name)) {
    await page.getByRole('button', { name: 'Planificación', exact: true }).click();
    if (name === 'Agenda') return;
    await page.getByRole('tab', { name: name === 'Calendario' ? 'Mes' : name }).click();
  } else {
    await page.getByRole('button', { name: 'Tareas', exact: true }).click();
    await page.getByRole('tab', { name }).click();
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('TODO_SETTINGS_V2', JSON.stringify({
      defaultView: 'list',
      density: 'comfortable',
      showQuickAdd: true,
    }));
  });
});

async function seedAnchorTodo(page) {
  await page.addInitScript(() => {
    localStorage.setItem('TODOS_V1', JSON.stringify([{
      id: 'e2e-anchor',
      text: 'Tarea de referencia',
      completed: false,
      kind: 'task',
      dateType: 'none',
      recurrence: 'none',
    }]));
  });
}

test('manages a todo through the production flow', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByText('Organiza tu dia con una primera tarea')).toBeVisible();

  await page.getByRole('button', { name: 'Crear nueva tarea' }).click();
  const initialCreateDialog = page.getByRole('dialog', { name: 'Crear tarea' });
  await expect(initialCreateDialog.getByRole('textbox', { name: 'Nueva tarea' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(initialCreateDialog).not.toBeVisible();

  await page.getByRole('button', { name: 'Crear nueva tarea' }).click();
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(page.getByText('Escribe una tarea antes de agregarla.')).toBeVisible();

  const createDialog = page.getByRole('dialog', { name: 'Crear tarea' });
  await createDialog.getByRole('textbox', { name: 'Nueva tarea' }).fill('Preparar demo del proyecto');
  await createDialog.getByLabel('Descripcion').fill('Ensayar historia del producto y decisiones tecnicas');
  await createDialog.getByLabel('Prioridad').selectOption('high');
  await createDialog.getByText('Mas opciones', { exact: true }).click();
  await createDialog.getByLabel('Repeticion').selectOption('weekly');
  await createDialog.getByLabel('Fecha limite', { exact: true }).fill('2026-07-20');
  await createDialog.getByLabel('Proyecto').fill('TaskFlow');
  await createDialog.getByLabel('Etiquetas').fill('frontend, testing');
  await createDialog.getByRole('textbox', { name: 'Subtareas', exact: true }).fill('Revisar copy');
  await createDialog.getByRole('button', { name: 'Agregar subtarea' }).click();
  await createDialog.getByRole('textbox', { name: 'Subtareas', exact: true }).fill('Validar responsive');
  await createDialog.getByRole('button', { name: 'Agregar subtarea' }).click();
  await createDialog.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(page.getByText('Preparar demo del proyecto')).toBeVisible();
  await expect(page.getByText('Ensayar historia del producto y decisiones tecnicas')).toBeVisible();
  await expect(page.getByText('Alta', { exact: true })).toBeVisible();
  await expect(page.getByText('Semanal', { exact: true })).toBeVisible();
  await expect(page.getByText('Limite 20/07/2026')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Filtrar por proyecto TaskFlow' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Filtrar por etiqueta frontend' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Filtrar por etiqueta testing' })).toBeVisible();
  await expect(page.getByLabel('Revisar copy')).toBeVisible();
  await expect(page.getByLabel('Validar responsive')).toBeVisible();

  await selectView(page, 'Calendario');
  await expect(page.getByRole('grid', { name: /Calendario/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Limite Semanal Preparar demo del proyecto/ }).first()).toBeVisible();

  await selectView(page, 'Agenda');
  await expect(page.getByRole('heading', { name: 'Planificación' })).toBeVisible();
  await expect(page.getByLabel('Plan semanal')).toBeVisible();
  await expect(page.getByText(/Próximos compromisos/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pendientes sin fecha' })).toBeVisible();
  await selectView(page, 'Lista');

  await page.getByRole('button', { name: 'Filtrar por etiqueta frontend' }).click();
  await page.getByRole('button', { name: /Resumen/ }).click();
  await expect(page.getByRole('button', { name: 'Limpiar filtros' })).toBeVisible();
  await expect(page.getByText('Preparar demo del proyecto')).toBeVisible();
  await page.getByRole('button', { name: 'Limpiar filtros' }).click();

  await page.getByLabel('Revisar copy').check();
  await expect(page.getByLabel('Revisar copy')).toBeChecked();

  await page.getByLabel('Buscar tareas').fill('frontend');
  await expect(page.getByText('Preparar demo del proyecto')).toBeVisible();

  await page.getByRole('button', { name: 'Ver detalle' }).click();
  const detailDialog = page.getByRole('dialog', { name: 'Detalle del elemento' });
  await expect(detailDialog.getByText('Preparar demo del proyecto')).toBeVisible();
  await expect(detailDialog.getByText('Limite 20/07/2026')).toBeVisible();
  await detailDialog.getByRole('button', { name: 'Editar serie' }).click();
  const editDialog = page.getByRole('dialog', { name: 'Editar tarea' });
  await expect(editDialog.getByRole('textbox', { name: 'Editar tarea' })).toHaveValue('Preparar demo del proyecto');
  await expect(editDialog.getByLabel('Descripcion')).toHaveValue('Ensayar historia del producto y decisiones tecnicas');
  await expect(editDialog.getByLabel('Repeticion')).toHaveValue('weekly');
  await expect(editDialog.getByLabel('Proyecto')).toHaveValue('TaskFlow');
  await expect(editDialog.getByLabel('Etiquetas')).toHaveValue('frontend, testing');
  await expect(editDialog.getByRole('list', { name: 'Subtareas agregadas' })).toContainText('Revisar copy');
  await expect(editDialog.getByRole('list', { name: 'Subtareas agregadas' })).toContainText('Validar responsive');

  await editDialog.getByRole('textbox', { name: 'Editar tarea' }).fill('Preparar demo publica');
  await editDialog.getByLabel('Etiquetas').fill('frontend, qa');
  await editDialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Preparar demo publica')).toBeVisible();
  await expect(page.getByText('Alta', { exact: true })).toBeVisible();
  await expect(page.getByText('Semanal', { exact: true })).toBeVisible();
  await expect(page.getByText('Limite 20/07/2026')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Filtrar por proyecto TaskFlow' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Filtrar por etiqueta frontend' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Filtrar por etiqueta qa' })).toBeVisible();
  await expect(page.getByLabel('Buscar tareas')).toHaveValue('');

  const completeOccurrenceButton = page.getByRole('button', { name: /Completar ocurrencia del/ });
  const completeOccurrenceLabel = await completeOccurrenceButton.getAttribute('aria-label');
  const occurrenceDate = completeOccurrenceLabel?.split(' del ').pop();

  expect(occurrenceDate).toBeTruthy();
  await completeOccurrenceButton.click();
  await expect(page.getByText(`Realizada ${occurrenceDate}`)).toBeVisible();

  await page.getByRole('button', { name: 'Eliminar tarea' }).click();
  const deleteDialog = page.getByRole('dialog', { name: 'Eliminar tarea' });
  await expect(deleteDialog.getByText('Preparar demo publica')).toBeVisible();

  await deleteDialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByText('Preparar demo publica')).toBeVisible();

  await page.getByRole('button', { name: 'Eliminar tarea' }).click();
  await page.getByRole('dialog', { name: 'Eliminar tarea' }).getByRole('button', { name: 'Eliminar' }).click();

  await expect(page.getByText('Organiza tu dia con una primera tarea')).toBeVisible();
});

test('exports current todos as a JSON backup', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('TODOS_V1', JSON.stringify([
    { id: 'export-task', text: 'Definir prioridades de la semana', project: 'Personal', tags: ['planificacion'] },
  ])));
  await page.goto('/');

  await expect(page.getByText('Definir prioridades de la semana')).toBeVisible();

  await openTools(page, 'Datos y copias');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar backup completo' }).click();
  const download = await downloadPromise;
  const downloadPath = await download.path();
  const backup = JSON.parse(await readFile(downloadPath, 'utf8'));

  expect(download.suggestedFilename()).toMatch(/^taskflow-backup-\d{4}-\d{2}-\d{2}\.json$/);
  expect(backup).toEqual(expect.objectContaining({
    version: 2,
    orders: [],
    kind: 'taskflow-workspace',
    exportedAt: expect.any(String),
    todos: [
      expect.objectContaining({
        text: 'Definir prioridades de la semana',
        project: 'Personal',
        tags: ['planificacion'],
      }),
    ],
    boards: [
      expect.objectContaining({
        name: 'Personal',
        todos: [expect.objectContaining({ text: 'Definir prioridades de la semana' })],
      }),
    ],
  }));
  await expect(page.getByText('Backup exportado.')).toBeVisible();
});

test('previews and merges imported todos without duplicates', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('TODOS_V1', JSON.stringify([
    { id: 'interview', text: 'Preparar entrevista tecnica', completed: false },
  ])));
  await page.goto('/');

  await expect(page.getByText('Preparar entrevista tecnica', { exact: true })).toBeVisible();

  await openTools(page, 'Datos y copias');
  await page.getByLabel('Importar backup JSON').setInputFiles({
    name: 'taskflow-e2e.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      version: 1,
      todos: [
        { id: 'todo-duplicate', text: 'Preparar entrevista tecnica', completed: false },
        {
          id: 'todo-imported-e2e',
          text: 'Importar backup desde E2E',
          completed: false,
          project: 'QA',
          tags: ['backup'],
        },
      ],
    })),
  });

  await expect(page.getByRole('region', { name: 'Previsualizacion de importacion' })).toBeVisible();
  await expect(page.getByText('taskflow-e2e.json: 2 tareas encontradas.')).toBeVisible();
  await expect(page.getByLabel('Tablero destino')).toHaveValue('personal');
  await expect(page.getByText('Al fusionar en Personal: 1 tarea agregada y 1 duplicada omitida.')).toBeVisible();

  await page.getByRole('button', { name: 'Fusionar sin duplicados' }).click();

  await expect(page.getByText('Importar backup desde E2E')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Filtrar por proyecto QA' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Filtrar por etiqueta backup' })).toBeVisible();
  await expect(page.getByText('Preparar entrevista tecnica', { exact: true })).toHaveCount(1);
  await expect(page.getByText('1 tarea agregada en Personal. 1 duplicada omitida.')).toBeVisible();
});

test('restores a full workspace backup', async ({ page }) => {
  await page.goto('/');

  await openTools(page, 'Datos y copias');
  await page.getByLabel('Importar backup JSON').setInputFiles({
    name: 'taskflow-workspace.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      version: 1,
      kind: 'taskflow-workspace',
      exportedAt: '2026-07-08T10:00:00.000Z',
      activeBoardId: 'work',
      todos: [
        { id: 'todo-work', text: 'Preparar workspace', completed: false, project: 'Trabajo' },
      ],
      boards: [
        {
          id: 'personal',
          name: 'Personal',
          todos: [{ id: 'todo-personal', text: 'Plan restaurado', completed: false }],
          createdAt: null,
          updatedAt: null,
        },
        {
          id: 'work',
          name: 'Trabajo',
          todos: [{ id: 'todo-work', text: 'Preparar workspace', completed: false, project: 'Trabajo' }],
          createdAt: null,
          updatedAt: null,
        },
      ],
      savedViews: [
        {
          id: 'view-work',
          name: 'Trabajo activo',
          searchValue: '',
          filter: 'all',
          project: 'Trabajo',
          tag: null,
          createdAt: null,
        },
      ],
    })),
  });

  await expect(page.getByText('taskflow-workspace.json: 2 tableros, 2 tareas y 1 filtro guardado.')).toBeVisible();
  await page.getByRole('button', { name: 'Restaurar backup' }).click();

  await expect(page.getByText('Preparar workspace')).toBeVisible();
  await expect(page.getByText('Backup restaurado: 2 tableros, 2 tareas y 1 filtro guardado.')).toBeVisible();
  await page.getByRole('button', { name: 'Volver a opciones' }).click();
  await page.getByRole('button', { name: /Tableros y filtros/ }).click();
  await expect(getBoardSwitcher(page).getByRole('button', { name: /Trabajo/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Trabajo activo', exact: true })).toBeVisible();

  await expect.poll(async () => page.evaluate(() => ({
    activeBoardId: JSON.parse(localStorage.getItem('ACTIVE_TODO_BOARD_V1') || 'null'),
    boardNames: JSON.parse(localStorage.getItem('TODO_BOARDS_V1') || '[]').map(board => board.name),
    savedViewNames: JSON.parse(localStorage.getItem('TODO_SAVED_VIEWS_V1') || '[]').map(view => view.name),
  }))).toEqual({
    activeBoardId: 'work',
    boardNames: ['Personal', 'Trabajo'],
    savedViewNames: ['Trabajo activo'],
  });
});

test('keeps local boards and saved views in the production flow', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Crear nueva tarea' }).click();
  let dialog = page.getByRole('dialog', { name: 'Crear tarea' });
  await dialog.getByRole('textbox', { name: 'Nueva tarea' }).fill('Plan personal');
  await dialog.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(page.getByText('Plan personal')).toBeVisible();

  await openTools(page, 'Tableros y filtros');
  const createBoardForm = page.getByRole('form', { name: 'Crear tablero' });
  await createBoardForm.getByLabel('Nombre del tablero', { exact: true }).fill('Talleres');
  await createBoardForm.getByRole('button', { name: 'Crear' }).click();
  await expect(page.getByText('Todavia no hay tareas')).toBeVisible();
  await expect(page.getByText('Plan personal')).not.toBeVisible();
  await page.getByRole('button', { name: 'Cerrar opciones' }).click();

  await page.getByRole('button', { name: 'Crear nueva tarea' }).click();
  dialog = page.getByRole('dialog', { name: 'Crear tarea' });
  await dialog.getByRole('textbox', { name: 'Nueva tarea' }).fill('Preparar taller');
  await dialog.getByText('Mas opciones', { exact: true }).click();
  await dialog.getByLabel('Proyecto').fill('Talleres');
  await dialog.getByLabel('Etiquetas').fill('formacion');
  await dialog.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(page.getByText('Preparar taller')).toBeVisible();

  await openTools(page, 'Tableros y filtros');
  const boardName = page.getByLabel('Nombre del tablero actual');
  await expect(boardName).toHaveValue('Talleres');
  await boardName.fill('Capacitaciones');
  await expect(boardName).toHaveValue('Capacitaciones');
  await page.getByRole('button', { name: 'Renombrar' }).click();
  await expect(page.getByText('Tablero actualizado.')).toBeVisible();
  await expect(getBoardSwitcher(page).getByRole('button', { name: /^Capacitaciones 1$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar opciones' }).click();

  await page.getByLabel('Buscar tareas').fill('taller');
  await page.getByRole('button', { name: 'Filtrar por etiqueta formacion' }).click();
  await openTools(page, 'Tableros y filtros');
  await page.getByLabel('Nombre para estos filtros').fill('Taller activo');
  await page.getByRole('button', { name: 'Guardar filtros' }).click();
  await expect(page.getByText('Filtros guardados.')).toBeVisible();

  await page.getByRole('button', { name: /Resumen/ }).click();
  await page.getByRole('button', { name: 'Limpiar filtros' }).click();
  await page.getByLabel('Buscar tareas').fill('');
  await openTools(page, 'Tableros y filtros');
  await getBoardSwitcher(page).getByRole('button', { name: /Personal/ }).click();
  await expect(page.getByText('Plan personal')).toBeVisible();
  await expect(page.getByText('Preparar taller')).not.toBeVisible();

  await getBoardSwitcher(page).getByRole('button', { name: /^Capacitaciones 1$/ }).click();
  await page.getByLabel('Buscar tareas').fill('sin coincidencias');
  await expect(page.getByText('No hay tareas que coincidan con tu busqueda.')).toBeVisible();

  await openTools(page, 'Tableros y filtros');
  await page.getByRole('button', { name: 'Taller activo', exact: true }).click();
  await expect(page.getByText('Preparar taller')).toBeVisible();
  await expect(page.getByText('Plan personal')).not.toBeVisible();

  const localData = await page.evaluate(() => ({
    boards: JSON.parse(localStorage.getItem('TODO_BOARDS_V1')),
    views: JSON.parse(localStorage.getItem('TODO_SAVED_VIEWS_V1')),
  }));

  expect(localData.boards).toEqual([
    expect.objectContaining({
      name: 'Personal',
      todos: [expect.objectContaining({ text: 'Plan personal' })],
    }),
    expect.objectContaining({
      name: 'Capacitaciones',
      todos: [expect.objectContaining({ text: 'Preparar taller' })],
    }),
  ]);
  expect(localData.views).toEqual([
    expect.objectContaining({
      name: 'Taller activo',
      searchValue: 'taller',
      tag: 'formacion',
    }),
  ]);

  await page.reload();
  await openTools(page, 'Tableros y filtros');
  await expect(boardName).toHaveValue('Capacitaciones');
  await page.getByRole('button', { name: 'Eliminar tablero Capacitaciones' }).click();
  await page.getByRole('button', { name: 'Confirmar eliminacion' }).click();
  await expect(page.getByText('Plan personal')).toBeVisible();
  await expect(page.getByText('Preparar taller')).not.toBeVisible();

  await expect.poll(async () => page.evaluate(() => {
    const boards = JSON.parse(localStorage.getItem('TODO_BOARDS_V1') || '[]');

    return boards.map(board => ({
      name: board.name,
      todos: board.todos.map(todo => todo.text),
    }));
  })).toEqual([
    {
      name: 'Personal',
      todos: ['Plan personal'],
    },
  ]);
});

test('keeps the primary mobile shell inside the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  const mobileSummary = page.getByRole('button', { name: /Resumen/ });
  await expect(mobileSummary).toBeVisible();
  await expect(page.getByLabel('Agregar rapido')).toBeVisible();
  await mobileSummary.click();
  await expect(mobileSummary).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'Crear nueva tarea' })).toBeVisible();
  await expect(page.getByRole('tablist', { name: 'Cambiar vista' })).toBeVisible();

  const hasHorizontalOverflow = await page.evaluate(() => (
    document.documentElement.scrollWidth > document.documentElement.clientWidth
  ));

  expect(hasHorizontalOverflow).toBe(false);
});

test('reuses one IndexedDB connection across local changes', async ({ page }) => {
  await page.addInitScript(() => {
    const originalOpen = IDBFactory.prototype.open;

    window.__taskflowIndexedDbOpenCount = 0;
    IDBFactory.prototype.open = function open(...args) {
      window.__taskflowIndexedDbOpenCount += 1;
      return originalOpen.apply(this, args);
    };
  });
  await page.goto('/');
  await expect(page.getByText('Organiza tu dia con una primera tarea')).toBeVisible();

  await page.getByRole('button', { name: 'Crear nueva tarea' }).click();
  const createDialog = page.getByRole('dialog', { name: 'Crear tarea' });
  await createDialog.getByRole('textbox', { name: 'Nueva tarea' }).fill('Medir persistencia local');
  await createDialog.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(page.getByText('Medir persistencia local')).toBeVisible();
  await page.getByRole('button', { name: 'Marcar tarea como completada' }).click();

  await expect.poll(() => page.evaluate(() => window.__taskflowIndexedDbOpenCount)).toBe(1);
});

test('reloads the application shell while offline', async ({ context, page }) => {
  await seedAnchorTodo(page);
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;

    if (!navigator.serviceWorker.controller) {
      await new Promise(resolve => {
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
      });
    }
  });
  await page.reload();

  const cacheState = await page.evaluate(async () => {
    const cacheNames = await caches.keys();
    const shellCache = await caches.open('taskflow-shell-v7');
    const cachedRequests = await shellCache.keys();

    return {
      cacheNames: cacheNames.filter(cacheName => cacheName.startsWith('taskflow-shell-')),
      assets: cachedRequests.map(request => new URL(request.url).pathname),
    };
  });
  expect(cacheState.cacheNames).toEqual(['taskflow-shell-v7']);
  expect(cacheState.assets.filter(asset => asset.startsWith('/assets/')).length).toBeGreaterThanOrEqual(6);
  expect(cacheState.assets).toContain('/fonts/outfit-latin.woff2');

  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.getByText('Tarea de referencia')).toBeVisible();
    await expect(page.getByText('Sin conexion. TaskFlow sigue disponible offline.')).toBeVisible();
    await selectView(page, 'Calendario');
    await expect(page.getByRole('grid', { name: /Calendario/ })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});

test('creates schedules from the week grid and warns about overlaps', async ({ page }) => {
  await seedAnchorTodo(page);
  await page.goto('/');

  await selectView(page, 'Semana');
  const initialSlot = page.getByRole('button', { name: /Crear bloque el \d{4}-\d{2}-\d{2} a las 10:00/ }).first();
  const slotLabel = await initialSlot.getAttribute('aria-label');
  const slotDate = slotLabel?.match(/\d{4}-\d{2}-\d{2}/)?.[0];

  expect(slotDate).toBeTruthy();
  await initialSlot.click();

  let dialog = page.getByRole('dialog', { name: 'Crear tarea' });
  await expect(dialog.getByRole('radio', { name: /Horario/ })).toBeChecked();
  await expect(dialog.getByLabel('Primer dia')).toHaveValue(slotDate);
  await dialog.getByRole('textbox', { name: 'Nueva tarea' }).fill('Clase de algebra');
  await dialog.getByRole('button', { name: 'Agregar', exact: true }).click();
  const calendarEvents = page.locator('.TodoWeekCalendar-eventContent');
  const algebraClass = calendarEvents.filter({ hasText: 'Clase de algebra' });
  await expect(algebraClass).toBeVisible();

  await page.getByRole('button', { name: 'Crear nueva tarea' }).click();
  dialog = page.getByRole('dialog', { name: 'Crear tarea' });
  await dialog.getByRole('textbox', { name: 'Nueva tarea' }).fill('Consulta de algebra');
  await dialog.getByText('Horario', { exact: true }).click();
  await dialog.getByLabel('Primer dia').fill(slotDate);
  await dialog.getByLabel('Ultimo dia').fill(slotDate);
  await dialog.getByLabel('Hora de inicio').fill('10:30');
  await dialog.getByLabel('Hora de fin').fill('11:30');
  await dialog.getByRole('button', { name: 'Agregar', exact: true }).click();

  const conflictAlert = dialog.getByRole('alert');
  await expect(conflictAlert).toContainText('Este horario se superpone');
  await expect(conflictAlert).toContainText('Clase de algebra');
  await conflictAlert.getByRole('button', { name: 'Guardar de todos modos' }).click();

  const conflicts = page.getByRole('status', { name: 'Conflictos de horario' });
  await expect(conflicts).toContainText('1 conflicto de horario');
  await expect(algebraClass).toBeVisible();
  await expect(calendarEvents.filter({ hasText: 'Consulta de algebra' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Conflicto de horario/ })).toHaveCount(2);
});

test('navigates views with tabs and the command palette', async ({ page }) => {
  await seedAnchorTodo(page);
  await page.goto('/');

  await page.getByRole('button', { name: 'Planificación', exact: true }).click();
  await page.getByRole('tab', { name: 'Semana' }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('tab', { name: '3 días' })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('tab', { name: 'Hoy' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'todo-view-tab-today');

  await page.keyboard.press('End');
  await expect(page.getByRole('tab', { name: 'Mes' })).toHaveAttribute('aria-selected', 'true');

  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: 'Paleta de comandos' });
  await palette.getByRole('combobox', { name: 'Buscar comando' }).fill('calendario');
  await page.keyboard.press('Enter');

  await expect(palette).not.toBeVisible();
  await expect(page.getByRole('tab', { name: 'Mes' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('grid', { name: /Calendario/ })).toBeVisible();
});

test('omits one occurrence from a recurring schedule', async ({ page }) => {
  await page.addInitScript(() => {
    const formatDate = date => [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-');
    const today = new Date();
    const endDate = new Date(today);
    endDate.setDate(endDate.getDate() + 30);

    localStorage.setItem('TODOS_V1', JSON.stringify([{
      id: 'e2e-recurring-schedule',
      text: 'Cursar algebra',
      kind: 'schedule',
      dateType: 'period',
      startDate: formatDate(today),
      endDate: formatDate(endDate),
      startTime: '10:00',
      endTime: '12:00',
      recurrence: 'daily',
    }]));
  });
  await page.goto('/');

  const today = await page.evaluate(() => {
    const date = new Date();
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-');
  });
  const displayDate = today.split('-').reverse().join('/');

  await expect(page.getByText('Cursar algebra')).toBeVisible();
  await selectView(page, 'Calendario');
  const todayCell = page.getByRole('gridcell', { name: today });
  await todayCell.getByRole('button', { name: /Horario Diaria 10:00 a 12:00 Cursar algebra/ }).click();

  const detail = page.getByRole('dialog', { name: 'Detalle del elemento' });
  await detail.getByRole('button', { name: `Omitir ${displayDate}` }).click();
  await expect(detail.getByRole('heading', { name: 'Fechas omitidas' })).toBeVisible();
  await expect.poll(async () => page.evaluate(() => (
    JSON.parse(localStorage.getItem('TODOS_V1') || '[]')[0]?.excludedOccurrences
  ))).toEqual([today]);
});
