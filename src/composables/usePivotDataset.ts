import { computed, ref, shallowRef } from 'vue'
import type { CachedDataset } from '../db/pivotDb'
import type { DataRow, FieldMeta } from '../types/pivot'
import { inferFields } from '../utils/fields'
import type { ParsedSpreadsheet } from '../utils/spreadsheet'

export function usePivotDataset() {
  const rawRows = shallowRef<DataRow[]>([])
  const fields = ref<FieldMeta[]>([])
  const datasetId = ref('')
  const datasetName = ref('')

  const datasetSummary = computed(() => {
    if (!datasetName.value) {
      return '未导入数据'
    }

    return `${datasetName.value} / ${rawRows.value.length} 行 / ${fields.value.length} 字段`
  })

  function setParsedDataset(name: string, parsed: ParsedSpreadsheet, options?: { restored?: boolean }): void {
    rawRows.value = parsed.rows
    fields.value = parsed.fields ?? inferFields(parsed.rows, parsed.headers)
    datasetId.value = crypto.randomUUID()
    datasetName.value = options?.restored ? `${name}（已恢复）` : name
  }

  function restoreDataset(dataset: CachedDataset): void {
    rawRows.value = dataset.rows
    fields.value = dataset.fields
    datasetId.value = dataset.id
    datasetName.value = `${dataset.name}（已恢复）`
  }

  function clearDataset(): void {
    rawRows.value = []
    fields.value = []
    datasetId.value = ''
    datasetName.value = ''
  }

  return {
    rawRows,
    fields,
    datasetId,
    datasetName,
    datasetSummary,
    setParsedDataset,
    restoreDataset,
    clearDataset,
  }
}
