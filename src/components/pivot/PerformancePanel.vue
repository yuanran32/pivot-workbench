<template>
  <section class="panel performance-panel">
    <div class="panel-header">
      <div>
        <h2>性能测试</h2>
        <p>生成大数据集并复用当前 Worker 透视链路</p>
      </div>
    </div>

    <div class="performance-body">
      <div class="benchmark-actions">
        <ElButton
          v-for="size in sizes"
          :key="size"
          @click="$emit('generate', size)"
        >
          生成 {{ formatCount(size) }} 行
        </ElButton>
      </div>

      <div
        v-if="!metrics"
        class="empty-state"
      >
        选择一个数据量后，会显示生成、导入建模、Worker 计算和渲染指标。
      </div>

      <div
        v-else
        class="metric-grid"
      >
        <div class="metric-card">
          <span>数据规模</span>
          <strong>{{ formatCount(metrics.rows) }} 行</strong>
          <small>{{ metrics.fields }} 个字段</small>
        </div>
        <div class="metric-card">
          <span>生成耗时</span>
          <strong>{{ formatMs(metrics.generationMs) }}</strong>
          <small>构造测试数据</small>
        </div>
        <div class="metric-card">
          <span>导入耗时</span>
          <strong>{{ formatMs(metrics.importMs) }}</strong>
          <small>字段推断 + Worker 初始化</small>
        </div>
        <div class="metric-card">
          <span>计算耗时</span>
          <strong>{{ metrics.computeMs === null ? '-' : formatMs(metrics.computeMs) }}</strong>
          <small>Worker 聚合计算</small>
        </div>
        <div class="metric-card">
          <span>结果分组</span>
          <strong>{{ metrics.resultGroups ?? '-' }}</strong>
          <small>透视矩阵行数</small>
        </div>
        <div class="metric-card">
          <span>实际渲染行</span>
          <strong>{{ metrics.renderedRows ?? '-' }}</strong>
          <small>虚拟滚动可见行</small>
        </div>
      </div>

      <div class="performance-note">
        压测默认配置为：region + customerId 作为行维度，channel 作为列维度，sales 求和、profit 平均。
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { PerformanceMetrics } from '../../types/pivot'

defineProps<{
  metrics: PerformanceMetrics | null
}>()

defineEmits<{
  generate: [rowCount: number]
}>()

const sizes = [10_000, 50_000, 100_000]

function formatCount(value: number): string {
  return new Intl.NumberFormat('zh-CN').format(value)
}

function formatMs(value: number): string {
  return `${Math.round(value * 100) / 100}ms`
}
</script>
