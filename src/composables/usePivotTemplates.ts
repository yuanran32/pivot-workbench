import { ref, type Ref } from 'vue'
import {
  deleteTemplate,
  loadTemplates,
  renameTemplate,
  saveTemplate,
  type PivotTemplate,
} from '../db/pivotDb'
import type { PivotConfig } from '../types/pivot'

const PRESET_TEMPLATES: PivotTemplate[] = [
  {
    id: 'preset:region-sales',
    name: '销售按区域分布',
    config: {
      rows: ['region'],
      columns: [],
      values: [{ field: 'sales', aggregator: 'sum' }],
      filters: [],
      sort: { target: 'total', direction: 'desc' },
    },
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: 'preset:monthly-sales',
    name: '销售趋势与利润',
    config: {
      rows: ['date'],
      columns: [],
      values: [
        { field: 'sales', aggregator: 'sum' },
        { field: 'profit', aggregator: 'sum' },
      ],
      filters: [],
      sort: { target: 'row', direction: 'asc' },
    },
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: 'preset:category-channel',
    name: '渠道 × 品类矩阵',
    config: {
      rows: ['category'],
      columns: ['channel'],
      values: [{ field: 'quantity', aggregator: 'sum' }],
      filters: [],
      sort: { target: 'row', direction: 'asc' },
    },
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: 'preset:profit-top',
    name: '利润贡献 Top',
    config: {
      rows: ['category'],
      columns: [],
      values: [
        { field: 'profit', aggregator: 'sum' },
        { field: 'sales', aggregator: 'sum' },
      ],
      filters: [],
      sort: { target: 'total', direction: 'desc' },
    },
    createdAt: 0,
    updatedAt: 0,
  },
]

export function usePivotTemplates(pivotConfig: Ref<PivotConfig>) {
  const templateName = ref('')
  const selectedTemplateId = ref('')
  const templates = ref<PivotTemplate[]>([])

  async function loadTemplateList(): Promise<void> {
    templates.value = mergePresetTemplates(await loadTemplates())
  }

  async function saveCurrentTemplate(hasDataset: boolean): Promise<void> {
    if (!templateName.value || !hasDataset) {
      return
    }

    const template = await saveTemplate(templateName.value, pivotConfig.value)
    await loadTemplateList()
    selectedTemplateId.value = template.id
  }

  function getSelectedTemplateConfig(): PivotConfig | undefined {
    const template = templates.value.find((item) => item.id === selectedTemplateId.value)
    if (!template) {
      return undefined
    }

    templateName.value = template.name
    return template.config
  }

  async function deleteSelectedTemplate(): Promise<void> {
    await deleteTemplateById(selectedTemplateId.value)
  }

  async function deleteTemplateById(id: string): Promise<void> {
    if (!id) {
      return
    }

    if (isPresetTemplate(id)) {
      if (selectedTemplateId.value === id) {
        selectedTemplateId.value = ''
      }
      return
    }

    await deleteTemplate(id)
    await loadTemplateList()

    if (selectedTemplateId.value === id) {
      selectedTemplateId.value = ''
    }
  }

  async function renameTemplateById(id: string, name: string): Promise<void> {
    const nextName = name.trim()

    if (!id || !nextName || isPresetTemplate(id)) {
      return
    }

    const updated = await renameTemplate(id, nextName)
    await loadTemplateList()

    if (updated && selectedTemplateId.value === id) {
      templateName.value = updated.name
    }
  }

  function clearTemplateState(): void {
    templates.value = mergePresetTemplates([])
    selectedTemplateId.value = ''
    templateName.value = ''
  }

  return {
    templateName,
    selectedTemplateId,
    templates,
    loadTemplateList,
    saveCurrentTemplate,
    getSelectedTemplateConfig,
    deleteSelectedTemplate,
    deleteTemplateById,
    renameTemplateById,
    clearTemplateState,
  }
}

function mergePresetTemplates(savedTemplates: PivotTemplate[]): PivotTemplate[] {
  return [
    ...PRESET_TEMPLATES,
    ...savedTemplates.filter((template) => !isPresetTemplate(template.id)),
  ]
}

function isPresetTemplate(id: string): boolean {
  return id.startsWith('preset:')
}
