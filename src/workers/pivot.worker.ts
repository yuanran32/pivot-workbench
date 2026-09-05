import type { DataRow, FieldMeta, WorkerMessage, WorkerResponse } from '../types/pivot'
import { inferFields } from '../utils/fields'
import { computePivot } from '../utils/pivotEngine'
import { parseCsv } from '../utils/csv'
import { parseWorkbook } from '../utils/spreadsheet'

let datasetId = ''
let dataset: DataRow[] = []
let stagedDataset: { datasetId: string; rows: DataRow[]; headers: string[]; fields: FieldMeta[] } | null = null

self.onmessage = (event: MessageEvent<WorkerMessage>) => {
  const message = event.data

  try {
    if (message.type === 'init') {
      datasetId = message.datasetId
      dataset = message.data
      post({ type: 'ready', datasetId, rowCount: dataset.length })
      return
    }

    if (message.type === 'parse') {
      parse(message).catch((error: unknown) => {
        post({
          type: 'error',
          datasetId: message.datasetId,
          requestId: message.requestId,
          message: error instanceof Error ? error.message : '文件解析失败',
        })
      })
      return
    }

    if (message.type === 'adoptParsed') {
      if (!stagedDataset || stagedDataset.datasetId !== message.datasetId) {
        post({
          type: 'error',
          datasetId: message.datasetId,
          message: '解析数据已失效，请重新导入文件',
        })
        return
      }

      datasetId = stagedDataset.datasetId
      dataset = stagedDataset.rows
      stagedDataset = null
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
      datasetId: 'datasetId' in message ? message.datasetId : datasetId,
      requestId: message.type === 'compute' || message.type === 'parse' ? message.requestId : undefined,
      message: error instanceof Error ? error.message : 'Worker 计算失败',
    })
  }
}

async function parse(message: Extract<WorkerMessage, { type: 'parse' }>): Promise<void> {
  const parsed = message.kind === 'csv' ? parseCsv(message.text) : await parseWorkbook(message.buffer)
  const fields = inferFields(parsed.rows, parsed.headers)

  stagedDataset = {
    datasetId: message.datasetId,
    rows: parsed.rows,
    headers: parsed.headers,
    fields,
  }

  post({
    type: 'parseResult',
    datasetId: message.datasetId,
    requestId: message.requestId,
    parsed: { rows: parsed.rows, headers: parsed.headers, fields },
  })
}

function post(response: WorkerResponse): void {
  self.postMessage(response)
}
