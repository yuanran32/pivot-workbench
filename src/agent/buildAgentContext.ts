import type { AgentDatasetContext, AgentFieldSummary, AgentPivotSummary } from '../types/agent'
import type { CellValue, DataRow, FieldMeta, PivotConfig, PivotMatrixResult } from '../types/pivot'

const MAX_SAMPLE_ROWS = 12
const MAX_SAMPLE_VALUES = 6
const MAX_TOP_VALUES = 5
const MAX_PIVOT_ROWS = 8
export const MAX_SCAN_ROWS = 10_000

export function buildAgentContext(params: {
  datasetName: string
  rows: DataRow[]
  fields: FieldMeta[]
  currentConfig: PivotConfig
  pivotResult: PivotMatrixResult | null
}): AgentDatasetContext {
  return {
    datasetName: params.datasetName || '未命名数据集',
    rowCount: params.rows.length,
    fields: params.fields.map((field) => summarizeField(field, params.rows)),
    sampleRows: params.rows.slice(0, MAX_SAMPLE_ROWS).map((row) => compactRow(row, params.fields)),
    currentConfig: params.currentConfig,
    pivotSummary: params.pivotResult ? summarizePivotResult(params.pivotResult) : null,
  }
}

function summarizeField(field: FieldMeta, rows: DataRow[]): AgentFieldSummary {
  // 字段统计只扫前 MAX_SCAN_ROWS 行：大基准数据集全量扫描会阻塞主线程，
  // 对 LLM 决策而言采样统计已足够；rowCount 仍取全量。
  const scanLimit = Math.min(rows.length, MAX_SCAN_ROWS)
  let emptyCount = 0
  let numericCount = 0
  let sum = 0
  let min: number | undefined
  let max: number | undefined
  const distinctValues = new Set<string>()
  const topValueMap = new Map<string, number>()
  const trackTopValues = field.type !== 'number'

  for (let index = 0; index < scanLimit; index += 1) {
    const value = rows[index][field.key]
    if (value === null || value === undefined || value === '') {
      emptyCount += 1
      continue
    }

    const normalizedValue = normalizeValueForContext(value)
    distinctValues.add(normalizedValue)

    if (trackTopValues) {
      topValueMap.set(normalizedValue, (topValueMap.get(normalizedValue) ?? 0) + 1)
    }

    if (typeof value === 'number' && Number.isFinite(value)) {
      numericCount += 1
      sum += value
      min = min === undefined ? value : Math.min(min, value)
      max = max === undefined ? value : Math.max(max, value)
    }
  }

  const summary: AgentFieldSummary = {
    key: field.key,
    label: field.label,
    type: field.type,
    role: field.role,
    sampleValues: field.sampleValues.slice(0, MAX_SAMPLE_VALUES),
    emptyCount,
    distinctCount: distinctValues.size,
  }

  if (numericCount > 0) {
    summary.min = roundNumber(min ?? 0)
    summary.max = roundNumber(max ?? 0)
    summary.avg = roundNumber(sum / numericCount)
  } else {
    summary.topValues = Array.from(topValueMap.entries())
      .sort((left, right) => right[1] - left[1])
      .slice(0, MAX_TOP_VALUES)
      .map(([value, count]) => ({ value, count }))
  }

  return summary
}

function summarizePivotResult(result: PivotMatrixResult): AgentPivotSummary {
  return {
    rowHeaders: result.rowHeaders,
    columns: result.columns.slice(0, 12).map((column) => column.label),
    rowCount: result.rows.length,
    sourceRows: result.totalRows,
    elapsedMs: result.elapsedMs,
    topRows: result.rows.slice(0, MAX_PIVOT_ROWS).map((row) => ({
      headers: row.headerValues,
      values: row.values.slice(0, 12),
      totals: row.totalValues,
    })),
    grandTotalValues: result.grandTotalValues,
  }
}

function compactRow(row: DataRow, fields: FieldMeta[]): Record<string, CellValue> {
  return fields.reduce<Record<string, CellValue>>((result, field) => {
    result[field.key] = row[field.key] ?? null
    return result
  }, {})
}

function normalizeValueForContext(value: CellValue): string {
  const text = String(value)
  return text.length > 80 ? `${text.slice(0, 77)}...` : text
}

function roundNumber(value: number): number {
  return Math.round(value * 100) / 100
}
