import type { CellValue, DataRow } from '../types/pivot'
import { normalizeCellValue } from './cells'
import { normalizeHeaders } from './headers'

export interface ParsedSpreadsheet {
  rows: DataRow[]
  headers: string[]
}

export async function parseSpreadsheetFile(file: File): Promise<ParsedSpreadsheet> {
  const XLSX = await import('xlsx')
  const buffer = await file.arrayBuffer()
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
        row[header] = normalizeCell(record[index], header)
      })
      return row
    })

  return { rows, headers }
}

function normalizeCell(value: unknown, header: string): CellValue {
  return normalizeCellValue(value, header)
}
