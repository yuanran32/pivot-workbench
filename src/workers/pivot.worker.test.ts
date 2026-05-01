import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WorkerMessage, WorkerResponse } from '../types/pivot'

interface WorkerSelfMock {
  onmessage?: (event: MessageEvent<WorkerMessage>) => void
  postMessage: ReturnType<typeof vi.fn<(response: WorkerResponse) => void>>
}

async function loadWorkerWithMockedSelf(): Promise<WorkerSelfMock> {
  const workerSelf: WorkerSelfMock = {
    postMessage: vi.fn(),
  }
  vi.stubGlobal('self', workerSelf)
  await import('./pivot.worker')
  return workerSelf
}

function messageEvent(data: WorkerMessage): MessageEvent<WorkerMessage> {
  return { data } as unknown as MessageEvent<WorkerMessage>
}

describe('pivot.worker', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('stores the dataset and posts a ready response', async () => {
    const workerSelf = await loadWorkerWithMockedSelf()

    workerSelf.onmessage?.(
      messageEvent({
        type: 'init',
        datasetId: 'dataset-1',
        data: [{ region: '华东', channel: '线上', sales: 100 }],
      }),
    )

    expect(workerSelf.postMessage).toHaveBeenCalledWith({
      type: 'ready',
      datasetId: 'dataset-1',
      rowCount: 1,
    })
  })

  it('computes a pivot result using the initialized dataset', async () => {
    const workerSelf = await loadWorkerWithMockedSelf()

    workerSelf.onmessage?.(
      messageEvent({
        type: 'init',
        datasetId: 'dataset-1',
        data: [
          { region: '华东', channel: '线上', sales: 100 },
          { region: '华东', channel: '门店', sales: 50 },
        ],
      }),
    )
    workerSelf.onmessage?.(
      messageEvent({
        type: 'compute',
        datasetId: 'dataset-1',
        requestId: 'request-1',
        config: {
          rows: ['region'],
          columns: ['channel'],
          values: [{ field: 'sales', aggregator: 'sum' }],
          filters: [],
          sort: { target: 'row', direction: 'asc' },
        },
      }),
    )

    expect(workerSelf.postMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: 'result',
        datasetId: 'dataset-1',
        requestId: 'request-1',
        result: expect.objectContaining({
          totalRows: 2,
          grandTotalValues: [150],
        }),
      }),
    )
  })

  it('rejects compute requests for a stale dataset', async () => {
    const workerSelf = await loadWorkerWithMockedSelf()

    workerSelf.onmessage?.(
      messageEvent({
        type: 'init',
        datasetId: 'dataset-1',
        data: [{ region: '华东', channel: '线上', sales: 100 }],
      }),
    )
    workerSelf.onmessage?.(
      messageEvent({
        type: 'compute',
        datasetId: 'dataset-2',
        requestId: 'request-1',
        config: {
          rows: ['region'],
          columns: [],
          values: [{ field: 'sales', aggregator: 'sum' }],
          filters: [],
          sort: { target: 'row', direction: 'asc' },
        },
      }),
    )

    expect(workerSelf.postMessage).toHaveBeenLastCalledWith({
      type: 'error',
      datasetId: 'dataset-2',
      requestId: 'request-1',
      message: '数据集已切换，本次计算结果已丢弃',
    })
  })

  it('posts an error response when computation fails', async () => {
    const workerSelf = await loadWorkerWithMockedSelf()

    workerSelf.onmessage?.(
      messageEvent({
        type: 'compute',
        datasetId: '',
        requestId: 'request-1',
        config: {
          rows: [],
          columns: [],
          values: [],
          filters: [],
          sort: undefined,
        },
      } as unknown as WorkerMessage),
    )

    expect(workerSelf.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'error',
        datasetId: '',
        requestId: 'request-1',
      }),
    )
  })
})
