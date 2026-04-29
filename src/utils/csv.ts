import type { CellValue, DataRow } from '../types/pivot'
import { normalizeCellValue } from './cells'
import { normalizeHeaders } from './headers'

export interface ParsedCsv {
  rows: DataRow[]
  headers: string[]
}

export function parseCsv(text: string): ParsedCsv {
  const records = parseRecords(text.replace(/^\uFEFF/, ''))
  if (records.length === 0) {
    return { rows: [], headers: [] }
  }

  const headers = normalizeHeaders(records[0])
  const rows = records
    .slice(1)
    .filter((record) => record.some((cell) => cell.trim() !== ''))
    .map((record) => {
      const row: DataRow = {}
      headers.forEach((header, index) => {
        row[header] = parseCell(record[index] ?? '', header)
      })
      return row
    })

  return { rows, headers }
}

function parseRecords(text: string): string[][] {
  const records: string[][] = []
  let record: string[] = []
  let cell = ''
  let inQuotes = false

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    const next = text[index + 1]

    if (char === '"') {
      if (inQuotes && next === '"') {
        cell += '"'
        index += 1
      } else {
        inQuotes = !inQuotes
      }
      continue
    }

    if (char === ',' && !inQuotes) {
      record.push(cell)
      cell = ''
      continue
    }

    if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') {
        index += 1
      }
      record.push(cell)
      records.push(record)
      record = []
      cell = ''
      continue
    }

    cell += char
  }

  if (cell.length > 0 || record.length > 0) {
    record.push(cell)
    records.push(record)
  }

  return records
}

function parseCell(raw: string, header: string): CellValue {
  return normalizeCellValue(raw, header)
}
