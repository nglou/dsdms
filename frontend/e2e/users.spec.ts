import { expect, test } from '@playwright/test';
import { createUserViaUi, login, requireManager, uniqueUsername } from './support';

test('manager creates a user', async ({ page }) => {
  const manager = requireManager();
  const username = uniqueUsername();
  await login(page, manager.user, manager.password);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  await createUserViaUi(page, {
    username,
    fullName: 'E2E Sales User',
    roles: ['SALES'],
    initialPassword: 'Initial-pass-1',
  });

  const row = page.getByRole('row', { name: new RegExp(username) });
  await expect(row).toContainText('SALES');
});
