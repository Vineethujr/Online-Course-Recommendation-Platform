import { test, expect } from '@playwright/test';

test('enroll -> watch -> quiz -> certificate E2E flow', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Recommended for you')).toBeVisible();
  await expect(page.getByText('Skill-Gap Suggestions')).toBeVisible();

  // Sign in via Demo Student Sign-In button
  await page.getByRole('button', { name: 'Demo Student Sign-In' }).click();
  await expect(page.getByText('Alex Rivera')).toBeVisible();

  // Navigate to catalog and search for PostgreSQL course
  await page.goto('/courses');
  await page.getByPlaceholder('Search courses').fill('PostgreSQL');
  await page.getByText('PostgreSQL Performance & Analytics SQL').click();

  // Enroll in course
  await expect(page.getByRole('heading', { name: 'PostgreSQL Performance & Analytics SQL' })).toBeVisible();
  await page.getByRole('button', { name: 'Enroll Now' }).click();

  // Mark lesson 90% watched -> opens quiz modal
  await page.waitForURL('**/learn');
  await page.getByTestId('complete-lesson-btn').click();

  // Answer quiz (answerIndex 1: EXPLAIN ANALYZE) and submit
  await page.getByLabel('EXPLAIN ANALYZE').check();
  await page.getByTestId('submit-quiz-btn').click();
  await expect(page.getByTestId('quiz-result')).toContainText('Passed!');

  // Certificate banner should appear
  await expect(page.getByTestId('certificate-banner')).toBeVisible();
});
