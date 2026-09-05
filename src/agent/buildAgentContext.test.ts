import { describe, expect, it } from 'vitest'
import { createEmptyConfig } from '../composables/usePivotConfig'
import type { FieldMeta, PivotConfig } from '../types/pivot'
import { buildAgentContext, MAX_SCAN_ROWS } from './buildAgentContext'

const fields: FieldMeta[] = [
  { key: 'sales', label: 'Sales', type: 'number', role: 'measure', sampleValues: [10] },
  { key: 'region', label: 'Region', type: 'string', role: 'dimension', sampleValues: ['East'] },
]

function build(rows: ReturnType<typeof makeRow>[]) {
  return buildAgentContext({
    datasetName: '测试数据集',
    rows,
    fields,
    currentConfig: createEmptyConfig() as PivotConfig,
    pivotResult: null,
  })
}

function makeRow(sales: number | null, region: string) {
  return { sales, region }
}

describe('buildAgentContext', () => {
  it('summarizes numeric stats without top values and keeps distinct values for dimensions', () => {
    const context = build([
      makeRow(10, 'East'),
      makeRow(30, 'West'),
      makeRow(null, ''),
    ])

    const sales = context.fields.find((field) => field.key === 'sales')
    const region = context.fields.find((field) => field.key === 'region')

    expect(sales).toMatchObject({ min: 10, max: 30, avg: 20, emptyCount: 1 })
    expect(sales?.topValues).toBeUndefined()
    expect(region).toMatchObject({ distinctCount: 2, emptyCount: 1 })
    expect(region?.topValues).toHaveLength(2)
    expect(context.rowCount).toBe(3)
    expect(context.sampleRows).toHaveLength(3)
  })

  it('caps field statistics at the scan limit while keeping the full row count', () => {
    const rows = Array.from({ length: MAX_SCAN_ROWS + 2_000 }, (_, index) =>
      makeRow(index < MAX_SCAN_ROWS ? 100 : 999, 'East'),
    )

    const context = build(rows)
    const sales = context.fields.find((field) => field.key === 'sales')

    expect(sales?.max).toBe(100)
    expect(sales?.min).toBe(100)
    expect(context.rowCount).toBe(MAX_SCAN_ROWS + 2_000)
  })
})
