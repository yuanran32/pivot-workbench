import type { DataRow, WorkerMessage, WorkerResponse } from '../types/pivot'
import { computePivot } from '../utils/pivotEngine'

let datasetId = ''
let dataset: DataRow[] = []

self.onmessage = (event: MessageEvent<WorkerMessage>) => {
  const message = event.data

  try {
    if (message.type === 'init') {
      datasetId = message.datasetId
      dataset = message.data
      post({ type: 'ready', datasetId, rowCount: dataset.length })
      return
    }

    if (message.type === 'compute') {
      const result = computePivot(dataset, message.config)
      post({ type: 'result', requestId: message.requestId, result })
    }
  } catch (error) {
    post({
      type: 'error',
      requestId: message.type === 'compute' ? message.requestId : undefined,
      message: error instanceof Error ? error.message : 'Worker 计算失败',
    })
  }
}

function post(response: WorkerResponse): void {
  self.postMessage(response)
}
