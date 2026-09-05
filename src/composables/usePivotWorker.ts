import { shallowRef, ref, toRaw } from 'vue'
import type { DataRow, PivotConfig, PivotMatrixResult, WorkerResponse } from '../types/pivot'

export function usePivotWorker() {
  const result = shallowRef<PivotMatrixResult | null>(null)
  const loading = ref(false)
  const error = ref('')
  const ready = ref(false)
  let currentDatasetId = ''
  let latestRequestId = ''
  let lastComputeKey = ''
  let worker: Worker | null = null

  function ensureWorker(): Worker {
    if (!worker) {
      worker = new Worker(new URL('../workers/pivot.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const message = event.data

        if (message.type === 'ready') {
          if (message.datasetId !== currentDatasetId) {
            return
          }

          ready.value = true
          return
        }

        if (message.type === 'error') {
          if (isActiveResponse(message.datasetId, message.requestId)) {
            loading.value = false
            error.value = message.message
            lastComputeKey = ''
          }
          return
        }

        if (!isActiveResponse(message.datasetId, message.requestId)) {
          return
        }

        result.value = message.result
        loading.value = false
        error.value = ''
      }
    }

    return worker
  }

  function initDataset(datasetId: string, data: DataRow[]): void {
    currentDatasetId = datasetId
    latestRequestId = ''
    lastComputeKey = ''
    result.value = null
    ready.value = false
    loading.value = false
    error.value = ''
    ensureWorker().postMessage({ type: 'init', datasetId, data: cloneForWorker(data) })
  }

  function compute(config: PivotConfig): void {
    if (!currentDatasetId) {
      return
    }

    const computeKey = `${currentDatasetId}\u0000${JSON.stringify(config)}`
    if (computeKey === lastComputeKey) {
      return
    }
    lastComputeKey = computeKey

    const requestId = crypto.randomUUID()
    latestRequestId = requestId
    loading.value = true
    error.value = ''
    ensureWorker().postMessage({
      type: 'compute',
      datasetId: currentDatasetId,
      requestId,
      config: cloneForWorker(config),
    })
  }

  function dispose(): void {
    worker?.terminate()
    worker = null
    currentDatasetId = ''
    latestRequestId = ''
    lastComputeKey = ''
  }

  function isActiveResponse(datasetId: string | undefined, requestId: string | undefined): boolean {
    return (!datasetId || datasetId === currentDatasetId) && (!requestId || requestId === latestRequestId)
  }

  return {
    result,
    loading,
    error,
    ready,
    initDataset,
    compute,
    dispose,
  }
}

function cloneForWorker<T>(value: T): T {
  const rawValue = toRaw(value)

  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(rawValue)
    } catch {
      return JSON.parse(JSON.stringify(rawValue)) as T
    }
  }

  return JSON.parse(JSON.stringify(rawValue)) as T
}
