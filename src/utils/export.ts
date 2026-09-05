import type { ColInfo } from 'xlsx'
import type { DataRow, PivotMatrixResult } from '../types/pivot'
import { formatCell } from './format'

type PivotCell = string | number | boolean | null
type CellRow = PivotCell[]

export function exportPivotCsv(result: PivotMatrixResult, filename = 'pivot-result.csv'): void {
  downloadCsv(
    buildPivotRows(result).map((row) => row.map((value) => (typeof value === 'string' ? value : formatCell(value)))),
    filename,
  )
}

export function exportRawCsv(rows: DataRow[], filename = 'raw-data.csv'): void {
  if (rows.length === 0) {
    return
  }

  const headers = Object.keys(rows[0])
  const body = rows.map((row) => headers.map((header) => formatCell(row[header])))
  downloadCsv([headers, ...body], filename)
}

export async function exportPivotXlsx(result: PivotMatrixResult, filename = 'pivot-result.xlsx'): Promise<void> {
  await exportRowsXlsx(buildPivotRows(result), 'Pivot', filename)
}

export async function exportRawXlsx(rows: DataRow[], filename = 'raw-data.xlsx'): Promise<void> {
  if (rows.length === 0) {
    return
  }

  const headers = Object.keys(rows[0])
  const body = rows.map((row) => headers.map((header) => row[header] ?? null))
  await exportRowsXlsx([headers, ...body], 'Raw Data', filename)
}

function buildPivotRows(result: PivotMatrixResult): CellRow[] {
  const header = [
    ...result.rowHeaders,
    ...result.columns.map((column) => column.label),
    ...result.totalColumns.map((column) => column.label),
  ]
  const rows: CellRow[] = result.rows.map((row) => [
    ...row.headerValues,
    ...row.values,
    ...row.totalValues,
  ])
  const totalRow: CellRow = [
    '总计',
    ...Array.from({ length: Math.max(0, result.rowHeaders.length - 1) }, () => ''),
    ...result.columnTotals,
    ...result.grandTotalValues,
  ]

  return [header, ...rows, totalRow]
}

function buildColumnWidths(rows: CellRow[]): ColInfo[] {
  const columnCount = rows[0]?.length ?? 0
  return Array.from({ length: columnCount }, (_, columnIndex) => {
    let maxWidth = 0
    for (const row of rows) {
      const value = row[columnIndex]
      if (typeof value === 'string') {
        maxWidth = Math.max(maxWidth, value.length)
      }
    }
    return { wch: Math.min(48, Math.max(8, maxWidth + 2)) }
  })
}

function downloadCsv(rows: string[][], filename: string): void {
  const content = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n')
  const blob = new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }

  return value
}

async function exportRowsXlsx(rows: CellRow[], sheetName: string, filename: string): Promise<void> {
  const XLSX = await import('xlsx')
  const worksheet = XLSX.utils.aoa_to_sheet(rows)
  worksheet['!cols'] = buildColumnWidths(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName)
  XLSX.writeFile(workbook, filename)
}
