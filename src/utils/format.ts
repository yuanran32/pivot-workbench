import type { CellValue } from '../types/pivot'

export function formatCell(value: CellValue | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '-'
  }

  if (typeof value === 'number') {
    return new Intl.NumberFormat('zh-CN', {
      maximumFractionDigits: 2,
    }).format(value)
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
