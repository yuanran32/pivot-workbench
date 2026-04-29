import { ref } from 'vue'
import type { PerformanceMetrics, PivotMatrixResult } from '../types/pivot'
import { generatePerformanceDataset } from '../utils/performanceData'

export function useBenchmarkMetrics() {
  const performanceMetrics = ref<PerformanceMetrics | null>(null)

  function generateBenchmarkData(rowCount: number) {
    const generationStartedAt = performance.now()
    const parsed = generatePerformanceDataset(rowCount)
    return {
      parsed,
      generationMs: performance.now() - generationStartedAt,
    }
  }

  function startMetrics(rows: number, fields: number, generationMs: number, importMs: number): void {
    performanceMetrics.value = {
      rows,
      fields,
      generationMs,
      importMs,
      computeMs: null,
      resultGroups: null,
      renderedRows: null,
    }
  }

  function updateFromResult(result: PivotMatrixResult): void {
    if (!performanceMetrics.value) {
      return
    }

    performanceMetrics.value = {
      ...performanceMetrics.value,
      computeMs: result.elapsedMs,
      resultGroups: result.rows.length,
    }
  }

  function updateRenderedRows(visibleRows: number): void {
    if (!performanceMetrics.value) {
      return
    }

    performanceMetrics.value = {
      ...performanceMetrics.value,
      renderedRows: visibleRows,
    }
  }

  function clearMetrics(): void {
    performanceMetrics.value = null
  }

  return {
    performanceMetrics,
    generateBenchmarkData,
    startMetrics,
    updateFromResult,
    updateRenderedRows,
    clearMetrics,
  }
}
