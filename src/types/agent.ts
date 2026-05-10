import type { CellValue, FieldRole, FieldType, PivotConfig } from './pivot'

export type AgentRole = 'user' | 'assistant'

export interface AgentMessage {
  id: string
  role: AgentRole
  content: string
  createdAt: number
}

export interface AgentFieldSummary {
  key: string
  label: string
  type: FieldType
  role: FieldRole
  sampleValues: CellValue[]
  emptyCount: number
  distinctCount: number
  min?: number
  max?: number
  avg?: number
  topValues?: Array<{
    value: string
    count: number
  }>
}

export interface AgentPivotSummary {
  rowHeaders: string[]
  columns: string[]
  rowCount: number
  sourceRows: number
  elapsedMs: number
  topRows: Array<{
    headers: string[]
    values: Array<number | string | null>
    totals: Array<number | string | null>
  }>
  grandTotalValues: Array<number | string | null>
}

export interface AgentDatasetContext {
  datasetName: string
  rowCount: number
  fields: AgentFieldSummary[]
  sampleRows: Record<string, CellValue>[]
  currentConfig: PivotConfig
  pivotSummary: AgentPivotSummary | null
}

export interface AgentToolCall {
  name: 'summarizeDataset' | 'suggestPivotConfig' | 'applyPivotConfig' | 'explainPivotResult' | 'generateReport'
  status: 'suggested' | 'executed' | 'failed'
  arguments?: unknown
  result?: string
}

export interface AgentChatRequest {
  messages: AgentMessage[]
  context: AgentDatasetContext
}

export interface AgentChatResponse {
  reply: string
  plan: string[]
  toolCalls: AgentToolCall[]
  suggestedConfig: PivotConfig | null
  report: string | null
}

export interface AgentConfigValidationResult {
  valid: boolean
  config: PivotConfig | null
  errors: string[]
  warnings: string[]
}
