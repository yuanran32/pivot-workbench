import type { CellValue, DataRow, FieldMeta, FieldType } from '../types/pivot'

export function inferFields(rows: DataRow[], headers: string[]): FieldMeta[] {
  return headers.map((header) => {
    const sampleValues = rows
      .map((row) => row[header])
      .filter((value): value is Exclude<CellValue, null> => value !== null)
      .slice(0, 50)
    const type = inferType(sampleValues)

    return {
      key: header,
      label: header,
      type,
      role: type === 'number' ? 'measure' : 'dimension',
      sampleValues,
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
