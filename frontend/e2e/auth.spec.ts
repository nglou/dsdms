import { expect, test } from '@playwright/test';
import { createUserViaUi, login, requireManager, signOut, uniqueUsername } from './support';

test('first login forces a password change, then sign out', async ({ page }) => {
  const manager = requireManager();
  const username = uniqueUsername();
  const fullName = `E2E Auth ${username}`;
  const initialPassword = 'Initial-pass-1';
  const newPassword = 'Changed-pass-2';

  await login(page, manager.user, manager.password);
  await expect(page.getByRole('heading', { name: /^Welcome/ })).toBeVisible();
  await createUserViaUi(page, { username, fullName, roles: ['SALES'], initialPassword });
  await signOut(page);

  await login(page, username, initialPassword);
  await expect(page).toHaveURL(/\/change-password$/);
  await page.getByLabel('Current password').fill(initialPassword);
  await page.getByLabel('New password', { exact: true }).fill(newPassword);
  await page.getByLabel('Confirm new password').fill(newPassword);
  await page.getByRole('button', { name: 'Change password' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: `Welcome, ${fullName}` })).toBeVisible();
  await signOut(page);

  await login(page, username, newPassword);
  await expect(page.getByRole('heading', { name: `Welcome, ${fullName}` })).toBeVisible();
});
