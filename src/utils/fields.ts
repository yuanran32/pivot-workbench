import type { CellValue, DataRow, FieldMeta, FieldType } from '../types/pivot'

const SAMPLE_LIMIT = 50

export function inferFields(rows: DataRow[], headers: string[]): FieldMeta[] {
  const sampleValues = headers.map(() => [] as Exclude<CellValue, null>[])
  let pendingColumns = headers.length

  for (const row of rows) {
    for (let index = 0; index < headers.length; index += 1) {
      const samples = sampleValues[index]
      if (samples.length >= SAMPLE_LIMIT) {
        continue
      }

      const value = row[headers[index]]
      if (value !== null && value !== undefined) {
        samples.push(value)
        if (samples.length === SAMPLE_LIMIT) {
          pendingColumns -= 1
        }
      }
    }

    if (pendingColumns === 0) {
      break
    }
  }

  return headers.map((header, index) => {
    const type = inferType(sampleValues[index])

    return {
      key: header,
      label: header,
      type,
      role: type === 'number' ? 'measure' : 'dimension',
      sampleValues: sampleValues[index],
    }
  })
}

function inferType(values: Exclude<CellValue, null>[]): FieldType {
  if (values.length === 0) {
    return 'string'
  }

  if (values.every((value) => typeof value === 'number')) {
    return 'number'
  }

  if (values.every((value) => typeof value === 'boolean')) {
    return 'boolean'
  }

  if (
    values.every(
      (value) =>
        typeof value === 'string' &&
        /^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(value) &&
        !Number.isNaN(Date.parse(value)),
    )
  ) {
    return 'date'
  }

  return 'string'
}
