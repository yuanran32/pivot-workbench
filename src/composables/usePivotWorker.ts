import { shallowRef, ref, toRaw } from 'vue'
import type { DataRow, ParsedDataset, PivotConfig, PivotMatrixResult, WorkerResponse } from '../types/pivot'

export interface WorkerParseResult extends ParsedDataset {
  datasetId: string
}

type ParseRequest = { kind: 'csv'; text: string } | { kind: 'xlsx'; buffer: ArrayBuffer }

export function usePivotWorker() {
  const result = shallowRef<PivotMatrixResult | null>(null)
  const loading = ref(false)
  const error = ref('')
  const ready = ref(false)
  const resultComputeKey = shallowRef('')
  let currentDatasetId = ''
  let latestRequestId = ''
  let lastComputeKey = ''
  let worker: Worker | null = null
  const pendingParses = new Map<string, { resolve: (value: WorkerParseResult) => void; reject: (error: Error) => void }>()

  function ensureWorker(): Worker {
    if (!worker) {
      worker = new Worker(new URL('../workers/pivot.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const message = event.data

        if (message.type === 'parseResult') {
          const pending = pendingParses.get(message.requestId)
          pendingParses.delete(message.requestId)
          pending?.resolve({ datasetId: message.datasetId, ...message.parsed })
          return
        }

        if (message.type === 'error' && message.requestId && pendingParses.has(message.requestId)) {
          const pending = pendingParses.get(message.requestId)
          pendingParses.delete(message.requestId)
          pending?.reject(new Error(message.message))
          return
        }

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
        resultComputeKey.value = lastComputeKey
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
    resultComputeKey.value = ''
    ready.value = false
    loading.value = false
    error.value = ''
    ensureWorker().postMessage({ type: 'init', datasetId, data: cloneForWorker(data) })
  }

  function adoptParsedDataset(datasetId: string): void {
    currentDatasetId = datasetId
    latestRequestId = ''
    lastComputeKey = ''
    result.value = null
    resultComputeKey.value = ''
    ready.value = false
    loading.value = false
    error.value = ''
    ensureWorker().postMessage({ type: 'adoptParsed', datasetId })
  }

  function parseDataset(request: ParseRequest): Promise<WorkerParseResult> {
    const requestId = crypto.randomUUID()
    const stagedDatasetId = crypto.randomUUID()
    const target = ensureWorker()

    return new Promise<WorkerParseResult>((resolve, reject) => {
      pendingParses.set(requestId, { resolve, reject })

      if (request.kind === 'csv') {
        target.postMessage({ type: 'parse', datasetId: stagedDatasetId, requestId, kind: 'csv', text: request.text })
        return
      }

      target.postMessage(
        { type: 'parse', datasetId: stagedDatasetId, requestId, kind: 'xlsx', buffer: request.buffer },
        [request.buffer],
      )
    })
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
    for (const pending of pendingParses.values()) {
      pending.reject(new Error('Worker 已释放'))
    }
    pendingParses.clear()

    worker?.terminate()
    worker = null
    currentDatasetId = ''
    latestRequestId = ''
    lastComputeKey = ''
    resultComputeKey.value = ''
  }

  function isActiveResponse(datasetId: string | undefined, requestId: string | undefined): boolean {
    return (!datasetId || datasetId === currentDatasetId) && (!requestId || requestId === latestRequestId)
  }

  function isResultFor(config: PivotConfig): boolean {
    return (
      resultComputeKey.value !== '' &&
      resultComputeKey.value === `${currentDatasetId}\u0000${JSON.stringify(config)}`
    )
  }

  return {
    result,
    loading,
    error,
    ready,
    initDataset,
    adoptParsedDataset,
    parseDataset,
    compute,
    dispose,
    isResultFor,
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
