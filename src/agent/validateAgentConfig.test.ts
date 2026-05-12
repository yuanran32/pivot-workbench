import { describe, expect, it } from 'vitest'
import type { FieldMeta, PivotConfig } from '../types/pivot'
import { validateAgentConfig } from './validateAgentConfig'

const fields: FieldMeta[] = [
  { key: 'region', label: 'Region', type: 'string', role: 'dimension', sampleValues: ['East', 'West'] },
  { key: 'channel', label: 'Channel', type: 'string', role: 'dimension', sampleValues: ['Online', 'Store'] },
  { key: 'sales', label: 'Sales', type: 'number', role: 'measure', sampleValues: [100, 80] },
  { key: 'profit', label: 'Profit', type: 'number', role: 'measure', sampleValues: [30, 20] },
]

const validConfig: PivotConfig = {
  rows: ['region'],
  columns: [],
  values: [{ field: 'sales', aggregator: 'sum' }],
  filters: [],
  sort: { target: 'total', direction: 'desc' },
}

describe('validateAgentConfig', () => {
  it('rejects configs that reference missing fields', () => {
    const result = validateAgentConfig(
      {
        ...validConfig,
        rows: ['missing_region'],
        values: [{ field: 'missing_sales', aggregator: 'sum' }],
      },
      fields,
    )

    expect(result.valid).toBe(false)
    expect(result.config).toBeNull()
    expect(result.errors).toContain('行维度字段不存在：missing_region')
    expect(result.errors).toContain('指标字段不存在：missing_sales')
  })

  it('rejects unsupported aggregators from dirty configs', () => {
    const result = validateAgentConfig(
      {
        ...validConfig,
        values: [{ field: 'sales', aggregator: 'median' }],
      },
      fields,
    )

    expect(result.valid).toBe(false)
    expect(result.errors).toContain('聚合函数不支持：median')
  })

  it('downgrades non-number aggregations to count', () => {
    const result = validateAgentConfig(
      {
        ...validConfig,
        values: [{ field: 'channel', aggregator: 'sum' }],
      },
      fields,
    )

    expect(result.valid).toBe(true)
    expect(result.config?.values).toEqual([{ field: 'channel', aggregator: 'count', alias: undefined }])
    expect(result.warnings).toContain('非数值字段 Channel 已改用 count 聚合。')
  })

  it('normalizes invalid sort values without failing the run', () => {
    const result = validateAgentConfig(
      {
        ...validConfig,
        sort: { target: 'score', direction: 'largest' },
      },
      fields,
    )

    expect(result.valid).toBe(true)
    expect(result.config?.sort).toEqual({ target: 'row', direction: 'asc' })
    expect(result.warnings).toContain('排序目标非法，已重置为按行维度排序。')
    expect(result.warnings).toContain('排序方向非法，已重置为升序。')
  })

  it('adds a default metric when the agent omits values', () => {
    const result = validateAgentConfig({ ...validConfig, values: [] }, fields)

    expect(result.valid).toBe(true)
    expect(result.config?.values[0]).toMatchObject({ field: 'sales', aggregator: 'sum' })
    expect(result.warnings).toContain('Agent 未返回可执行指标，已自动选择一个默认指标。')
  })
})
