import { expect, test } from '@playwright/test';
import {
  createCustomerInDialog,
  createUserViaUi,
  ensureBasePrice,
  grouped,
  login,
  readStock,
  requireManager,
  signOut,
  uniqueUsername,
} from './support';

test('oversell goes to Management', async ({ page }) => {
  const manager = requireManager();
  const username = uniqueUsername();
  const initialPassword = 'Initial-pass-1';
  const newPassword = 'Changed-pass-2';
  const customerName = `E2E Oversell ${Date.now()}`;

  // Manager: a SALES user, tolerance 0, a base price (a fresh database has none).
  await login(page, manager.user, manager.password);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await createUserViaUi(page, {
    username,
    fullName: `E2E Sales ${username}`,
    roles: ['SALES'],
    initialPassword,
  });
  await ensureBasePrice(page);
  await page.getByLabel('Oversell tolerance (litres)').fill('0');
  await page.locator('form.tolerance').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  const stock = await readStock(page);
  const litres = Math.max(stock.available, 0) + 1_000;
  await signOut(page);

  // Sales: forced password change, then an order for available + 1,000 L.
  await login(page, username, initialPassword);
  await expect(page).toHaveURL(/\/change-password$/);
  await page.getByLabel('Current password').fill(initialPassword);
  await page.getByLabel('New password', { exact: true }).fill(newPassword);
  await page.getByLabel('Confirm new password').fill(newPassword);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  await page.goto('/orders/new');
  await createCustomerInDialog(page, customerName);
  await page.getByLabel('Quantity (L)').fill(String(litres));
  await expect(page.getByRole('button', { name: 'Submit for approval' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save and Confirm' })).toHaveCount(0);
  await expect(page.getByText(/average cost|margin|landed/i)).toHaveCount(0);
  await page.getByRole('button', { name: 'Submit for approval' }).click();
  await expect(page).toHaveURL(/\/orders\/\d+$/);
  await expect(page.getByText(/Awaiting approval/).first()).toBeVisible();
  await signOut(page);

  // Manager: the dashboard approvals row, approve with a unit price and a reason.
  await login(page, manager.user, manager.password);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await page
    .getByRole('region', { name: 'Approvals' })
    .getByRole('link', { name: /awaiting approval/ })
    .click();
  await page.getByRole('row', { name: new RegExp(customerName) }).click();
  await expect(page).toHaveURL(/\/orders\/\d+$/);
  const orderUrl = page.url();
  const panel = page.getByRole('region', { name: 'Approval' });
  await panel.getByLabel('Set unit price (optional)').fill('65.5000');
  await panel.getByLabel('Reason for this price').fill('Agreed with the customer by phone');
  await panel.getByRole('button', { name: 'Approve', exact: true }).click();

  await expect(page.getByText(/Confirmed · Unscheduled/)).toBeVisible();
  await expect(page.getByText('Price set by Management', { exact: true })).toBeVisible();

  // Inventory shows the oversold figure.
  const after = await readStock(page);
  const oversold = after.committed - after.onHand;
  expect(oversold).toBeGreaterThan(0);
  await expect(page.getByText(`Oversold ${grouped(oversold)} L`)).toBeVisible();

  // Tidy up: cancel the order so the commitment does not linger in a shared database.
  await page.goto(orderUrl);
  await page.getByRole('button', { name: 'Cancel order' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Reason').fill('e2e cleanup');
  await dialog.getByRole('button', { name: 'Cancel order' }).click();
  await expect(page.getByText(/Cancelled · /)).toBeVisible();
});
