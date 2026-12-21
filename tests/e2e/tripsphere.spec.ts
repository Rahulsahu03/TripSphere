import { test, expect } from '@playwright/test';

test.describe('TripSphere End-to-End Flows', () => {
  test('Homepage renders hero search panel and navigates to hotels', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Find Your Perfect Stay' })).toBeVisible();
    await page.getByPlaceholder('City, country, or hotel name').fill('Paris');
    await page.getByRole('button', { name: 'Search Hotels' }).click();
    await expect(page).toHaveURL(/\/hotels\?destination=Paris/);
  });

  test('Help center renders FAQs and policies', async ({ page }) => {
    await page.goto('/help');
    await expect(page.getByRole('heading', { name: 'Help Center' })).toBeVisible();
    await expect(page.getByText('How does TripSphere prevent double bookings?')).toBeVisible();
  });

  test('Login page renders synthetic demo account quick-fill buttons', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Sign in to TripSphere' })).toBeVisible();
    await expect(page.getByText('Traveler')).toBeVisible();
    await expect(page.getByText('Property Manager')).toBeVisible();
    await expect(page.getByText('Support Agent')).toBeVisible();
    await expect(page.getByText('Platform Admin')).toBeVisible();
  });
});
