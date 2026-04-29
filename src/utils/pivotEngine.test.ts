import { describe, expect, it } from 'vitest'
import type { DataRow, PivotConfig } from '../types/pivot'
import { computePivot } from './pivotEngine'

const baseConfig: PivotConfig = {
  rows: ['region'],
  columns: ['channel'],
  values: [{ field: 'sales', aggregator: 'sum' }],
  filters: [],
  sort: { target: 'row', direction: 'asc' },
}

const rows: DataRow[] = [
  { region: 'East', channel: 'Online', sales: 100, quantity: 2, category: 'A' },
  { region: 'East', channel: 'Store', sales: 50, quantity: 1, category: 'B' },
  { region: 'West', channel: 'Online', sales: 80, quantity: 4, category: 'A' },
  { region: 'West', channel: 'Store', sales: null, quantity: 3, category: 'B' },
]

describe('computePivot', () => {
  it('groups by rows and columns, calculates sums and totals', () => {
    const result = computePivot(rows, baseConfig)

    expect(result.rowHeaders).toEqual(['region'])
    expect(result.columns.map((column) => column.label)).toEqual(['Online · sales sum', 'Store · sales sum'])
    expect(result.rows.map((row) => row.headerValues[0])).toEqual(['East', 'West'])
    expect(result.rows[0].values).toEqual([100, 50])
    expect(result.rows[0].totalValues).toEqual([150])
    expect(result.columnTotals).toEqual([180, 50])
    expect(result.grandTotalValues).toEqual([230])
  })

  it('supports count, avg, min and max across multiple values', () => {
    const result = computePivot(rows, {
      ...baseConfig,
      columns: [],
      values: [
        { field: 'sales', aggregator: 'count' },
        { field: 'sales', aggregator: 'avg' },
        { field: 'quantity', aggregator: 'min' },
        { field: 'quantity', aggregator: 'max' },
      ],
    })

    expect(result.rows[0].headerValues).toEqual(['East'])
    expect(result.rows[0].values).toEqual([2, 75, 1, 2])
    expect(result.rows[1].values).toEqual([2, 80, 3, 4])
  })

  it('applies filters before aggregation', () => {
    const result = computePivot(rows, {
      ...baseConfig,
      filters: [{ field: 'category', operator: 'equals', value: 'A' }],
    })

    expect(result.totalRows).toBe(2)
    expect(result.columns.map((column) => column.label)).toEqual(['Online · sales sum'])
    expect(result.rows).toHaveLength(2)
    expect(result.rows[0].values).toEqual([100])
    expect(result.rows[1].values).toEqual([80])
  })

  it('sorts rows by total value', () => {
    const result = computePivot(rows, {
      ...baseConfig,
      sort: { target: 'total', direction: 'desc' },
    })

    expect(result.rows.map((row) => row.headerValues[0])).toEqual(['East', 'West'])
    expect(result.rows.map((row) => row.totalValues[0])).toEqual([150, 80])
  })
})
