import { expect, test, type Page } from '@playwright/test'

async function loadSampleData(page: Page): Promise<void> {
  await page.goto('/#/workspace')
  await page.getByRole('button', { name: '示例数据' }).click()

  await expect(page.getByText('7 / 7 个字段')).toBeVisible()
  await page.locator('.result-tabs').getByText('透视表').click()
  await expect(page.getByRole('heading', { name: '透视结果' })).toBeVisible()
  await expect(page.getByText(/240 行参与计算/)).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.clear()
    indexedDB.deleteDatabase('frontend-pivot-analysis-workbench')
  })
})

test('loads sample data and renders a pivot table', async ({ page }) => {
  await loadSampleData(page)

  await expect(page.getByRole('columnheader', { name: 'date' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '总计 · sales sum' })).toBeVisible()
})

test('switches between chart types', async ({ page }) => {
  await loadSampleData(page)

  await page.locator('.result-tabs').getByText('图表').click()

  await expect(page.getByRole('heading', { name: '图表联动' })).toBeVisible()
  await expect(page.locator('.chart-canvas canvas')).toBeVisible()

  await page.locator('.chart-type-select').click()
  await page.getByRole('option', { name: '折线图' }).click()
  await expect(page.locator('.chart-type-select')).toContainText('折线图')
  await expect(page.locator('.chart-canvas canvas')).toBeVisible()

  await page.locator('.chart-type-select').click()
  await page.getByRole('option', { name: '饼图' }).click()
  await expect(page.locator('.chart-type-select')).toContainText('饼图')
  await expect(page.locator('.chart-canvas canvas')).toBeVisible()
})

test('saves and applies pivot templates', async ({ page }) => {
  await loadSampleData(page)
  await expect(page.getByRole('columnheader', { name: 'date' })).toBeVisible()

  page.once('dialog', async (dialog) => {
    expect(dialog.message()).toBe('保存为模板')
    await dialog.accept('E2E 默认模板')
  })
  await page.getByRole('button', { name: '保存模板' }).click()
  await expect(page.getByRole('button', { name: /E2E 默认模板/ })).toBeVisible()

  await page.getByRole('button', { name: /E2E 默认模板/ }).click()
  await page.getByRole('menuitem', { name: '销售按区域分布' }).click()
  await expect(page.getByRole('columnheader', { name: 'region' })).toBeVisible()

  await page.getByRole('button', { name: '销售按区域分布' }).click()
  await page.getByRole('menuitem', { name: 'E2E 默认模板' }).click()
  await expect(page.getByRole('columnheader', { name: 'date' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '总计 · sales sum' })).toBeVisible()
})

test('exports the pivot result as CSV', async ({ page }) => {
  await loadSampleData(page)

  await page.getByRole('button', { name: '导出' }).click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: '透视结果 CSV' }).click()
  const download = await downloadPromise

  expect(download.suggestedFilename()).toBe('pivot-result.csv')
})
