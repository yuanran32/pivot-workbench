import type { DataRow, FieldMeta } from '../types/pivot'
import { normalizeCellValue } from './cells'
import { normalizeHeaders } from './headers'

export interface ParsedSpreadsheet {
  rows: DataRow[]
  headers: string[]
  fields?: FieldMeta[]
}

export async function parseSpreadsheetFile(file: File): Promise<ParsedSpreadsheet> {
  const buffer = await file.arrayBuffer()
  return parseWorkbook(buffer)
}

export async function parseWorkbook(buffer: ArrayBuffer): Promise<ParsedSpreadsheet> {
  const XLSX = await import('xlsx')
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true })
  const firstSheetName = workbook.SheetNames[0]
  if (!firstSheetName) {
    return { rows: [], headers: [] }
  }

  const sheet = workbook.Sheets[firstSheetName]
  const records = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: true,
    defval: null,
  })

  if (records.length === 0) {
    return { rows: [], headers: [] }
  }

  const headers = normalizeHeaders(records[0])
  const rows = records
    .slice(1)
    .filter((record) => record.some((cell) => cell !== null && String(cell).trim() !== ''))
    .map((record) => {
      const row: DataRow = {}
      headers.forEach((header, index) => {
        row[header] = normalizeCellValue(record[index], header)
      })
      return row
    })

  return { rows, headers }
}
