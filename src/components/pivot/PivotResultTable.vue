<template>
  <section class="panel result-panel">
    <div class="panel-header">
      <div>
        <h2>透视结果</h2>
        <p v-if="result">
          {{ result.rows.length }} 组 · {{ result.totalRows }} 行参与计算 · {{ result.elapsedMs }}ms
        </p>
        <p v-else>
          等待配置生成结果
        </p>
      </div>
      <div class="status-area">
        <div
          v-if="result"
          class="result-tools"
        >
          <ElSelect
            v-model="formatMode"
            size="small"
            class="format-mode-select"
          >
            <ElOption
              v-for="option in formatModeOptions"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </ElSelect>
          <ElInputNumber
            v-if="formatMode === 'top'"
            v-model.number="topN"
            size="small"
            :min="1"
            :max="50"
            controls-position="right"
          />
          <ElInputNumber
            v-if="formatMode === 'threshold'"
            v-model.number="threshold"
            size="small"
            controls-position="right"
          />
        </div>
        <span
          v-if="loading"
          class="status loading"
        >计算中</span>
        <span
          v-else-if="error"
          class="status error"
        >{{ error }}</span>
      </div>
    </div>

    <div
      v-if="!result && !loading"
      class="empty-state"
    >
      导入数据并选择 Rows / Values 后生成透视表。
    </div>

    <div
      v-else-if="result"
      ref="scrollEl"
      class="virtual-table"
      @scroll="onScroll"
    >
      <table :style="{ minWidth: tableMinWidth }">
        <thead>
          <tr>
            <th
              v-for="(header, index) in result.rowHeaders"
              :key="`row-header-${index}`"
              class="sticky-left row-header"
              :style="rowHeaderStyle(index)"
            >
              {{ header }}
            </th>
            <th
              v-for="column in result.columns"
              :key="column.key"
            >
              {{ column.label }}
            </th>
            <th
              v-for="column in result.totalColumns"
              :key="column.key"
              class="total-cell"
            >
              {{ column.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr :style="{ height: `${topSpacer}px` }">
            <td :colspan="tableColumnCount" />
          </tr>
          <tr
            v-for="row in visibleRows"
            :key="row.key"
          >
            <th
              v-for="(header, index) in paddedHeaders(row.headerValues)"
              :key="`${row.key}-${index}`"
              class="sticky-left row-header"
              :style="rowHeaderStyle(index)"
            >
              {{ header }}
            </th>
            <td
              v-for="(value, index) in row.values"
              :key="`${row.key}-${index}`"
              :class="cellClass(value)"
              :style="cellStyle(value)"
            >
              {{ formatCell(value) }}
            </td>
            <td
              v-for="(value, index) in row.totalValues"
              :key="`${row.key}-total-${index}`"
              class="total-cell"
              :class="cellClass(value)"
              :style="cellStyle(value)"
            >
              {{ formatCell(value) }}
            </td>
          </tr>
          <tr :style="{ height: `${bottomSpacer}px` }">
            <td :colspan="tableColumnCount" />
          </tr>
          <tr class="grand-total-row">
            <th
              class="sticky-left row-header"
              :style="rowHeaderStyle(0)"
              :colspan="result.rowHeaders.length"
            >
              总计
            </th>
            <td
              v-for="(value, index) in result.columnTotals"
              :key="`column-total-${index}`"
              class="total-cell"
              :class="cellClass(value)"
              :style="cellStyle(value)"
            >
              {{ formatCell(value) }}
            </td>
            <td
              v-for="(value, index) in result.grandTotalValues"
              :key="`grand-total-${index}`"
              class="total-cell"
              :class="cellClass(value)"
              :style="cellStyle(value)"
            >
              {{ formatCell(value) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PivotMatrixResult } from '../../types/pivot'
import { formatCell } from '../../utils/format'

const ROW_HEIGHT = 32
const ROW_HEADER_WIDTH = 132
const BUFFER = 10
type FormatMode = 'none' | 'heatmap' | 'top' | 'threshold'

const props = defineProps<{
  result: PivotMatrixResult | null
  loading: boolean
  error: string
}>()

const emit = defineEmits<{
  'render-stats': [visibleRows: number]
}>()

const scrollTop = ref(0)
const viewportHeight = ref(520)
const scrollEl = ref<HTMLElement | null>(null)
const formatMode = ref<FormatMode>('none')
const formatModeOptions: Array<{ label: string; value: FormatMode }> = [
  { label: '无格式', value: 'none' },
  { label: '热力色', value: 'heatmap' },
  { label: 'Top N', value: 'top' },
  { label: '阈值', value: 'threshold' },
]
const threshold = ref(0)
const topN = ref(5)

const startIndex = computed(() => Math.max(0, Math.floor(scrollTop.value / ROW_HEIGHT) - BUFFER))
const visibleCount = computed(() => Math.ceil(viewportHeight.value / ROW_HEIGHT) + BUFFER * 2)
const visibleRows = computed(() => props.result?.rows.slice(startIndex.value, startIndex.value + visibleCount.value) ?? [])
const topSpacer = computed(() => startIndex.value * ROW_HEIGHT)
const bottomSpacer = computed(() => {
  const total = props.result?.rows.length ?? 0
  const renderedEnd = Math.min(total, startIndex.value + visibleCount.value)
  return Math.max(0, (total - renderedEnd) * ROW_HEIGHT)
})
const tableMinWidth = computed(() => {
  const columns =
    (props.result?.columns.length ?? 0) +
    (props.result?.totalColumns.length ?? 0) +
    (props.result?.rowHeaders.length ?? 0)
  return `${Math.max(720, columns * 132)}px`
})
const tableColumnCount = computed(
  () => (props.result?.rowHeaders.length ?? 0) + (props.result?.columns.length ?? 0) + (props.result?.totalColumns.length ?? 0),
)
const numericValues = computed(() => {
  if (!props.result) {
    return []
  }

  return [
    ...props.result.rows.flatMap((row) => [...row.values, ...row.totalValues]),
    ...props.result.columnTotals,
    ...props.result.grandTotalValues,
  ].filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
})
const maxValue = computed(() => {
  let max = 0
  for (const value of numericValues.value) {
    if (value > max) {
      max = value
    }
  }
  return max
})
const minValue = computed(() => {
  let min = 0
  for (const value of numericValues.value) {
    if (value < min) {
      min = value
    }
  }
  return min
})
const topCutoff = computed(() => {
  const sorted = [...numericValues.value].sort((left, right) => right - left)
  return sorted[Math.max(0, topN.value - 1)] ?? Number.POSITIVE_INFINITY
})

watch(
  visibleRows,
  (rows) => {
    emit('render-stats', rows.length)
  },
  { immediate: true },
)

function onScroll(event: Event): void {
  const target = event.target as HTMLElement
  scrollTop.value = target.scrollTop
  viewportHeight.value = target.clientHeight
}

function paddedHeaders(values: string[]): string[] {
  const size = props.result?.rowHeaders.length ?? values.length
  return Array.from({ length: size }, (_, index) => values[index] ?? '')
}

function rowHeaderStyle(index: number): Record<string, string> {
  return {
    left: `${index * ROW_HEADER_WIDTH}px`,
    width: `${ROW_HEADER_WIDTH}px`,
    minWidth: `${ROW_HEADER_WIDTH}px`,
    maxWidth: `${ROW_HEADER_WIDTH}px`,
  }
}

function cellClass(value: number | string | null): Record<string, boolean> {
  return {
    'numeric-cell': typeof value === 'number',
    'formatted-cell': isFormatted(value),
    'top-cell': formatMode.value === 'top' && typeof value === 'number' && value >= topCutoff.value,
    'threshold-cell': formatMode.value === 'threshold' && typeof value === 'number' && value > threshold.value,
  }
}

function cellStyle(value: number | string | null): Record<string, string> | undefined {
  if (formatMode.value !== 'heatmap' || typeof value !== 'number') {
    return undefined
  }

  const range = maxValue.value - minValue.value
  const ratio = range <= 0 ? 0.5 : (value - minValue.value) / range
  return {
    backgroundColor: `rgba(15, 118, 110, ${0.1 + ratio * 0.45})`,
  }
}

function isFormatted(value: number | string | null): boolean {
  return (
    formatMode.value === 'heatmap' ||
    (formatMode.value === 'top' && typeof value === 'number' && value >= topCutoff.value) ||
    (formatMode.value === 'threshold' && typeof value === 'number' && value > threshold.value)
  )
}
</script>
