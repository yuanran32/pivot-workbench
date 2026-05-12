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

async function loadSampleData(page: Page): Promise<void> {
  await page.goto('/#/workspace')
  const quickDemoButton = page.locator('.workspace-actions .el-button').first()
  if ((await quickDemoButton.isVisible()) && (await quickDemoButton.isEnabled())) {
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
