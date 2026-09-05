<template>
  <section class="result-workspace">
    <div class="result-head">
      <ElSegmented
        v-model="activeTabModel"
        class="result-tabs"
        size="small"
        :options="resultTabOptions"
      />
      <div
        v-if="result"
        class="performance-badge"
      >
        {{ result.rows.length }} 组 · {{ result.totalRows }} 行 · {{ result.elapsedMs }}ms
      </div>
    </div>

    <PivotResultTable
      v-show="activeTab === 'pivot'"
      :result="result"
      :loading="loading"
      :error="error"
      @render-stats="emit('renderStats', $event)"
    />
    <PivotChart
      v-if="activeTab === 'chart'"
      ref="chartRef"
      :result="result"
    />
    <DataPreview
      v-if="activeTab === 'preview'"
      :rows="rows"
      :fields="fields"
    />
    <PerformancePanel
      v-if="activeTab === 'performance'"
      :metrics="metrics"
      @generate="emit('generate', $event)"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, ref } from 'vue'
import { ElMessage } from 'element-plus/es/components/message/index.mjs'
import 'element-plus/es/components/message/style/css.mjs'
import type { DataRow, FieldMeta, PerformanceMetrics, PivotMatrixResult, PivotResultTab } from '../../types/pivot'
import DataPreview from './DataPreview.vue'
import PivotResultTable from './PivotResultTable.vue'

const props = defineProps<{
  activeTab: PivotResultTab
  result: PivotMatrixResult | null
  loading: boolean
  error: string
  rows: DataRow[]
  fields: FieldMeta[]
  metrics: PerformanceMetrics | null
}>()

const emit = defineEmits<{
  'update:activeTab': [tab: PivotResultTab]
  renderStats: [count: number]
  generate: [rowCount: number]
}>()

const chartRef = ref<{ exportPng: () => Promise<void> } | null>(null)
const resultTabOptions: Array<{ label: string; value: PivotResultTab }> = [
  { label: '透视表', value: 'pivot' },
  { label: '图表', value: 'chart' },
  { label: '原始数据', value: 'preview' },
  { label: '性能', value: 'performance' },
]

const activeTabModel = computed({
  get: () => props.activeTab,
  set: (tab: PivotResultTab) => emit('update:activeTab', tab),
})

const chartComponentPromise = import('./PivotChart.vue')
const PivotChart = defineAsyncComponent(() => chartComponentPromise)
const PerformancePanel = defineAsyncComponent(() => import('./PerformancePanel.vue'))

async function exportChartPng(): Promise<void> {
  if (!props.result || props.result.rows.length === 0) {
    ElMessage.warning('当前没有可导出的透视结果')
    return
  }

  await chartComponentPromise
  await nextTick()

  if (!chartRef.value) {
    ElMessage.warning('图表尚未加载完成，请稍后重试')
    return
  }

  await chartRef.value.exportPng()
}

defineExpose({
  exportChartPng,
})
</script>
