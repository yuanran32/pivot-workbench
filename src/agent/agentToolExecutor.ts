import { watch, type Ref } from 'vue'
import { buildAgentContext } from './buildAgentContext'
import { validateAgentConfig } from './validateAgentConfig'
import type { AgentAction, AgentObservation, AgentPivotSummary } from '../types/agent'
import type { DataRow, FieldMeta, PivotConfig, PivotMatrixResult } from '../types/pivot'

const TOOL_TIMEOUT_MS = 8_000
const MAX_PIVOT_ROWS = 8

export interface AgentToolRuntime {
  datasetName: Ref<string>
  rows: Ref<DataRow[]>
  fields: Ref<FieldMeta[]>
  pivotConfig: Ref<PivotConfig>
  pivotResult: Ref<PivotMatrixResult | null>
  isResultFor: (config: PivotConfig) => boolean
  applyConfig: (config: PivotConfig) => void
}

const CANCELLED_MESSAGE = '分析已终止'

export async function executeAgentAction(
  action: AgentAction,
  runtime: AgentToolRuntime,
  signal?: AbortSignal,
): Promise<AgentObservation> {
  if (signal?.aborted) {
    return failedObservation(action, CANCELLED_MESSAGE)
  }

  try {
    switch (action.type) {
      case 'inspectDataset':
        return inspectDataset(action, runtime)
      case 'suggestPivotConfig':
        return suggestPivotConfig(action, runtime)
      case 'runPivot':
        return await runPivot(action, runtime, signal)
      case 'readPivotResult':
        return readPivotResult(action, runtime)
      case 'generateReport':
        return {
          actionId: action.id,
          ok: true,
          summary: 'Report generation is handled by the Agent finalization step.',
        }
      default:
        return failedObservation(action, `Unsupported action type: ${String(action.type)}`)
    }
  } catch (error) {
    if (signal?.aborted) {
      return failedObservation(action, CANCELLED_MESSAGE)
    }

    return failedObservation(action, error instanceof Error ? error.message : String(error))
  }
}

function inspectDataset(action: AgentAction, runtime: AgentToolRuntime): AgentObservation {
  const context = buildAgentContext({
    datasetName: runtime.datasetName.value,
    rows: runtime.rows.value,
    fields: runtime.fields.value,
    currentConfig: runtime.pivotConfig.value,
    pivotResult: runtime.pivotResult.value,
  })

  return {
    actionId: action.id,
    ok: true,
    summary: `Dataset "${context.datasetName}" has ${context.rowCount} rows and ${context.fields.length} fields.`,
    data: {
      rowCount: context.rowCount,
      fieldCount: context.fields.length,
      fields: context.fields,
    },
  }
}

function suggestPivotConfig(action: AgentAction, runtime: AgentToolRuntime): AgentObservation {
  const config = getConfigArgument(action)
  if (!config) {
    return failedObservation(action, 'Missing config argument.')
  }

  const validation = validateAgentConfig(config, runtime.fields.value)
  if (!validation.valid || !validation.config) {
    return failedObservation(action, validation.errors.join('; ') || 'Pivot config validation failed.')
  }

  return {
    actionId: action.id,
    ok: true,
    summary: buildConfigSummary(validation.config, validation.warnings),
    data: {
      config: validation.config,
      warnings: validation.warnings,
    },
  }
}

async function runPivot(
  action: AgentAction,
  runtime: AgentToolRuntime,
  signal?: AbortSignal,
): Promise<AgentObservation> {
  const config = getConfigArgument(action)
  if (!config) {
    return failedObservation(action, 'Missing config argument.')
  }

  const validation = validateAgentConfig(config, runtime.fields.value)
  if (!validation.valid || !validation.config) {
    return failedObservation(action, validation.errors.join('; ') || 'Pivot config validation failed.')
  }

  if (runtime.isResultFor(validation.config) && runtime.pivotResult.value) {
    const summary = summarizePivotResult(runtime.pivotResult.value)
    return {
      actionId: action.id,
      ok: true,
      summary: buildPivotSummaryText(summary, validation.warnings),
      data: {
        config: validation.config,
        warnings: validation.warnings,
        pivotSummary: summary,
      },
    }
  }

  runtime.applyConfig(validation.config)
  const result = await waitForPivotResult(runtime, validation.config, signal)
  const summary = summarizePivotResult(result)

  return {
    actionId: action.id,
    ok: true,
    summary: buildPivotSummaryText(summary, validation.warnings),
    data: {
      config: validation.config,
      warnings: validation.warnings,
      pivotSummary: summary,
    },
  }
}

function readPivotResult(action: AgentAction, runtime: AgentToolRuntime): AgentObservation {
  const result = runtime.pivotResult.value
  if (!result) {
    return failedObservation(action, 'No pivot result is available.')
  }

  const maxRows = getMaxRowsArgument(action)
  const summary = summarizePivotResult(result, maxRows)
  return {
    actionId: action.id,
    ok: true,
    summary: buildPivotSummaryText(summary),
    data: summary,
  }
}

function getConfigArgument(action: AgentAction): unknown {
  const args = action.arguments
  if (isRecord(args) && 'config' in args) {
    return args.config
  }

  return args
}

function getMaxRowsArgument(action: AgentAction): number | undefined {
  const args = action.arguments
  if (!isRecord(args) || typeof args.maxRows !== 'number') {
    return undefined
  }

  return Math.max(1, Math.min(20, Math.trunc(args.maxRows)))
}

function waitForPivotResult(
  runtime: AgentToolRuntime,
  config: PivotConfig,
  signal?: AbortSignal,
): Promise<PivotMatrixResult> {
  if (signal?.aborted) {
    return Promise.reject(new Error(CANCELLED_MESSAGE))
  }

  const existing = runtime.pivotResult.value
  if (existing && runtime.isResultFor(config)) {
    return Promise.resolve(existing)
  }

  return new Promise((resolve, reject) => {
    let settled = false
    const timeout = setTimeout(() => {
      if (settled) {
        return
      }

      cleanup()
      reject(new Error('Timed out waiting for pivot calculation.'))
    }, TOOL_TIMEOUT_MS)
    const stopWatch = watch(
      () => [runtime.pivotResult.value, runtime.isResultFor(config)] as const,
      ([result, matches]) => {
        if (settled || !result || !matches) {
          return
        }

        cleanup()
        resolve(result)
      },
      { flush: 'post' },
    )
    const onAbort = () => {
      if (settled) {
        return
      }

      cleanup()
      reject(new Error(CANCELLED_MESSAGE))
    }

    function cleanup(): void {
      settled = true
      clearTimeout(timeout)
      stopWatch()
      signal?.removeEventListener('abort', onAbort)
    }

    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function summarizePivotResult(result: PivotMatrixResult, maxRows = MAX_PIVOT_ROWS): AgentPivotSummary {
  return {
    rowHeaders: result.rowHeaders,
    columns: result.columns.slice(0, 12).map((column) => column.label),
    rowCount: result.rows.length,
    sourceRows: result.totalRows,
    elapsedMs: result.elapsedMs,
    topRows: result.rows.slice(0, maxRows).map((row) => ({
      headers: row.headerValues,
      values: row.values.slice(0, 12),
      totals: row.totalValues,
    })),
    grandTotalValues: result.grandTotalValues,
  }
}

function buildConfigSummary(config: PivotConfig, warnings: string[] = []): string {
  const rows = config.rows.length > 0 ? config.rows.join(', ') : 'none'
  const columns = config.columns.length > 0 ? config.columns.join(', ') : 'none'
  const values = config.values.map((value) => `${value.field} ${value.aggregator}`).join(', ') || 'none'
  const warningText = warnings.length > 0 ? ` Warnings: ${warnings.join('; ')}` : ''
  return `Validated pivot config. Rows: ${rows}. Columns: ${columns}. Values: ${values}.${warningText}`
}

function buildPivotSummaryText(summary: AgentPivotSummary, warnings: string[] = []): string {
  const topRow = summary.topRows[0]
  const topText = topRow
    ? ` Top row: ${topRow.headers.join(' / ') || 'total'} = ${topRow.totals.join(', ')}.`
    : ''
  const totalText = summary.grandTotalValues.length > 0 ? ` Grand total: ${summary.grandTotalValues.join(', ')}.` : ''
  const warningText = warnings.length > 0 ? ` Warnings: ${warnings.join('; ')}` : ''
  return `Pivot completed with ${summary.rowCount} groups from ${summary.sourceRows} source rows.${topText}${totalText}${warningText}`
}

function failedObservation(action: AgentAction, error: string): AgentObservation {
  return {
    actionId: action.id,
    ok: false,
    summary: error,
    error,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
