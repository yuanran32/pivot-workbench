import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { usePivotWorker } from './usePivotWorker'
import type { PivotConfig, PivotMatrixResult, WorkerResponse } from '../types/pivot'

const pivotConfig: PivotConfig = {
  rows: ['region'],
  columns: ['channel'],
  values: [{ field: 'sales', aggregator: 'sum' }],
  filters: [],
  sort: { target: 'row', direction: 'asc' },
}

function createResult(totalRows: number): PivotMatrixResult {
  return {
    rowHeaders: ['region'],
    columns: [],
    rows: [],
    totalColumns: [],
    columnTotals: [],
    grandTotalValues: [],
    totalRows,
    elapsedMs: 1,
  }
}

class MockWorker {
  static instances: MockWorker[] = []

  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null = null
  messages: unknown[] = []
  terminated = false

  constructor() {
    MockWorker.instances.push(this)
  }

  postMessage(...args: unknown[]): void {
    this.messages.push(args[0])
  }

  terminate(): void {
    this.terminated = true
  }

  emit(message: WorkerResponse): void {
    this.onmessage?.({ data: message } as MessageEvent<WorkerResponse>)
  }
}

describe('usePivotWorker', () => {
  beforeEach(() => {
    MockWorker.instances = []
    let requestIndex = 0
    vi.stubGlobal('Worker', MockWorker)
    vi.stubGlobal('crypto', {
      randomUUID: vi.fn(() => `request-${(requestIndex += 1)}`),
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('initializes the worker dataset and marks it ready', () => {
    const workerState = usePivotWorker()

    workerState.initDataset('dataset-1', [{ region: '华东', channel: '线上', sales: 100 }])

    const worker = MockWorker.instances[0]
    expect(worker.messages[0]).toEqual({
      type: 'init',
      datasetId: 'dataset-1',
      data: [{ region: '华东', channel: '线上', sales: 100 }],
    })

    worker.emit({ type: 'ready', datasetId: 'dataset-1', rowCount: 1 })

    expect(workerState.ready.value).toBe(true)
    expect(workerState.error.value).toBe('')
  })

  it('ignores ready messages from a previous dataset', () => {
    const workerState = usePivotWorker()

    workerState.initDataset('dataset-1', [])
    workerState.initDataset('dataset-2', [])

    const worker = MockWorker.instances[0]
    worker.emit({ type: 'ready', datasetId: 'dataset-1', rowCount: 0 })
    expect(workerState.ready.value).toBe(false)

    worker.emit({ type: 'ready', datasetId: 'dataset-2', rowCount: 0 })
    expect(workerState.ready.value).toBe(true)
  })

  it('keeps only the latest compute result when responses arrive out of order', () => {
    const workerState = usePivotWorker()
    workerState.initDataset('dataset-1', [])
    workerState.compute(pivotConfig)
    workerState.compute({ ...pivotConfig, sort: { target: 'total', direction: 'desc' } })

    const worker = MockWorker.instances[0]
    expect(worker.messages.slice(1)).toEqual([
      { type: 'compute', datasetId: 'dataset-1', requestId: 'request-1', config: pivotConfig },
      {
        type: 'compute',
        datasetId: 'dataset-1',
        requestId: 'request-2',
        config: { ...pivotConfig, sort: { target: 'total', direction: 'desc' } },
      },
    ])

    worker.emit({ type: 'result', datasetId: 'dataset-1', requestId: 'request-1', result: createResult(1) })
    expect(workerState.result.value).toBeNull()
    expect(workerState.loading.value).toBe(true)

    worker.emit({ type: 'result', datasetId: 'dataset-1', requestId: 'request-2', result: createResult(2) })
    expect(workerState.result.value?.totalRows).toBe(2)
    expect(workerState.loading.value).toBe(false)
  })

  it('skips duplicate compute requests for the same dataset and config', () => {
    const workerState = usePivotWorker()
    workerState.initDataset('dataset-1', [])
    workerState.compute(pivotConfig)
    workerState.compute({ ...pivotConfig })

    expect(MockWorker.instances[0].messages.filter((message) => (message as { type: string }).type === 'compute')).toHaveLength(1)

    workerState.compute({ ...pivotConfig, sort: { target: 'total', direction: 'desc' } })
    expect(MockWorker.instances[0].messages.filter((message) => (message as { type: string }).type === 'compute')).toHaveLength(2)
  })

  it('allows recomputing the same config after a failed request', () => {
    const workerState = usePivotWorker()
    workerState.initDataset('dataset-1', [])
    workerState.compute(pivotConfig)

    const worker = MockWorker.instances[0]
    worker.emit({ type: 'error', datasetId: 'dataset-1', requestId: 'request-1', message: 'boom' })
    expect(workerState.error.value).toBe('boom')

    workerState.compute(pivotConfig)
    expect(worker.messages.filter((message) => (message as { type: string }).type === 'compute')).toHaveLength(2)
  })

  it('accepts reactive configs when posting compute requests', () => {
    const workerState = usePivotWorker()
    const reactiveConfig = reactive(pivotConfig)

    workerState.initDataset('dataset-1', [])
    workerState.compute(reactiveConfig)

    const worker = MockWorker.instances[0]
    expect(worker.messages[1]).toEqual({
      type: 'compute',
      datasetId: 'dataset-1',
      requestId: 'request-1',
      config: pivotConfig,
    })
  })

  it('ignores results from a previous dataset', () => {
    const workerState = usePivotWorker()
    workerState.initDataset('dataset-1', [])
    workerState.compute(pivotConfig)
    workerState.initDataset('dataset-2', [])
    workerState.compute(pivotConfig)

    const worker = MockWorker.instances[0]
    worker.emit({ type: 'result', datasetId: 'dataset-1', requestId: 'request-1', result: createResult(1) })
    expect(workerState.result.value).toBeNull()
    expect(workerState.loading.value).toBe(true)

    worker.emit({ type: 'result', datasetId: 'dataset-2', requestId: 'request-2', result: createResult(2) })
    expect(workerState.result.value?.totalRows).toBe(2)
    expect(workerState.loading.value).toBe(false)
  })

  it('clears loading only for the active request error', () => {
    const workerState = usePivotWorker()
    workerState.initDataset('dataset-1', [])
    workerState.compute(pivotConfig)
    workerState.compute({ ...pivotConfig, sort: { target: 'total', direction: 'desc' } })

    const worker = MockWorker.instances[0]
    worker.emit({ type: 'error', datasetId: 'dataset-1', requestId: 'request-1', message: 'stale failure' })
    expect(workerState.error.value).toBe('')
    expect(workerState.loading.value).toBe(true)

    worker.emit({ type: 'error', datasetId: 'dataset-1', requestId: 'request-2', message: 'active failure' })
    expect(workerState.error.value).toBe('active failure')
    expect(workerState.loading.value).toBe(false)
  })

  it('terminates the worker on dispose', () => {
    const workerState = usePivotWorker()
    workerState.initDataset('dataset-1', [])

    const worker = MockWorker.instances[0]
    workerState.dispose()

    expect(worker.terminated).toBe(true)
  })

  it('parses a csv in the worker and adopts the staged dataset', async () => {
    const workerState = usePivotWorker()
    const parsePromise = workerState.parseDataset({ kind: 'csv', text: 'region,sales\nEast,100\n' })

    const worker = MockWorker.instances[0]
    const parseMessage = worker.messages[0] as {
      type: string
      datasetId: string
      requestId: string
      kind: string
      text: string
    }
    expect(parseMessage.type).toBe('parse')
    expect(parseMessage.kind).toBe('csv')
    expect(parseMessage.text).toBe('region,sales\nEast,100\n')

    worker.emit({
      type: 'parseResult',
      datasetId: parseMessage.datasetId,
      requestId: parseMessage.requestId,
      parsed: { rows: [{ region: 'East', sales: 100 }], headers: ['region', 'sales'], fields: [] },
    })

    const parsed = await parsePromise
    expect(parsed.datasetId).toBe(parseMessage.datasetId)
    expect(parsed.rows).toEqual([{ region: 'East', sales: 100 }])

    workerState.adoptParsedDataset(parsed.datasetId)
    expect(worker.messages[1]).toEqual({ type: 'adoptParsed', datasetId: parsed.datasetId })

    worker.emit({ type: 'ready', datasetId: parsed.datasetId, rowCount: 1 })
    expect(workerState.ready.value).toBe(true)
  })

  it('rejects the pending parse when the worker reports an error', async () => {
    const workerState = usePivotWorker()
    const parsePromise = workerState.parseDataset({ kind: 'csv', text: 'broken' })

    const worker = MockWorker.instances[0]
    const parseMessage = worker.messages[0] as { requestId: string }

    worker.emit({ type: 'error', requestId: parseMessage.requestId, message: '解析失败' })

    await expect(parsePromise).rejects.toThrow('解析失败')
  })
})
