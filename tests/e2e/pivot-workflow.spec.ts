import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.clear()
    indexedDB.deleteDatabase('excel-like-pivot')
  })
})

test('loads sample data, renders a pivot table, and switches to the chart', async ({ page }) => {
  await page.goto('/')

  await page.getByRole('button', { name: '示例数据' }).click()

  await expect(page.getByText('sample-sales.csv / 240 行 / 7 字段')).toBeVisible()
  await expect(page.getByRole('heading', { name: '透视结果' })).toBeVisible()
  await expect(page.getByText(/240 行/)).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'date' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: /sales sum/ })).toBeVisible()

  await page.locator('.result-tabs').getByText('图表').click()

  await expect(page.getByRole('heading', { name: '图表联动' })).toBeVisible()
  await expect(page.locator('.chart-canvas canvas')).toBeVisible()
})
