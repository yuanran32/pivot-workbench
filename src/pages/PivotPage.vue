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
      @show-highlights="showHighlights = true"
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

    <div
      v-if="showHighlights"
      class="drawer-backdrop"
      @click.self="showHighlights = false"
    >
      <aside
        class="highlights-drawer"
        aria-label="项目亮点"
      >
        <div class="drawer-header">
          <div>
            <h2>项目亮点</h2>
            <p>面试展示时可快速说明技术深度</p>
          </div>
          <ElButton
            class="icon-button"
            size="small"
            :icon="Close"
            title="关闭"
            @click="showHighlights = false"
          />
        </div>
        <div class="highlight-list">
          <section>
            <h3>Worker 计算链路</h3>
            <p>主线程负责数据导入、字段建模和交互，透视聚合在 Web Worker 中执行，避免大数据量下阻塞页面。</p>
          </section>
          <section>
            <h3>虚拟滚动表格</h3>
            <p>透视结果只渲染可视区域附近的行，保留完整滚动高度，兼顾大结果集和表格交互流畅度。</p>
          </section>
          <section>
            <h3>本地恢复与模板</h3>
            <p>数据集、配置和模板通过 IndexedDB 持久化，刷新后可以恢复最近一次分析上下文。</p>
          </section>
          <section>
            <h3>闭环演示</h3>
            <p>快速演示会加载示例数据、自动配置透视，并跳转到图表视图，适合现场稳定展示。</p>
          </section>
        </div>
      </aside>
    </div>
  </main>
</template>

<script setup lang="ts">
import { Close } from '@element-plus/icons-vue'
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
const showHighlights = ref(false)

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
