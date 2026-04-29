<template>
  <main class="app-shell">
    <PivotToolbar
      v-model:template-name="templateName"
      v-model:selected-template-id="selectedTemplateId"
      :dataset-summary="datasetSummary"
      :fields="fields"
      :has-pivot-result="pivotResult !== null"
      :has-rows="rawRows.length > 0"
      :metrics="performanceMetrics"
      :row-count="rawRows.length"
      :rows="rawRows"
      :templates="templates"
      @import-csv="handleFileChange"
      @import-excel="handleExcelFileChange"
      @load-sample="loadSample"
      @export-pivot-xlsx="handleExportPivotXlsx"
      @export-raw-xlsx="handleExportRawXlsx"
      @export-pivot-csv="handleExportPivot"
      @export-raw-csv="handleExportRaw"
      @export-chart-png="handleExportChartPng"
      @save-template="handleSaveTemplate"
      @apply-template="handleApplyTemplate"
      @delete-template="handleDeleteTemplate"
      @delete-template-by-id="handleDeleteTemplateById"
      @rename-template="handleRenameTemplate"
      @clear-cache="handleClearCache"
      @generate-benchmark="generateBenchmark"
      @quick-demo="handleQuickDemo"
    />

    <ElSegmented
      v-model="activePaneModel"
      class="mobile-workspace-tabs"
      aria-label="工作区切换"
      :options="workspacePaneOptions"
    />

    <div class="workspace">
      <FieldPanel
        :class="{ 'mobile-hidden': activePane !== 'fields' }"
        :fields="fields"
        @add-row="addRowField"
        @add-column="addColumnField"
        @add-value="addValueField"
      />

      <section
        class="middle-column"
        :class="{ 'mobile-hidden': activePane !== 'config' }"
      >
        <PivotConfigurator
          :fields="fields"
          :config="pivotConfig"
          @remove-field="removeField"
          @move-field="moveField"
          @drop-field="dropField"
          @drop-value="addValueField"
          @reorder-field="reorderField"
          @update-value="updateValue"
          @add-filter="addFilter"
          @update-filter="updateFilter"
          @remove-filter="removeFilter"
          @update-sort="updateSort"
        />
      </section>

      <PivotResultWorkspace
        ref="resultWorkspaceRef"
        v-model:active-tab="activeResultTab"
        :class="{ 'mobile-hidden': activePane !== 'result' }"
        :result="pivotResult"
        :loading="loading"
        :error="workerError"
        :rows="rawRows"
        :fields="fields"
        :metrics="performanceMetrics"
        @render-stats="updateRenderedRows"
        @generate="generateBenchmark"
      />
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import FieldPanel from '../components/pivot/FieldPanel.vue'
import PivotConfigurator from '../components/pivot/PivotConfigurator.vue'
import PivotResultWorkspace from '../components/pivot/PivotResultWorkspace.vue'
import PivotToolbar from '../components/pivot/PivotToolbar.vue'
import { usePivotWorkspace } from '../composables/usePivotWorkspace'

type WorkspacePane = 'fields' | 'config' | 'result'

const activePane = ref<WorkspacePane>('result')
const resultWorkspaceRef = ref<{ exportChartPng: () => Promise<void> } | null>(null)
const activePaneModel = computed({
  get: () => activePane.value,
  set: (pane: WorkspacePane) => {
    activePane.value = pane
  },
})
const workspacePaneOptions: Array<{ label: string; value: WorkspacePane }> = [
  { label: '字段', value: 'fields' },
  { label: '配置', value: 'config' },
  { label: '结果', value: 'result' },
]

const {
  rawRows,
  fields,
  datasetSummary,
  pivotConfig,
  templateName,
  selectedTemplateId,
  templates,
  pivotResult,
  loading,
  workerError,
  performanceMetrics,
  activeResultTab,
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
  updateRenderedRows,
  handleFileChange,
  handleExcelFileChange,
  loadSample,
  handleExportPivot,
  handleExportPivotXlsx,
  handleExportRaw,
  handleExportRawXlsx,
  handleSaveTemplate,
  handleApplyTemplate,
  handleDeleteTemplate,
  handleDeleteTemplateById,
  handleRenameTemplate,
  handleClearCache,
  generateBenchmark,
} = usePivotWorkspace()

async function handleQuickDemo(): Promise<void> {
  await loadSample()
  activeResultTab.value = 'chart'
  activePane.value = 'result'
}

async function handleExportChartPng(): Promise<void> {
  activeResultTab.value = 'chart'
  activePane.value = 'result'
  await nextTick()
  await resultWorkspaceRef.value?.exportChartPng()
}
</script>
