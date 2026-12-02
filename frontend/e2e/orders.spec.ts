import { expect, test } from '@playwright/test';
import {
  createCustomerInDialog,
  grouped,
  login,
  numberIn,
  readStock,
  requireManager,
} from './support';

test("a day's order end to end", async ({ page }) => {
  const manager = requireManager();
  const customerName = `E2E Customer ${Date.now()}`;
  const price = '63.25';
  const received = 10_000;
  const litres = 5_000;

  await login(page, manager.user, manager.password);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  // Inventory: receive 10,000 L delivered at 58.00.
  const before = await readStock(page);
  await page.getByRole('button', { name: 'Receive fuel' }).click();
  const receive = page.getByRole('dialog');
  await receive.getByRole('radio', { name: 'Delivered by supplier' }).check();
  await receive.getByLabel('Litres').fill(String(received));
  await receive.getByLabel('Reference (delivery note)').fill(`E2E-${Date.now()}`);
  await receive.getByLabel('Purchase price per litre (₱)').fill('58.00');
  await receive.getByRole('button', { name: 'Save' }).click();
  await expect(receive).toBeHidden();
  const afterReceipt = await readStock(page);
  expect(afterReceipt.onHand).toBe(before.onHand + received);

  // Prices: the review banner and the average cost; change the price effective now.
  await page.goto('/prices');
  const review = page.getByRole('region', { name: 'Cost and price review' });
  await expect(review.getByText('Review the base price.')).toBeVisible();
  await expect(review.getByText('Average cost', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Change price' }).click();
  const change = page.getByRole('dialog');
  await change.getByLabel('Price per litre (₱)').fill(price);
  await change.getByRole('radio', { name: 'Effective now' }).check();
  await change.getByRole('button', { name: 'Save' }).click();
  await expect(change).toBeHidden();
  await expect(review.getByText('Review the base price.')).toBeHidden();

  // New order: customer created on the spot, 5,000 L, the quote, Save and Confirm.
  await page.goto('/orders/new');
  await expect(page.getByRole('heading', { name: 'New order' })).toBeVisible();
  await createCustomerInDialog(page, customerName);
  await page.getByLabel('Quantity (L)').fill(String(litres));
  const quote = page.getByRole('region', { name: 'Price' });
  await expect(quote).toContainText('63.2500 /L');
  await expect(quote).toContainText('₱316,250.00');
  await page.getByRole('button', { name: 'Save and Confirm' }).click();

  await expect(page).toHaveURL(/\/orders\/\d+$/);
  const orderUrl = page.url();
  await expect(page.getByRole('heading', { name: new RegExp(customerName) })).toBeVisible();
  await expect(page.getByText(/Confirmed · Unscheduled/)).toBeVisible();
  await expect(page.getByText('5,000 L @ 63.2500 = ₱316,250.00')).toBeVisible();

  // Inventory: 5,000 L committed.
  const confirmed = await readStock(page);
  expect(confirmed.committed).toBe(afterReceipt.committed + litres);
  expect(confirmed.onHand).toBe(afterReceipt.onHand);

  // Mark delivered: on hand falls by 5,000, committed goes back.
  await page.goto(orderUrl);
  await page.getByRole('button', { name: 'Mark delivered' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Mark delivered' }).click();
  await expect(page.getByText(/Confirmed · Delivered/)).toBeVisible();
  const delivered = await readStock(page);
  expect(delivered.onHand).toBe(afterReceipt.onHand - litres);
  expect(delivered.committed).toBe(afterReceipt.committed);

  // Dashboard stock tile matches.
  await page.goto('/');
  const tile = page.getByRole('region', { name: 'Stock', exact: true });
  await expect(tile).toContainText(`${grouped(delivered.onHand)} L on hand`);
  expect(numberIn(await tile.locator('.big').textContent())).toBe(delivered.onHand);
});
