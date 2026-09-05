import { expect, test, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'

let agentServer: ChildProcess | null = null

test.beforeAll(async () => {
  if (await isAgentServerReady()) {
    return
  }

  agentServer = spawn('node', ['server/index.mjs'], {
    cwd: process.cwd(),
    env: { ...process.env, OPENAI_API_KEY: '' },
    stdio: 'ignore',
    windowsHide: true,
  })

  await waitForAgentServer()
})

test.afterAll(() => {
  agentServer?.kill()
})

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.clear()
    indexedDB.deleteDatabase('frontend-pivot-analysis-workbench')
  })
})

test('agent automatically runs a regional sales pivot and writes a report', async ({ page }) => {
  await loadSampleData(page)

  await page.locator('.workspace-actions .el-button').last().click()
  await page.locator('.agent-input textarea').fill('analyze sales by region')
  await page.locator('.agent-input button').click()

  await expect(page.locator('.agent-run-status.completed')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('.agent-step.success').first()).toBeVisible()
  await expect(page.locator('.agent-result')).toContainText('"region"')
  await expect(page.locator('.agent-result')).toContainText('"sales"')
  await expect(page.getByRole('columnheader', { name: 'region' })).toBeVisible()
  await expect(page.locator('.agent-block').last()).toContainText('240')
})

test('agent continues analysis with current context', async ({ page }) => {
  await loadSampleData(page)

  await page.locator('.workspace-actions .el-button').last().click()
  await page.locator('.agent-input textarea').fill('analyze sales by region')
  await page.locator('.agent-input button').click()
  await expect(page.locator('.agent-run-status.completed')).toBeVisible({ timeout: 20_000 })

  await page.locator('.agent-input textarea').fill('now analyze profit by channel')
  await page.locator('.agent-input button').click()

  await expect(page.locator('.agent-run-status.completed')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('.agent-result')).toContainText('"channel"')
  await expect(page.locator('.agent-result')).toContainText('"profit"')
  await expect(page.getByRole('columnheader', { name: 'channel' })).toBeVisible()
})

test('agent replans after a bad field without changing the current pivot config', async ({ page }) => {
  let planCount = 0
  await page.route('**/api/agent/chat', async (route) => {
    const body = route.request().postDataJSON()
    if (body.phase === 'finalize') {
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          reply: 'Recovered report based on the valid pivot result.',
          plan: [],
          actions: [],
          suggestedConfig: null,
          report: 'Recovered report based on the valid pivot result.',
          finalReport: 'Recovered report based on the valid pivot result.',
          done: true,
        }),
      })
      return
    }

    planCount += 1
    const badConfig = {
      rows: ['missing_region'],
      columns: [],
      values: [{ field: 'missing_sales', aggregator: 'sum' }],
      filters: [],
      sort: { target: 'total', direction: 'desc' },
    }
    const goodConfig = {
      rows: ['region'],
      columns: [],
      values: [{ field: 'sales', aggregator: 'sum' }],
      filters: [],
      sort: { target: 'total', direction: 'desc' },
    }

    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        reply: planCount === 1 ? 'Trying a config with missing fields.' : 'The field failed validation, so I will use available fields.',
        plan: ['run a pivot'],
        actions: [
          {
            id: planCount === 1 ? 'bad-run' : 'good-run',
            type: 'runPivot',
            reason: planCount === 1 ? 'Use a missing field.' : 'Recover with valid fields.',
            arguments: { config: planCount === 1 ? badConfig : goodConfig },
          },
        ],
        suggestedConfig: planCount === 1 ? badConfig : goodConfig,
        toolCalls: [],
        report: null,
        done: false,
      }),
    })
  })

  await loadSampleData(page)
  await page.locator('.workspace-actions .el-button').last().click()
  await page.locator('.agent-input textarea').fill('force a bad field then recover')
  await page.locator('.agent-input button').click()

  await expect(page.locator('.agent-step.failed')).toContainText('missing_region')
  await expect(page.locator('.agent-run-status.completed')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('.agent-result')).toContainText('"region"')
  await expect(page.locator('.agent-result')).toContainText('"sales"')
  await expect(page.getByRole('columnheader', { name: 'region' })).toBeVisible()
  expect(planCount).toBe(2)
})

async function loadSampleData(page: Page): Promise<void> {
  await page.goto('/#/workspace')
  const quickDemoButton = page.locator('.workspace-actions .el-button').first()
  const hasQuickDemo = await quickDemoButton
    .waitFor({ state: 'visible', timeout: 5_000 })
    .then(() => true)
    .catch(() => false)
  if (hasQuickDemo) {
    await quickDemoButton.click()
  }
  await expect(page.locator('.workspace-dataset-status')).toContainText('240')
}

async function waitForAgentServer(): Promise<void> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (await isAgentServerReady()) {
      return
    }

    await new Promise((resolve) => {
      setTimeout(resolve, 250)
    })
  }

  throw new Error('Agent server did not start in time.')
}

async function isAgentServerReady(): Promise<boolean> {
  try {
    const response = await fetch('http://127.0.0.1:8787/api/agent/health')
    return response.ok
  } catch {
    return false
  }
}
