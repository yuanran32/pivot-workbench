import type { DataRow, PivotMatrixResult } from '../types/pivot'
import { formatCell } from './format'

export function exportPivotCsv(result: PivotMatrixResult, filename = 'pivot-result.csv'): void {
  downloadCsv(buildPivotRows(result), filename)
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
  const body = rows.map((row) => headers.map((header) => formatCell(row[header])))
  await exportRowsXlsx([headers, ...body], 'Raw Data', filename)
}

function buildPivotRows(result: PivotMatrixResult): string[][] {
  const header = [
    ...result.rowHeaders,
    ...result.columns.map((column) => column.label),
    ...result.totalColumns.map((column) => column.label),
  ]
  const rows = result.rows.map((row) => [
    ...row.headerValues,
    ...row.values.map((value) => formatCell(value)),
    ...row.totalValues.map((value) => formatCell(value)),
  ])
  const totalRow = [
    '总计',
    ...Array.from({ length: Math.max(0, result.rowHeaders.length - 1) }, () => ''),
    ...result.columnTotals.map((value) => formatCell(value)),
    ...result.grandTotalValues.map((value) => formatCell(value)),
  ]

  return [header, ...rows, totalRow]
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

async function exportRowsXlsx(rows: string[][], sheetName: string, filename: string): Promise<void> {
  const XLSX = await import('xlsx')
  const worksheet = XLSX.utils.aoa_to_sheet(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName)
  XLSX.writeFile(workbook, filename)
}
