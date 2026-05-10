import { createEmptyConfig, normalizeConfig } from '../composables/usePivotConfig'
import type { AgentConfigValidationResult } from '../types/agent'
import type {
  Aggregator,
  FieldMeta,
  FilterOperator,
  PivotConfig,
  SortDirection,
  SortTarget,
  ValueConfig,
} from '../types/pivot'

const VALID_AGGREGATORS: Aggregator[] = ['sum', 'count', 'avg', 'min', 'max']
const VALID_FILTER_OPERATORS: FilterOperator[] = ['equals', 'contains', 'between', 'gt', 'lt', 'notEmpty']
const VALID_SORT_TARGETS: SortTarget[] = ['row', 'firstValue', 'total']
const VALID_SORT_DIRECTIONS: SortDirection[] = ['asc', 'desc']

export function validateAgentConfig(input: unknown, fields: FieldMeta[]): AgentConfigValidationResult {
  const errors: string[] = []
  const warnings: string[] = []
  const fieldKeys = new Set(fields.map((field) => field.key))
  const draft = isRecord(input) ? normalizeConfig(input) : createEmptyConfig()

  if (!isRecord(input)) {
    errors.push('Agent 返回的透视配置不是有效对象。')
  }

  const rows = validateFieldList(draft.rows, fieldKeys, '行维度', errors)
  const columns = validateFieldList(draft.columns, fieldKeys, '列维度', errors)
  const values = validateValues(draft.values, fields, errors, warnings)
  const filters = draft.filters.filter((filter) => {
    if (!fieldKeys.has(filter.field)) {
      errors.push(`筛选字段不存在：${filter.field}`)
      return false
    }

    if (!VALID_FILTER_OPERATORS.includes(filter.operator)) {
      errors.push(`筛选操作符不支持：${filter.operator}`)
      return false
    }

    return true
  })

  const sort = {
    target: VALID_SORT_TARGETS.includes(draft.sort.target) ? draft.sort.target : 'row',
    direction: VALID_SORT_DIRECTIONS.includes(draft.sort.direction) ? draft.sort.direction : 'asc',
  }

  if (!VALID_SORT_TARGETS.includes(draft.sort.target)) {
    warnings.push('排序目标非法，已重置为按行维度排序。')
  }
  if (!VALID_SORT_DIRECTIONS.includes(draft.sort.direction)) {
    warnings.push('排序方向非法，已重置为升序。')
  }

  if (values.length === 0 && fields.length > 0) {
    const fallback = fields.find((field) => field.type === 'number') ?? fields[0]
    values.push({
      field: fallback.key,
      aggregator: fallback.type === 'number' ? 'sum' : 'count',
      alias: `${fallback.label}分析`,
    })
    warnings.push('Agent 未返回可执行指标，已自动选择一个默认指标。')
  }

  const config: PivotConfig = {
    rows,
    columns,
    values,
    filters,
    sort,
  }

  return {
    valid: errors.length === 0,
    config: errors.length === 0 ? config : null,
    errors,
    warnings,
  }
}

function validateFieldList(items: string[], fieldKeys: Set<string>, label: string, errors: string[]): string[] {
  return items.filter((field) => {
    if (!fieldKeys.has(field)) {
      errors.push(`${label}字段不存在：${field}`)
      return false
    }

    return true
  })
}

function validateValues(
  values: ValueConfig[],
  fields: FieldMeta[],
  errors: string[],
  warnings: string[],
): ValueConfig[] {
  return values
    .filter((value) => {
      const field = fields.find((item) => item.key === value.field)
      if (!field) {
        errors.push(`指标字段不存在：${value.field}`)
        return false
      }

      if (!VALID_AGGREGATORS.includes(value.aggregator)) {
        errors.push(`聚合函数不支持：${value.aggregator}`)
        return false
      }

      if (field.type !== 'number' && value.aggregator !== 'count') {
        warnings.push(`非数值字段 ${field.label} 已改用 count 聚合。`)
        value.aggregator = 'count'
      }

      return true
    })
    .map((value) => ({
      field: value.field,
      aggregator: value.aggregator,
      alias: value.alias,
    }))
}

function isRecord(value: unknown): value is Partial<PivotConfig> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
