<template>
  <main class="app-shell compact-workspace">
    <section class="workspace-statusbar panel">
      <div class="workspace-dataset-status">
        <h2>{{ rawRows.length > 0 ? datasetName : '尚未选择数据集' }}</h2>
        <p>{{ workspaceSummary }}</p>
      </div>
      <div class="workspace-actions">
        <RouterLink
          class="workspace-link-button"
          to="/datasets"
        >
          切换数据集
        </RouterLink>
        <ElButton
          v-if="rawRows.length === 0"
          @click="handleQuickDemo"
        >
          使用示例数据
        </ElButton>
        <ElDropdown
          trigger="click"
          @command="handleTemplateCommand"
        >
          <ElButton :disabled="rawRows.length === 0">
            {{ selectedTemplateLabel }}
          </ElButton>
          <template #dropdown>
            <ElDropdownMenu>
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
                :command="template.id"
              >
                {{ template.name }}
              </ElDropdownItem>
            </ElDropdownMenu>
          </template>
        </ElDropdown>
        <ElButton
          :disabled="rawRows.length === 0"
          @click="saveTemplateFromPrompt"
        >
          保存模板
        </ElButton>
        <ElDropdown
          trigger="click"
          @command="handleExportCommand"
        >
          <ElButton :disabled="rawRows.length === 0 && !pivotResult">
            导出
          </ElButton>
          <template #dropdown>
            <ElDropdownMenu>
              <ElDropdownItem
                command="pivot-csv"
                :disabled="!pivotResult"
              >
                透视结果 CSV
              </ElDropdownItem>
              <ElDropdownItem
                command="pivot-xlsx"
                :disabled="!pivotResult"
              >
                透视结果 Excel
              </ElDropdownItem>
              <ElDropdownItem
                command="raw-csv"
                :disabled="rawRows.length === 0"
              >
                原始数据 CSV
              </ElDropdownItem>
              <ElDropdownItem
                command="raw-xlsx"
                :disabled="rawRows.length === 0"
              >
                原始数据 Excel
              </ElDropdownItem>
              <ElDropdownItem
                command="chart-png"
                :disabled="!pivotResult"
              >
                当前图表 PNG
              </ElDropdownItem>
            </ElDropdownMenu>
          </template>
        </ElDropdown>
        <ElButton
          type="primary"
          :disabled="rawRows.length === 0"
          @click="agentDrawerOpen = true"
        >
          AI 分析
        </ElButton>
      </div>
    </section>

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

    <Teleport to="body">
      <div
        v-if="agentDrawerOpen"
        class="drawer-backdrop"
        @click.self="agentDrawerOpen = false"
      >
        <aside
          class="ai-drawer"
          aria-label="AI 分析助手"
        >
          <div class="ai-drawer-head">
            <div>
              <h2>AI 分析助手</h2>
              <p>{{ rawRows.length }} 行 / {{ fields.length }} 字段</p>
            </div>
            <ElButton
              size="small"
              @click="agentDrawerOpen = false"
            >
              关闭
            </ElButton>
          </div>
          <AgentPanel
            class="ai-drawer-panel"
            :dataset-name="datasetName"
            :dataset-id="datasetId"
            :is-result-for="isResultFor"
            :rows="rawRows"
            :fields="fields"
            :pivot-config="pivotConfig"
            :pivot-result="pivotResult"
            @apply-config="applyAgentConfig"
          />
        </aside>
      </div>
    </Teleport>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AgentPanel from '../components/agent/AgentPanel.vue'
import FieldPanel from '../components/pivot/FieldPanel.vue'
import PivotConfigurator from '../components/pivot/PivotConfigurator.vue'
import PivotResultWorkspace from '../components/pivot/PivotResultWorkspace.vue'
import { usePivotWorkspace } from '../composables/usePivotWorkspace'

type ExportCommand = 'pivot-csv' | 'pivot-xlsx' | 'raw-csv' | 'raw-xlsx' | 'chart-png'
type WorkspacePane = 'fields' | 'config' | 'result'

const activePane = ref<WorkspacePane>('result')
const agentDrawerOpen = ref(false)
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
  datasetId,
  datasetName,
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
  loadSample,
  handleExportPivot,
  handleExportPivotXlsx,
  handleExportRaw,
  handleExportRawXlsx,
  handleSaveTemplate,
  handleApplyTemplate,
  generateBenchmark,
  applyAgentConfig,
  isResultFor,
} = usePivotWorkspace()
const workspaceSummary = computed(() => {
  if (rawRows.value.length === 0) {
    return '请先从数据集页导入或选择数据。'
  }

  const resultText = pivotResult.value ? ` · ${pivotResult.value.rows.length} 组 · ${pivotResult.value.elapsedMs}ms` : ''
  return `${rawRows.value.length} 行 · ${fields.value.length} 字段${resultText}`
})
const selectedTemplateLabel = computed(() => {
  const selected = templates.value.find((template) => template.id === selectedTemplateId.value)
  return selected?.name ?? '应用模板'
})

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

function handleTemplateCommand(command: string | number | object): void {
  const id = String(command)
  if (!id || id === 'noop') {
    return
  }

  selectedTemplateId.value = id
  handleApplyTemplate()
}

async function saveTemplateFromPrompt(): Promise<void> {
  const fallbackName = templateName.value || `分析模板 ${new Date().toLocaleDateString('zh-CN')}`
  const name = window.prompt('保存为模板', fallbackName)?.trim()
  if (!name) {
    return
  }

  templateName.value = name
  await handleSaveTemplate()
}

async function handleExportCommand(command: string | number | object): Promise<void> {
  switch (String(command) as ExportCommand) {
    case 'pivot-csv':
      handleExportPivot()
      break
    case 'pivot-xlsx':
      await handleExportPivotXlsx()
      break
    case 'raw-csv':
      handleExportRaw()
      break
    case 'raw-xlsx':
      await handleExportRawXlsx()
      break
    case 'chart-png':
      await handleExportChartPng()
      break
  }
}
</script>
