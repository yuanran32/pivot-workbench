export type FieldType = 'string' | 'number' | 'date' | 'boolean'
export type FieldRole = 'dimension' | 'measure'
export type Aggregator = 'sum' | 'count' | 'avg' | 'min' | 'max'
export type FilterOperator = 'equals' | 'contains' | 'between' | 'gt' | 'lt' | 'notEmpty'
export type SortTarget = 'row' | 'firstValue' | 'total'
export type SortDirection = 'asc' | 'desc'
export type PivotResultTab = 'pivot' | 'chart' | 'preview' | 'performance'

export type CellValue = string | number | boolean | null
export type DataRow = Record<string, CellValue>

export interface FieldMeta {
  key: string
  label: string
  type: FieldType
  role: FieldRole
  sampleValues: CellValue[]
}

export interface ValueConfig {
  field: string
  aggregator: Aggregator
  alias?: string
}

export interface FilterConfig {
  field: string
  operator: FilterOperator
  value?: CellValue
  valueTo?: CellValue
}

export interface SortConfig {
  target: SortTarget
  direction: SortDirection
}

export interface PivotConfig {
  rows: string[]
  columns: string[]
  values: ValueConfig[]
  filters: FilterConfig[]
  sort: SortConfig
}

export interface PivotColumn {
  key: string
  label: string
  columnValues: string[]
  valueField: string
  aggregator: Aggregator
}

export interface PivotMatrixRow {
  key: string
  headerValues: string[]
  values: Array<number | string | null>
  totalValues: Array<number | string | null>
}

export interface PivotMatrixResult {
  rowHeaders: string[]
  columns: PivotColumn[]
  rows: PivotMatrixRow[]
  totalColumns: PivotColumn[]
  columnTotals: Array<number | string | null>
  grandTotalValues: Array<number | string | null>
  totalRows: number
  elapsedMs: number
}

export interface PerformanceMetrics {
  rows: number
  fields: number
  generationMs: number
  importMs: number
  computeMs: number | null
  resultGroups: number | null
  renderedRows: number | null
}

export interface ParsedDataset {
  rows: DataRow[]
  headers: string[]
  fields: FieldMeta[]
}

export type WorkerMessage =
  | { type: 'init'; datasetId: string; data: DataRow[] }
  | { type: 'compute'; datasetId: string; requestId: string; config: PivotConfig }
  | { type: 'parse'; datasetId: string; requestId: string; kind: 'csv'; text: string }
  | { type: 'parse'; datasetId: string; requestId: string; kind: 'xlsx'; buffer: ArrayBuffer }
  | { type: 'adoptParsed'; datasetId: string }

export type WorkerResponse =
  | { type: 'ready'; datasetId: string; rowCount: number }
  | { type: 'result'; datasetId: string; requestId: string; result: PivotMatrixResult }
  | { type: 'parseResult'; datasetId: string; requestId: string; parsed: ParsedDataset }
  | { type: 'error'; datasetId?: string; requestId?: string; message: string }
