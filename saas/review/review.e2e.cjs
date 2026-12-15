const {test,expect} = require('@playwright/test');
for (const viewport of [{width:390,height:844},{width:1280,height:800}]) {
  test('Hoy y reserva a '+viewport.width+' px', async ({page}) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByText('Reunión de diseño')).toBeInViewport();
    await expect(page.getByText('Enviar propuesta')).toBeInViewport();
    await page.getByRole('button',{name:/Crear/}).click();
    await page.getByLabel('Nombre').fill('Preparar muestra');
    await page.getByLabel('Nombre').press('Enter');
    const task=page.getByRole('listitem').filter({hasText:'Preparar muestra'});
    const find=task.getByRole('button');
    await find.press('Enter');
    await page.getByLabel('Duración').selectOption('120');
    await page.getByText('Buscar huecos').click();
    await expect(page.getByRole('alert')).toContainText('No hay huecos');
    await page.getByLabel('Duración').selectOption('30');
    await page.getByText('Buscar huecos').click();
    await expect(page.getByRole('radio')).toHaveCount(3);
    await page.getByText('Cancelar').click();
    await expect(task).not.toContainText('Reservado');
    await find.press('Enter');
    await page.getByText('Buscar huecos').click();
    await page.getByText('Confirmar reserva').click();
    await expect(task).toContainText('09:00–09:30');
    await expect(task).toContainText('Pendiente');
    await page.reload();
    await expect(page.getByText('Enviar propuesta')).toBeVisible();
    await expect(task).toHaveCount(0);
  });
}
