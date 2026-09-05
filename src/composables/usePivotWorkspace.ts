import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus/es/components/message/index.mjs'
import 'element-plus/es/components/message/style/css.mjs'
import {
  clearAllCache,
  loadLatestConfig,
  loadLatestDataset,
  saveLatestConfig,
  saveLatestDataset,
} from '../db/pivotDb'
import type { PivotResultTab } from '../types/pivot'
import { parseCsv } from '../utils/csv'
import { exportPivotCsv, exportPivotXlsx, exportRawCsv, exportRawXlsx } from '../utils/export'
import { createSampleCsv } from '../utils/sampleData'
import { parseSpreadsheetFile, type ParsedSpreadsheet } from '../utils/spreadsheet'
import { useBenchmarkMetrics } from './useBenchmarkMetrics'
import { createBenchmarkConfig, normalizeConfig, normalizeConfigForFields, usePivotConfig } from './usePivotConfig'
import { usePivotDataset } from './usePivotDataset'
import { usePivotTemplates } from './usePivotTemplates'
import { usePivotWorker } from './usePivotWorker'

export function usePivotWorkspace() {
  const activeResultTab = ref<PivotResultTab>('pivot')
  const {
    rawRows,
    fields,
    datasetId,
    datasetName,
    datasetSummary,
    setParsedDataset,
    restoreDataset,
    clearDataset,
  } = usePivotDataset()
  const {
    pivotConfig,
    createDefaultConfig,
    setConfig,
    resetDefault,
    resetEmpty,
    addRowField,
    addColumnField,
    addValueField,
    dropField,
    removeField,
    moveField,
    reorderField,
    updateValue,
    addFilter,
    updateFilter,
    removeFilter,
    updateSort,
  } = usePivotConfig(fields)
  const {
    templateName,
    selectedTemplateId,
    templates,
    loadTemplateList,
    saveCurrentTemplate,
    getSelectedTemplateConfig,
    deleteSelectedTemplate,
    deleteTemplateById,
    renameTemplateById,
    clearTemplateState,
  } = usePivotTemplates(pivotConfig)
  const {
    performanceMetrics,
    generateBenchmarkData,
    startMetrics,
    updateFromResult,
    updateRenderedRows,
    clearMetrics,
  } = useBenchmarkMetrics()
  const { result: pivotResult, loading, error: workerError, initDataset, adoptParsedDataset, parseDataset, compute, dispose, isResultFor } = usePivotWorker()
  let saveTimer: ReturnType<typeof setTimeout> | undefined
  let computeTimer: ReturnType<typeof setTimeout> | undefined

  onMounted(async () => {
    try {
      await loadTemplateList()
      const cachedDataset = await loadLatestDataset()
      if (!cachedDataset) {
        return
      }

      cancelPendingCompute()
      restoreDataset(cachedDataset)
      setConfig((await loadLatestConfig(cachedDataset.id)) ?? createDefaultConfig())
      clearMetrics()
      initDataset(cachedDataset.id, cachedDataset.rows)
    } catch {
      workerError.value = '本地缓存恢复失败，可以重新导入 CSV。'
    }
  })

  onBeforeUnmount(() => {
    if (saveTimer) {
      clearTimeout(saveTimer)
    }

    cancelPendingCompute()
    dispose()
  })

  watch(
    pivotConfig,
    () => {
      queueCompute()
      queueSaveConfig()
    },
    { deep: true },
  )

  watch(pivotResult, (result) => {
    if (!result) {
      return
    }

    updateFromResult(result)
  })

  async function handleFileChange(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''

    if (!file) {
      return
    }

    const text = await file.text()
    await applyDataset(file.name, text)
  }

  async function handleExcelFileChange(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''

    if (!file) {
      return
    }

    let parsed: ParsedSpreadsheet
    let workerDatasetId: string | undefined
    try {
      const workerResult = await parseDataset({ kind: 'xlsx', buffer: await file.arrayBuffer() })
      parsed = workerResult
      workerDatasetId = workerResult.datasetId
    } catch {
      parsed = await parseSpreadsheetFile(file)
    }

    await applyParsedDataset(file.name, parsed, workerDatasetId)
  }

  async function loadSample(): Promise<void> {
    await applyDataset('sample-sales.csv', createSampleCsv())
  }

  async function applyDataset(name: string, csvText: string): Promise<void> {
    let parsed: ParsedSpreadsheet
    let workerDatasetId: string | undefined
    try {
      const workerResult = await parseDataset({ kind: 'csv', text: csvText })
      parsed = workerResult
      workerDatasetId = workerResult.datasetId
    } catch {
      parsed = parseCsv(csvText)
    }

    await applyParsedDataset(name, parsed, workerDatasetId)
  }

  async function applyParsedDataset(name: string, parsed: ParsedSpreadsheet, workerDatasetId?: string): Promise<void> {
    cancelPendingCompute()
    setParsedDataset(name, parsed)
    resetDefault()
    clearMetrics()

    if (workerDatasetId) {
      adoptParsedDataset(workerDatasetId)
    } else {
      initDataset(datasetId.value, parsed.rows)
    }

    await saveLatestDataset({
      id: datasetId.value,
      name,
      rows: parsed.rows,
      fields: fields.value,
      importedAt: Date.now(),
    })
    await saveLatestConfig(datasetId.value, pivotConfig.value)
  }

  async function applyBenchmarkDataset(name: string, parsed: ParsedSpreadsheet, generationMs: number): Promise<void> {
    cancelPendingCompute()
    const importStartedAt = performance.now()
    setParsedDataset(name, parsed)
    setConfig(createBenchmarkConfig())
    initDataset(datasetId.value, parsed.rows)
    queueCompute()
    activeResultTab.value = 'performance'
    startMetrics(parsed.rows.length, parsed.headers.length, generationMs, performance.now() - importStartedAt)
  }

  async function generateBenchmark(rowCount: number): Promise<void> {
    const { parsed, generationMs } = generateBenchmarkData(rowCount)
    await applyBenchmarkDataset(`benchmark-${rowCount}.csv`, parsed, generationMs)
  }

  function queueCompute(): void {
    if (rawRows.value.length === 0) {
      return
    }

    if (computeTimer) {
      clearTimeout(computeTimer)
    }

    computeTimer = setTimeout(() => {
      computeTimer = undefined
      compute(pivotConfig.value)
    }, 200)
  }

  function cancelPendingCompute(): void {
    if (computeTimer) {
      clearTimeout(computeTimer)
      computeTimer = undefined
    }
  }

  function queueSaveConfig(): void {
    if (!datasetId.value) {
      return
    }

    if (saveTimer) {
      clearTimeout(saveTimer)
    }

    saveTimer = setTimeout(() => {
      void saveLatestConfig(datasetId.value, pivotConfig.value)
    }, 300)
  }

  function handleExportPivot(): void {
    if (pivotResult.value) {
      exportPivotCsv(pivotResult.value)
    }
  }

  async function handleExportPivotXlsx(): Promise<void> {
    if (pivotResult.value) {
      await exportPivotXlsx(pivotResult.value)
    }
  }

  function handleExportRaw(): void {
    exportRawCsv(rawRows.value)
  }

  async function handleExportRawXlsx(): Promise<void> {
    await exportRawXlsx(rawRows.value)
  }

  async function handleSaveTemplate(): Promise<void> {
    await saveCurrentTemplate(rawRows.value.length > 0)
  }

  function handleApplyTemplate(): void {
    const config = getSelectedTemplateConfig()
    if (!config) {
      return
    }

    if (fields.value.length === 0) {
      ElMessage.warning('请先导入数据，再应用模板')
      return
    }

    const { config: normalized, skippedCount } = normalizeConfigForFields(config, fields.value)
    setConfig(normalized)

    if (skippedCount > 0) {
      ElMessage.warning(`模板已应用；${skippedCount} 个字段在当前数据集中不存在，已跳过。`)
    }
  }

  async function handleDeleteTemplate(): Promise<void> {
    await deleteSelectedTemplate()
  }

  async function handleDeleteTemplateById(id: string): Promise<void> {
    await deleteTemplateById(id)
  }

  async function handleRenameTemplate(id: string, name: string): Promise<void> {
    await renameTemplateById(id, name)
  }

  async function handleClearCache(): Promise<void> {
    if (!window.confirm('清空本地缓存后，刷新恢复的数据和模板都会删除。确认继续？')) {
      return
    }

    await clearAllCache()
    clearDataset()
    resetEmpty()
    pivotResult.value = null
    clearTemplateState()
    clearMetrics()
  }

  function applyAgentConfig(config: Parameters<typeof normalizeConfig>[0]): void {
    setConfig(normalizeConfig(config))
    activeResultTab.value = 'pivot'
  }

  return {
    activeResultTab,
    rawRows,
    fields,
    datasetId,
    datasetName,
    datasetSummary,
    pivotConfig,
    templateName,
    selectedTemplateId,
    templates,
    pivotResult,
    loading,
    workerError,
    performanceMetrics,
    addRowField,
    addColumnField,
    addValueField,
    dropField,
    removeField,
    moveField,
    reorderField,
    updateValue,
    addFilter,
    updateFilter,
    removeFilter,
    updateSort,
    updateRenderedRows,
    handleFileChange,
    handleExcelFileChange,
    loadSample,
    handleExportPivot,
    handleExportPivotXlsx,
    handleExportRaw,
    handleExportRawXlsx,
    handleSaveTemplate,
    handleApplyTemplate,
    handleDeleteTemplate,
    handleDeleteTemplateById,
    handleRenameTemplate,
    handleClearCache,
    generateBenchmark,
    applyAgentConfig,
    isResultFor,
  }
}
