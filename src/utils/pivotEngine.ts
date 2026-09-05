import type {
  Aggregator,
  CellValue,
  DataRow,
  FilterConfig,
  PivotColumn,
  PivotConfig,
  PivotMatrixResult,
  ValueConfig,
} from '../types/pivot'
import { toKeyPart } from './format'

interface AggregateBucket {
  count: number
  numericCount: number
  sum: number
  min: number | null
  max: number | null
}

interface ColumnBucket {
  columnValues: string[]
  aggregates: AggregateBucket[]
}

const KEY_SEPARATOR = '\u001F'

export function computePivot(data: DataRow[], config: PivotConfig): PivotMatrixResult {
  const startedAt = performance.now()
  const rows = config.rows
  const columns = config.columns
  const values = normalizeValues(config.values)
  const filtered = data.filter((row) => applyFilters(row, config.filters))
  const rowBuckets = new Map<string, Map<string, ColumnBucket>>()
  const rowTotalBuckets = new Map<string, AggregateBucket[]>()
  const columnTotalBuckets = new Map<string, AggregateBucket[]>()
  const grandTotalBuckets = values.map(() => createBucket())
  const columnKeys = new Map<string, string[]>()

  for (const row of filtered) {
    const rowValues = rows.map((field) => toKeyPart(row[field]))
    const columnValues = columns.length > 0 ? columns.map((field) => toKeyPart(row[field])) : ['总计']
    const rowKey = rowValues.join(KEY_SEPARATOR) || '总计'
    const columnKey = columnValues.join(KEY_SEPARATOR)

    let rowBucket = rowBuckets.get(rowKey)
    if (!rowBucket) {
      rowBucket = new Map()
      rowBuckets.set(rowKey, rowBucket)
    }

    let rowTotalBucket = rowTotalBuckets.get(rowKey)
    if (!rowTotalBucket) {
      rowTotalBucket = values.map(() => createBucket())
      rowTotalBuckets.set(rowKey, rowTotalBucket)
    }

    let columnTotalBucket = columnTotalBuckets.get(columnKey)
    if (!columnTotalBucket) {
      columnTotalBucket = values.map(() => createBucket())
      columnTotalBuckets.set(columnKey, columnTotalBucket)
    }

    let columnBucket = rowBucket.get(columnKey)
    if (!columnBucket) {
      columnBucket = {
        columnValues,
        aggregates: values.map(() => createBucket()),
      }
      rowBucket.set(columnKey, columnBucket)
    }

    values.forEach((valueConfig, index) => {
      const value = row[valueConfig.field]
      addValue(columnBucket!.aggregates[index], value)
      addValue(rowTotalBucket![index], value)
      addValue(columnTotalBucket![index], value)
      addValue(grandTotalBuckets[index], value)
    })

    if (!columnKeys.has(columnKey)) {
      columnKeys.set(columnKey, columnValues)
    }
  }

  const orderedColumnEntries = Array.from(columnKeys.entries()).sort(([left], [right]) =>
    compareGroupKeys(left, right),
  )

  if (orderedColumnEntries.length === 0) {
    orderedColumnEntries.push(['总计', ['总计']])
  }

  const resultColumns: PivotColumn[] = orderedColumnEntries.flatMap(([columnKey, columnValues]) =>
    values.map((valueConfig) => ({
      key: `${columnKey}${KEY_SEPARATOR}${valueConfig.field}${KEY_SEPARATOR}${valueConfig.aggregator}`,
      label: buildColumnLabel(columnValues, valueConfig, columns.length > 0),
      columnValues,
      valueField: valueConfig.field,
      aggregator: valueConfig.aggregator,
    })),
  )

  const totalColumns: PivotColumn[] = values.map((valueConfig) => ({
    key: `__row_total__${KEY_SEPARATOR}${valueConfig.field}${KEY_SEPARATOR}${valueConfig.aggregator}`,
    label: `总计 · ${valueConfig.alias || `${valueConfig.field} ${valueConfig.aggregator}`}`,
    columnValues: ['总计'],
    valueField: valueConfig.field,
    aggregator: valueConfig.aggregator,
  }))

  const resultRows = Array.from(rowBuckets.entries())
    .map(([rowKey, columnMap]) => ({
      key: rowKey,
      headerValues: rowKey === '总计' ? ['总计'] : rowKey.split(KEY_SEPARATOR),
      values: orderedColumnEntries.flatMap(([columnKey]) => {
        const bucket = columnMap.get(columnKey)
        return values.map((valueConfig, valueIndex) =>
          bucket ? finalizeBucket(bucket.aggregates[valueIndex], valueConfig.aggregator) : null,
        )
      }),
      totalValues: values.map((valueConfig, valueIndex) =>
        finalizeBucket(rowTotalBuckets.get(rowKey)![valueIndex], valueConfig.aggregator),
      ),
    }))

  sortRows(resultRows, config.sort)

  return {
    rowHeaders: rows.length > 0 ? rows : ['分组'],
    columns: resultColumns,
    rows: resultRows,
    totalColumns,
    columnTotals: orderedColumnEntries.flatMap(([columnKey]) => {
      const bucket = columnTotalBuckets.get(columnKey)
      return values.map((valueConfig, valueIndex) =>
        bucket ? finalizeBucket(bucket[valueIndex], valueConfig.aggregator) : null,
      )
    }),
    grandTotalValues: values.map((valueConfig, valueIndex) =>
      finalizeBucket(grandTotalBuckets[valueIndex], valueConfig.aggregator),
    ),
    totalRows: filtered.length,
    elapsedMs: Math.round((performance.now() - startedAt) * 100) / 100,
  }
}

function normalizeValues(values: ValueConfig[]): ValueConfig[] {
  if (values.length > 0) {
    return values
  }

  return [{ field: '__count__', aggregator: 'count', alias: '记录数' }]
}

function createBucket(): AggregateBucket {
  return {
    count: 0,
    numericCount: 0,
    sum: 0,
    min: null,
    max: null,
  }
}

function addValue(bucket: AggregateBucket, value: CellValue | undefined): void {
  bucket.count += 1

  if (typeof value !== 'number' || Number.isNaN(value)) {
    return
  }

  bucket.numericCount += 1
  bucket.sum += value
  bucket.min = bucket.min === null ? value : Math.min(bucket.min, value)
  bucket.max = bucket.max === null ? value : Math.max(bucket.max, value)
}

function finalizeBucket(bucket: AggregateBucket, aggregator: Aggregator): number | null {
  if (aggregator === 'count') {
    return bucket.count
  }

  if (bucket.numericCount === 0) {
    return null
  }

  if (aggregator === 'avg') {
    return bucket.sum / bucket.numericCount
  }

  if (aggregator === 'min') {
    return bucket.min ?? null
  }

  if (aggregator === 'max') {
    return bucket.max ?? null
  }

  return bucket.sum
}

function buildColumnLabel(values: string[], valueConfig: ValueConfig, showColumnValues: boolean): string {
  const alias = valueConfig.alias || `${valueConfig.field} ${valueConfig.aggregator}`
  return showColumnValues ? `${values.join(' / ')} · ${alias}` : alias
}

function sortRows(
  rows: Array<{ key: string; headerValues: string[]; values: Array<number | string | null>; totalValues: Array<number | string | null> }>,
  sort: PivotConfig['sort'],
): void {
  const direction = sort.direction === 'desc' ? -1 : 1

  rows.sort((left, right) => {
    if (sort.target === 'firstValue') {
      return compareCell(left.values[0], right.values[0]) * direction
    }

    if (sort.target === 'total') {
      return compareCell(left.totalValues[0], right.totalValues[0]) * direction
    }

    return compareGroupKeys(left.key, right.key) * direction
  })
}

function compareGroupKeys(left: string, right: string): number {
  return left.localeCompare(right, 'zh-CN', { numeric: true })
}

function compareCell(left: number | string | null, right: number | string | null): number {
  if (typeof left === 'number' && typeof right === 'number') {
    return left - right
  }

  return String(left ?? '').localeCompare(String(right ?? ''), 'zh-CN')
}

function applyFilters(row: DataRow, filters: FilterConfig[]): boolean {
  return filters.every((filter) => {
    const current = row[filter.field]

    if (filter.operator === 'notEmpty') {
      return current != null && current !== ''
    }

    if (filter.operator === 'equals') {
      return String(current ?? '') === String(filter.value ?? '')
    }

    if (filter.operator === 'contains') {
      return String(current ?? '').toLowerCase().includes(String(filter.value ?? '').toLowerCase())
    }

    if (filter.operator === 'between') {
      const lower = toFilterNumber(filter.value)
      const upper = toFilterNumber(filter.valueTo)
      if (lower === null || upper === null) {
        return true
      }

      const numeric = Number(current)
      return numeric >= lower && numeric <= upper
    }

    if (filter.operator === 'gt') {
      const bound = toFilterNumber(filter.value)
      return bound === null ? true : Number(current) > bound
    }

    if (filter.operator === 'lt') {
      const bound = toFilterNumber(filter.value)
      return bound === null ? true : Number(current) < bound
    }

    return true
  })
}

function toFilterNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null
  }

  const numeric = Number(value)
  return Number.isNaN(numeric) ? null : numeric
}
