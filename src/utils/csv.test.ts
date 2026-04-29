import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv'

describe('parseCsv', () => {
  it('parses headers, rows, booleans, numbers and empty values', () => {
    const parsed = parseCsv('name,age,active,score\nAlice,18,true,92.5\nBob,,FALSE,')

    expect(parsed.headers).toEqual(['name', 'age', 'active', 'score'])
    expect(parsed.rows).toEqual([
      { name: 'Alice', age: 18, active: true, score: 92.5 },
      { name: 'Bob', age: null, active: false, score: null },
    ])
  })

  it('handles BOM, quoted commas, escaped quotes and CRLF line breaks', () => {
    const parsed = parseCsv('\uFEFFname,note\r\n"Alice","hello, ""spreadsheet"""\r\n')

    expect(parsed.headers).toEqual(['name', 'note'])
    expect(parsed.rows).toEqual([{ name: 'Alice', note: 'hello, "spreadsheet"' }])
  })

  it('normalizes empty headers and ignores empty trailing rows', () => {
    const parsed = parseCsv('name,,score\nAlice,A,100\n,,\n')

    expect(parsed.headers).toEqual(['name', 'field_2', 'score'])
    expect(parsed.rows).toEqual([{ name: 'Alice', field_2: 'A', score: 100 }])
  })

  it('deduplicates repeated headers without dropping column values', () => {
    const parsed = parseCsv('name,name,score\nAlice,Alicia,100\nBob,Robert,88')

    expect(parsed.headers).toEqual(['name', 'name_2', 'score'])
    expect(parsed.rows).toEqual([
      { name: 'Alice', name_2: 'Alicia', score: 100 },
      { name: 'Bob', name_2: 'Robert', score: 88 },
    ])
  })

  it('preserves identifier-like numeric strings while parsing normal numbers', () => {
    const parsed = parseCsv(
      'order_id,customer_code,mobile,amount,total\n00123,0009,13800138000,123.45,"1,234.56"',
    )

    expect(parsed.rows).toEqual([
      {
        order_id: '00123',
        customer_code: '0009',
        mobile: '13800138000',
        amount: 123.45,
        total: 1234.56,
      },
    ])
  })

  it('preserves long integer strings to avoid precision loss', () => {
    const parsed = parseCsv('serial,value\n1234567890123456,123456789012345')

    expect(parsed.rows).toEqual([{ serial: '1234567890123456', value: 123456789012345 }])
  })
})
