import { shallowRef, ref } from 'vue'
import type { DataRow, PivotConfig, PivotMatrixResult, WorkerResponse } from '../types/pivot'

export function usePivotWorker() {
  const result = shallowRef<PivotMatrixResult | null>(null)
  const loading = ref(false)
  const error = ref('')
  const ready = ref(false)
  let latestRequestId = ''
  let worker: Worker | null = null

  function ensureWorker(): Worker {
    if (!worker) {
      worker = new Worker(new URL('../workers/pivot.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const message = event.data

        if (message.type === 'ready') {
          ready.value = true
          return
        }

        if (message.type === 'error') {
          if (!message.requestId || message.requestId === latestRequestId) {
            loading.value = false
            error.value = message.message
          }
          return
        }

        if (message.requestId !== latestRequestId) {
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
    result.value = null
    ready.value = false
    error.value = ''
    ensureWorker().postMessage({ type: 'init', datasetId, data: cloneForWorker(data) })
  }

  function compute(config: PivotConfig): void {
    const requestId = crypto.randomUUID()
    latestRequestId = requestId
    loading.value = true
    error.value = ''
    ensureWorker().postMessage({ type: 'compute', requestId, config: cloneForWorker(config) })
  }

  function dispose(): void {
    worker?.terminate()
    worker = null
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
  return JSON.parse(JSON.stringify(value)) as T
}
