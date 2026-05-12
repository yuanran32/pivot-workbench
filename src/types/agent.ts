import type { CellValue, FieldRole, FieldType, PivotConfig } from './pivot'

export type AgentRole = 'user' | 'assistant'

export type AgentRunStatus = 'idle' | 'planning' | 'executing' | 'waiting' | 'completed' | 'failed'

export type AgentStepStatus = 'pending' | 'running' | 'success' | 'failed' | 'skipped'

export type AgentActionType =
  | 'inspectDataset'
  | 'suggestPivotConfig'
  | 'runPivot'
  | 'readPivotResult'
  | 'generateReport'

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

export interface AgentAction {
  id: string
  type: AgentActionType
  reason: string
  arguments?: unknown
  requiresConfirmation?: boolean
}

export interface AgentObservation {
  actionId: string
  ok: boolean
  summary: string
  data?: unknown
  error?: string
}

export interface AgentStep {
  id: string
  title: string
  status: AgentStepStatus
  action?: AgentAction
  observation?: AgentObservation
  startedAt?: number
  finishedAt?: number
}

export interface AgentRun {
  id: string
  goal: string
  status: AgentRunStatus
  steps: AgentStep[]
  report: string | null
  createdAt: number
  updatedAt: number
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
  goal?: string
  phase?: 'plan' | 'finalize'
  observations?: AgentObservation[]
  steps?: AgentStep[]
}

export interface AgentChatResponse {
  reply: string
  plan: string[]
  actions: AgentAction[]
  toolCalls: AgentToolCall[]
  suggestedConfig: PivotConfig | null
  report: string | null
  finalReport?: string | null
  done: boolean
}

export interface AgentConfigValidationResult {
  valid: boolean
  config: PivotConfig | null
  errors: string[]
  warnings: string[]
}
