import type { CellValue } from '../types/pivot'

const SENSITIVE_HEADER_PATTERN =
  /(^|[^a-z0-9])(id|no)([^a-z0-9]|$)|code|phone|mobile|\u7f16\u53f7|\u7535\u8bdd/i
const CAMEL_SENSITIVE_HEADER_PATTERN = /[a-z](Id|ID|No)([^A-Za-z0-9]|$)/
const NUMERIC_PATTERN = /^-?\d+(\.\d+)?$/

export function normalizeCellValue(value: unknown, header?: string): CellValue {
  if (value === null || value === undefined || value === '') {
    return null
  }

  if (typeof value === 'number') {
    return isSensitiveHeader(header) ? String(value) : value
  }

  if (typeof value === 'boolean') {
    return value
  }

  if (value instanceof Date) {
    return value.toISOString().slice(0, 10)
  }

  const text = String(value).trim()
  if (text === '') {
    return null
  }

  if (shouldPreserveNumericString(text, header)) {
    return text
  }

  if (/^(true|false)$/i.test(text)) {
    return text.toLowerCase() === 'true'
  }

  const normalizedNumber = text.replace(/,/g, '')
  if (NUMERIC_PATTERN.test(normalizedNumber)) {
    return Number(normalizedNumber)
  }

  return text
}

function shouldPreserveNumericString(value: string, header?: string): boolean {
  const normalizedNumber = value.replace(/,/g, '')
  if (!NUMERIC_PATTERN.test(normalizedNumber)) {
    return false
  }

  if (isSensitiveHeader(header)) {
    return true
  }

  const unsignedNumber = normalizedNumber.replace(/^-/, '')
  return hasLeadingZeroInteger(unsignedNumber) || isUnsafeLengthInteger(unsignedNumber)
}

function hasLeadingZeroInteger(value: string): boolean {
  return /^\d{2,}$/.test(value) && value.startsWith('0')
}

function isUnsafeLengthInteger(value: string): boolean {
  return /^\d+$/.test(value) && value.length > 15
}

function isSensitiveHeader(header?: string): boolean {
  const value = header ?? ''
  return SENSITIVE_HEADER_PATTERN.test(value) || CAMEL_SENSITIVE_HEADER_PATTERN.test(value)
}
