<template>
  <section class="panel chart-panel">
    <div class="panel-header">
      <div>
        <h2>图表联动</h2>
        <p v-if="result">
          {{ chartTitle }}
        </p>
        <p v-else>
          等待透视结果
        </p>
      </div>
      <ElSelect
        v-model="chartType"
        size="small"
        class="chart-type-select"
      >
        <ElOption
          v-for="option in chartTypeOptions"
          :key="option.value"
          :label="option.label"
          :value="option.value"
        />
      </ElSelect>
    </div>

    <div
      v-if="!result || result.rows.length === 0"
      class="empty-state"
    >
      生成透视结果后自动绘制图表。
    </div>
    <div
      v-else
      ref="chartEl"
      class="chart-canvas"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import type { BarSeriesOption, LineSeriesOption, PieSeriesOption } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import type { GridComponentOption, LegendComponentOption, TooltipComponentOption } from 'echarts/components'
import { init, use } from 'echarts/core'
import type { ComposeOption, ECharts } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import type { PivotMatrixResult } from '../../types/pivot'
import { formatCell } from '../../utils/format'

type ChartType = 'bar' | 'line' | 'pie'
type ChartOption = ComposeOption<
  | BarSeriesOption
  | LineSeriesOption
  | PieSeriesOption
  | GridComponentOption
  | TooltipComponentOption
  | LegendComponentOption
>

const props = defineProps<{
  result: PivotMatrixResult | null
}>()

const chartEl = ref<HTMLElement | null>(null)
const chartType = ref<ChartType>('bar')
const chartTypeOptions: Array<{ label: string; value: ChartType }> = [
  { label: '柱状图', value: 'bar' },
  { label: '折线图', value: 'line' },
  { label: '饼图', value: 'pie' },
]
let chart: ECharts | null = null
let resizeObserver: ResizeObserver | null = null

use([BarChart, LineChart, PieChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer])

const chartTitle = computed(() => props.result?.columns[0]?.label ?? props.result?.totalColumns[0]?.label ?? '首个指标')

watch(
  () => [props.result, chartType.value] as const,
  () => {
    void nextTick(() => {
      void renderChart()
    })
  },
  { deep: true, immediate: true },
)

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  resizeObserver = null
  chart?.dispose()
})

defineExpose({
  exportPng,
})

async function renderChart(): Promise<void> {
  if (!chartEl.value || !props.result || props.result.rows.length === 0) {
    return
  }

  chart ??= init(chartEl.value)
  ensureResizeObserver()
  chart.setOption(buildOption(props.result), true)
  chart.resize()
}

function ensureResizeObserver(): void {
  if (resizeObserver || !chartEl.value || typeof ResizeObserver === 'undefined') {
    return
  }

  resizeObserver = new ResizeObserver(() => {
    chart?.resize()
  })
  resizeObserver.observe(chartEl.value)
}

async function exportPng(): Promise<void> {
  await renderChart()

  if (!chart) {
    return
  }

  const link = document.createElement('a')
  link.href = chart.getDataURL({
    type: 'png',
    pixelRatio: 2,
    backgroundColor: '#ffffff',
  })
  link.download = 'current-chart.png'
  link.click()
}

function buildOption(result: PivotMatrixResult): ChartOption {
  const source = result.rows.slice(0, 30).map((row) => ({
    name: row.headerValues.join(' / '),
    value: Number(row.values[0] ?? row.totalValues[0] ?? 0),
  }))

  if (chartType.value === 'pie') {
    return {
      tooltip: {
        trigger: 'item',
        valueFormatter: (value) => formatCell(Number(value)),
      },
      legend: {
        bottom: 0,
        type: 'scroll',
      },
      series: [
        {
          type: 'pie',
          radius: ['35%', '65%'],
          center: ['50%', '45%'],
          data: source,
        },
      ],
    }
  }

  return {
    tooltip: {
      trigger: 'axis',
      valueFormatter: (value) => formatCell(Number(value)),
    },
    grid: {
      left: 44,
      right: 18,
      top: 24,
      bottom: 68,
    },
    xAxis: {
      type: 'category',
      data: source.map((item) => item.name),
      axisLabel: {
        interval: 0,
        rotate: 35,
      },
    },
    yAxis: {
      type: 'value',
    },
    series: [
      {
        type: chartType.value,
        smooth: chartType.value === 'line',
        data: source.map((item) => item.value),
      },
    ],
  }
}
</script>
