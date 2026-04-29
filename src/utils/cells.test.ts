import { describe, expect, it } from 'vitest'
import { normalizeCellValue } from './cells'

describe('normalizeCellValue', () => {
  it('keeps identifier-like numeric strings as text', () => {
    expect(normalizeCellValue('00123')).toBe('00123')
    expect(normalizeCellValue('1234567890123456')).toBe('1234567890123456')
    expect(normalizeCellValue('13800138000', 'mobile')).toBe('13800138000')
  })

  it('parses normal numeric strings', () => {
    expect(normalizeCellValue('123.45')).toBe(123.45)
    expect(normalizeCellValue('1,234.56')).toBe(1234.56)
  })

  it('keeps values under identifier headers as text', () => {
    expect(normalizeCellValue('123', 'order_id')).toBe('123')
    expect(normalizeCellValue(123, 'productId')).toBe('123')
    expect(normalizeCellValue('8888', '\u5ba2\u6237\u7f16\u53f7')).toBe('8888')
  })
})
