import { describe, expect, it, vi, type Mock } from 'vitest'
import { ref } from 'vue'
import type { AgentAction } from '../types/agent'
import type { DataRow, FieldMeta, PivotConfig, PivotMatrixResult } from '../types/pivot'
import { executeAgentAction, type AgentToolRuntime } from './agentToolExecutor'

const fields: FieldMeta[] = [
  { key: 'region', label: 'Region', type: 'string', role: 'dimension', sampleValues: ['East', 'West'] },
  { key: 'sales', label: 'Sales', type: 'number', role: 'measure', sampleValues: [100, 80] },
]

const rows: DataRow[] = [
  { region: 'East', sales: 100 },
  { region: 'West', sales: 80 },
]

const config: PivotConfig = {
  rows: ['region'],
  columns: [],
  values: [{ field: 'sales', aggregator: 'sum' }],
  filters: [],
  sort: { target: 'total', direction: 'desc' },
}

const pivotResult: PivotMatrixResult = {
  rowHeaders: ['region'],
  columns: [
    {
      key: 'sales:sum',
      label: 'sales sum',
      columnValues: [],
      valueField: 'sales',
      aggregator: 'sum',
    },
  ],
  rows: [
    { key: 'East', headerValues: ['East'], values: [100], totalValues: [100] },
    { key: 'West', headerValues: ['West'], values: [80], totalValues: [80] },
  ],
  totalColumns: [],
  columnTotals: [180],
  grandTotalValues: [180],
  totalRows: 2,
  elapsedMs: 3,
}

describe('executeAgentAction', () => {
  it('rejects action types outside the whitelist', async () => {
    const runtime = createRuntime()
    const observation = await executeAgentAction(
      { id: 'bad', type: 'deleteDataset', reason: 'bad' } as unknown as AgentAction,
      runtime,
    )

    expect(observation.ok).toBe(false)
    expect(observation.error).toBe('Unsupported action type: deleteDataset')
    expect(runtime.applyConfig).not.toHaveBeenCalled()
  })

  it('runs a valid pivot action and returns a result summary', async () => {
    const runtime = createRuntime()
    runtime.applyConfig.mockImplementation((nextConfig: PivotConfig) => {
      runtime.pivotConfig.value = nextConfig
      runtime.pivotResult.value = pivotResult
    })

    const observation = await executeAgentAction(
      {
        id: 'run-pivot',
        type: 'runPivot',
        reason: 'Analyze sales by region.',
        arguments: { config },
      },
      runtime,
    )

    expect(observation.ok).toBe(true)
    expect(runtime.applyConfig).toHaveBeenCalledWith(config)
    expect(observation.summary).toContain('Pivot completed with 2 groups')
    expect(observation.data).toMatchObject({
      pivotSummary: {
        rowHeaders: ['region'],
        rowCount: 2,
        grandTotalValues: [180],
      },
    })
  })

  it('returns the existing result without recomputing when the config is unchanged', async () => {
    const runtime = createRuntime()
    runtime.pivotResult.value = pivotResult

    const observation = await executeAgentAction(
      {
        id: 'rerun',
        type: 'runPivot',
        reason: 'Re-run the same config.',
        arguments: { config },
      },
      runtime,
    )

    expect(observation.ok).toBe(true)
    expect(runtime.applyConfig).not.toHaveBeenCalled()
    expect(observation.data).toMatchObject({
      pivotSummary: {
        rowCount: 2,
        grandTotalValues: [180],
      },
    })
  })

  it('does not apply invalid pivot config', async () => {
    const runtime = createRuntime()
    const invalidConfig = {
      ...config,
      rows: ['missing_region'],
    }

    const observation = await executeAgentAction(
      {
        id: 'bad-run',
        type: 'runPivot',
        reason: 'Use a missing field.',
        arguments: { config: invalidConfig },
      },
      runtime,
    )

    expect(observation.ok).toBe(false)
    expect(observation.error).toBe('行维度字段不存在：missing_region')
    expect(runtime.applyConfig).not.toHaveBeenCalled()
    expect(runtime.pivotConfig.value).toEqual(config)
  })

  it('reads the current pivot result without mutating config', async () => {
    const runtime = createRuntime()
    runtime.pivotResult.value = pivotResult

    const observation = await executeAgentAction(
      {
        id: 'read',
        type: 'readPivotResult',
        reason: 'Read result.',
        arguments: { maxRows: 1 },
      },
      runtime,
    )

    expect(observation.ok).toBe(true)
    expect(runtime.applyConfig).not.toHaveBeenCalled()
    expect(observation.data).toMatchObject({
      rowCount: 2,
      topRows: [{ headers: ['East'], totals: [100] }],
    })
  })
})

function createRuntime(): AgentToolRuntime & { applyConfig: Mock<(nextConfig: PivotConfig) => void> } {
  const runtime = {
    datasetName: ref('Sample'),
    rows: ref(rows),
    fields: ref(fields),
    pivotConfig: ref(config),
    pivotResult: ref<PivotMatrixResult | null>(null),
    applyConfig: vi.fn<(nextConfig: PivotConfig) => void>(),
    isResultFor: vi.fn<(nextConfig: PivotConfig) => boolean>(() => false),
  }

  runtime.isResultFor.mockImplementation((nextConfig: PivotConfig) => {
    const currentResult = runtime.pivotResult.value
    return currentResult !== null && JSON.stringify(nextConfig) === JSON.stringify(runtime.pivotConfig.value)
  })

  return runtime as AgentToolRuntime & { applyConfig: Mock<(nextConfig: PivotConfig) => void> }
}
