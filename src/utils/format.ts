import type { CellValue } from '../types/pivot'

const numberFormat = new Intl.NumberFormat('zh-CN', {
  maximumFractionDigits: 2,
})

export function formatCell(value: CellValue | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '-'
  }

  if (typeof value === 'number') {
    return numberFormat.format(value)
  }

  if (typeof value === 'boolean') {
    return value ? 'true' : 'false'
  }

  return String(value)
}

export function toKeyPart(value: CellValue | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '(空)'
  }

  return String(value)
}
