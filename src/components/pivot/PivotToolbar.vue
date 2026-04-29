<template>
  <header class="topbar">
    <div class="topbar-left">
      <h1>Excel-Like 透视表</h1>
    </div>

    <div
      class="toolbar workflow-bar"
      aria-label="全局工作流"
    >
      <section class="workflow-step workflow-step-source">
        <div class="workflow-step-head">
          <span class="workflow-step-index">1</span>
          <span>数据源</span>
        </div>
        <div class="workflow-actions source-actions">
          <ElButton
            type="primary"
            @click="openCsvPicker"
          >
            导入 CSV
          </ElButton>
          <input
            ref="csvInputRef"
            class="hidden-file-input"
            type="file"
            accept=".csv,text/csv"
            @change="emit('importCsv', $event)"
          >
          <ElButton @click="openExcelPicker">
            导入 Excel
          </ElButton>
          <input
            ref="excelInputRef"
            class="hidden-file-input"
            type="file"
            accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            @change="emit('importExcel', $event)"
          >
          <ElButton @click="emit('loadSample')">
            示例数据
          </ElButton>
          <ElButton @click="emit('generateBenchmark', 10000)">
            压测数据
          </ElButton>
        </div>
      </section>

      <section class="workflow-step workflow-step-output">
        <div class="workflow-step-head">
          <span class="workflow-step-index">2</span>
          <span>输出</span>
        </div>
        <div class="workflow-actions">
          <ElDropdown
            trigger="click"
            @command="handleExportCommand"
          >
            <ElButton :disabled="!hasRows && !hasPivotResult">
              导出
              <ElIcon class="button-caret">
                <CaretBottom />
              </ElIcon>
            </ElButton>
            <template #dropdown>
              <ElDropdownMenu>
                <ElDropdownItem
                  command="pivot-csv"
                  :disabled="!hasPivotResult"
                >
                  透视结果 (CSV)
                </ElDropdownItem>
                <ElDropdownItem
                  command="pivot-xlsx"
                  :disabled="!hasPivotResult"
                >
                  透视结果 (Excel)
                </ElDropdownItem>
                <ElDropdownItem
                  command="raw-csv"
                  :disabled="!hasRows"
                >
                  原始数据 (CSV)
                </ElDropdownItem>
                <ElDropdownItem
                  command="chart-png"
                  :disabled="!hasPivotResult"
                >
                  当前图表 (PNG)
                </ElDropdownItem>
              </ElDropdownMenu>
            </template>
          </ElDropdown>
        </div>
      </section>

      <section class="workflow-step workflow-step-template">
        <div class="workflow-step-head">
          <span class="workflow-step-index">3</span>
          <span>模板</span>
        </div>
        <div class="workflow-actions template-actions">
          <ElDropdown
            trigger="click"
            popper-class="template-menu-popper"
            @command="handleTemplateCommand"
          >
            <ElButton class="template-dropdown-button">
              {{ selectedTemplateLabel }}
              <ElIcon class="button-caret">
                <CaretBottom />
              </ElIcon>
            </ElButton>
            <template #dropdown>
              <ElDropdownMenu class="template-menu">
                <ElDropdownItem
                  v-if="templates.length === 0"
                  command="noop"
                  disabled
                >
                  暂无模板
                </ElDropdownItem>
                <ElDropdownItem
                  v-for="template in templates"
                  :key="template.id"
                  :command="`apply:${template.id}`"
                >
                  <div class="template-menu-row">
                    <span class="template-menu-name">{{ template.name }}</span>
                    <span
                      v-if="isPresetTemplate(template.id)"
                      class="template-kind"
                    >
                      内置
                    </span>
                    <span
                      v-else
                      class="template-row-actions"
                    >
                      <ElButton
                        class="template-row-icon"
                        :icon="EditPen"
                        size="small"
                        text
                        title="重命名模板"
                        aria-label="重命名模板"
                        @click.stop="renameTemplateFromMenu(template)"
                      />
                      <ElButton
                        class="template-row-icon danger"
                        :icon="Delete"
                        size="small"
                        text
                        title="删除模板"
                        aria-label="删除模板"
                        @click.stop="deleteTemplateFromMenu(template)"
                      />
                    </span>
                  </div>
                </ElDropdownItem>
              </ElDropdownMenu>
            </template>
          </ElDropdown>
          <ElButton
            class="icon-button save-template-button"
            :icon="DocumentAdd"
            :disabled="!hasRows"
            title="保存为模板"
            aria-label="保存为模板"
            @click="saveTemplateFromPrompt"
          />
        </div>
      </section>
    </div>
  </header>
</template>

<script setup lang="ts">
import { CaretBottom, Delete, DocumentAdd, EditPen } from '@element-plus/icons-vue'
import { computed, ref } from 'vue'
import type { PivotTemplate } from '../../db/pivotDb'
import type { DataRow, FieldMeta, PerformanceMetrics } from '../../types/pivot'

type ExportCommand = 'pivot-csv' | 'pivot-xlsx' | 'raw-csv' | 'chart-png'

const props = defineProps<{
  datasetSummary: string
  fields: FieldMeta[]
  hasPivotResult: boolean
  hasRows: boolean
  metrics: PerformanceMetrics | null
  rowCount: number
  rows: DataRow[]
  templateName: string
  selectedTemplateId: string
  templates: PivotTemplate[]
}>()

const emit = defineEmits<{
  'update:templateName': [value: string]
  'update:selectedTemplateId': [value: string]
  importCsv: [event: Event]
  importExcel: [event: Event]
  loadSample: []
  generateBenchmark: [rowCount: number]
  exportPivotXlsx: []
  exportRawXlsx: []
  exportPivotCsv: []
  exportRawCsv: []
  exportChartPng: []
  saveTemplate: []
  applyTemplate: []
  deleteTemplate: []
  deleteTemplateById: [id: string]
  renameTemplate: [id: string, name: string]
  clearCache: []
  quickDemo: []
  showHighlights: []
}>()

const csvInputRef = ref<HTMLInputElement | null>(null)
const excelInputRef = ref<HTMLInputElement | null>(null)

function openCsvPicker(): void {
  csvInputRef.value?.click()
}

function openExcelPicker(): void {
  excelInputRef.value?.click()
}

const selectedTemplateLabel = computed(() => {
  const selected = props.templates.find((template) => template.id === props.selectedTemplateId)
  return selected?.name || '选择模板'
})

function handleExportCommand(command: string | number | object): void {
  switch (String(command) as ExportCommand) {
    case 'pivot-csv':
      emit('exportPivotCsv')
      break
    case 'pivot-xlsx':
      emit('exportPivotXlsx')
      break
    case 'raw-csv':
      emit('exportRawCsv')
      break
    case 'chart-png':
      emit('exportChartPng')
      break
  }
}

function handleTemplateCommand(command: string | number | object): void {
  const value = String(command)

  if (!value.startsWith('apply:')) {
    return
  }

  const id = value.slice('apply:'.length)
  emit('update:selectedTemplateId', id)

  if (props.hasRows) {
    emit('applyTemplate')
  }
}

function saveTemplateFromPrompt(): void {
  const fallbackName = props.templateName || `分析模板 ${new Date().toLocaleDateString('zh-CN')}`
  const name = window.prompt('保存为模板', fallbackName)?.trim()

  if (!name) {
    return
  }

  emit('update:templateName', name)
  emit('saveTemplate')
}

function renameTemplateFromMenu(template: PivotTemplate): void {
  if (isPresetTemplate(template.id)) {
    return
  }

  const name = window.prompt('重命名模板', template.name)?.trim()

  if (!name || name === template.name) {
    return
  }

  emit('renameTemplate', template.id, name)
}

function deleteTemplateFromMenu(template: PivotTemplate): void {
  if (isPresetTemplate(template.id)) {
    return
  }

  if (!window.confirm(`删除模板「${template.name}」？`)) {
    return
  }

  emit('deleteTemplateById', template.id)
}

function isPresetTemplate(id: string): boolean {
  return id.startsWith('preset:')
}
</script>
