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
      if (message.datasetId !== datasetId) {
        post({
          type: 'error',
          datasetId: message.datasetId,
          requestId: message.requestId,
          message: '数据集已切换，本次计算结果已丢弃',
        })
        return
      }

      const result = computePivot(dataset, message.config)
      post({ type: 'result', datasetId, requestId: message.requestId, result })
    }
  } catch (error) {
    post({
      type: 'error',
      datasetId: message.type === 'compute' ? message.datasetId : datasetId,
      requestId: message.type === 'compute' ? message.requestId : undefined,
      message: error instanceof Error ? error.message : 'Worker 计算失败',
    })
  }
}

function post(response: WorkerResponse): void {
  self.postMessage(response)
}
