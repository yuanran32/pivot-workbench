import { computed, ref, type Ref } from 'vue'
import type { FieldMeta, FilterConfig, PivotConfig, SortConfig, ValueConfig } from '../types/pivot'

type ConfigTarget = 'rows' | 'columns' | 'values'

export function createEmptyConfig(): PivotConfig {
  return {
    rows: [],
    columns: [],
    values: [],
    filters: [],
    sort: {
      target: 'row',
      direction: 'asc',
    },
  }
}

export function normalizeConfig(config: Partial<PivotConfig>): PivotConfig {
  return {
    rows: config.rows ?? [],
    columns: config.columns ?? [],
    values: config.values ?? [],
    filters: config.filters ?? [],
    sort: config.sort ?? {
      target: 'row',
      direction: 'asc',
    },
  }
}

export function normalizeConfigForFields(
  config: Partial<PivotConfig>,
  fields: FieldMeta[],
): { config: PivotConfig; skippedCount: number } {
  const knownFields = new Set(fields.map((field) => field.key))
  const source = normalizeConfig(config)
  const rows = source.rows.filter((field) => knownFields.has(field))
  const columns = source.columns.filter((field) => knownFields.has(field))
  const values = source.values.filter((value) => knownFields.has(value.field))
  const filters = source.filters.filter((filter) => knownFields.has(filter.field))
  const skippedCount =
    source.rows.length - rows.length +
    source.columns.length - columns.length +
    source.values.length - values.length +
    source.filters.length - filters.length

  return {
    config: { ...source, rows, columns, values, filters },
    skippedCount,
  }
}

export function createBenchmarkConfig(): PivotConfig {
  return {
    rows: ['region', 'customerId'],
    columns: ['channel'],
    values: [
      { field: 'sales', aggregator: 'sum' },
      { field: 'profit', aggregator: 'avg' },
    ],
    filters: [],
    sort: {
      target: 'total',
      direction: 'desc',
    },
  }
}

export function usePivotConfig(fields: Ref<FieldMeta[]>) {
  const pivotConfig = ref<PivotConfig>(createEmptyConfig())
  const numberFields = computed(() => fields.value.filter((field) => field.type === 'number'))
  const dimensionFields = computed(() => fields.value.filter((field) => field.type !== 'number'))

  function createDefaultConfig(): PivotConfig {
    const row = dimensionFields.value[0]?.key ?? fields.value[0]?.key
    const column = dimensionFields.value.find((field) => field.key !== row)?.key
    const valueField = numberFields.value[0]?.key ?? fields.value[0]?.key

    return {
      rows: row ? [row] : [],
      columns: column ? [column] : [],
      values: valueField ? [{ field: valueField, aggregator: numberFields.value[0] ? 'sum' : 'count' }] : [],
      filters: [],
      sort: {
        target: 'row',
        direction: 'asc',
      },
    }
  }

  function setConfig(config: Partial<PivotConfig>): void {
    pivotConfig.value = normalizeConfig(config)
  }

  function resetDefault(): void {
    pivotConfig.value = createDefaultConfig()
  }

  function resetEmpty(): void {
    pivotConfig.value = createEmptyConfig()
  }

  function addRowField(field: string): void {
    addUniqueField('rows', field)
  }

  function addColumnField(field: string): void {
    addUniqueField('columns', field)
  }

  function addValueField(field: string): void {
    const meta = fields.value.find((item) => item.key === field)
    if (pivotConfig.value.values.some((value) => value.field === field)) {
      return
    }

    pivotConfig.value = {
      ...pivotConfig.value,
      values: [
        ...pivotConfig.value.values,
        {
          field,
          aggregator: meta?.type === 'number' ? 'sum' : 'count',
        },
      ],
    }
  }

  function dropField(target: 'rows' | 'columns', field: string): void {
    addUniqueField(target, field)
  }

  function removeField(target: ConfigTarget, index: number): void {
    pivotConfig.value = {
      ...pivotConfig.value,
      [target]: pivotConfig.value[target].filter((_, itemIndex) => itemIndex !== index),
    }
  }

  function moveField(target: ConfigTarget, index: number, direction: -1 | 1): void {
    const items = [...pivotConfig.value[target]]
    const nextIndex = index + direction
    if (nextIndex < 0 || nextIndex >= items.length) {
      return
    }

    const current = items[index]
    items[index] = items[nextIndex]
    items[nextIndex] = current
    pivotConfig.value = {
      ...pivotConfig.value,
      [target]: items,
    }
  }

  function reorderField(target: ConfigTarget, fromIndex: number, toIndex: number): void {
    const items = [...pivotConfig.value[target]]
    if (fromIndex === toIndex || fromIndex < 0 || fromIndex >= items.length) {
      return
    }

    const [item] = items.splice(fromIndex, 1)
    const adjustedIndex = fromIndex < toIndex ? toIndex - 1 : toIndex
    items.splice(Math.max(0, Math.min(adjustedIndex, items.length)), 0, item)

    pivotConfig.value = {
      ...pivotConfig.value,
      [target]: items,
    }
  }

  function updateValue(index: number, value: ValueConfig): void {
    pivotConfig.value = {
      ...pivotConfig.value,
      values: pivotConfig.value.values.map((item, itemIndex) => (itemIndex === index ? value : item)),
    }
  }

  function addFilter(): void {
    const field = fields.value[0]?.key
    if (!field) {
      return
    }

    pivotConfig.value = {
      ...pivotConfig.value,
      filters: [...pivotConfig.value.filters, { field, operator: 'contains', value: '' }],
    }
  }

  function updateFilter(index: number, filter: FilterConfig): void {
    pivotConfig.value = {
      ...pivotConfig.value,
      filters: pivotConfig.value.filters.map((item, itemIndex) => (itemIndex === index ? filter : item)),
    }
  }

  function removeFilter(index: number): void {
    pivotConfig.value = {
      ...pivotConfig.value,
      filters: pivotConfig.value.filters.filter((_, itemIndex) => itemIndex !== index),
    }
  }

  function updateSort(sort: SortConfig): void {
    pivotConfig.value = {
      ...pivotConfig.value,
      sort,
    }
  }

  function addUniqueField(target: 'rows' | 'columns', field: string): void {
    if (pivotConfig.value[target].includes(field)) {
      return
    }

    pivotConfig.value = {
      ...pivotConfig.value,
      [target]: [...pivotConfig.value[target], field],
    }
  }

  return {
    pivotConfig,
    createDefaultConfig,
    setConfig,
    resetDefault,
    resetEmpty,
    addRowField,
    addColumnField,
    addValueField,
    dropField,
    removeField,
    moveField,
    reorderField,
    updateValue,
    addFilter,
    updateFilter,
    removeFilter,
    updateSort,
  }
}
