<template>
  <section class="page-grid dashboard-page">
    <article class="page-card hero-card">
      <div>
        <span class="eyebrow">Overview</span>
        <h2>{{ dataset?.name ?? '尚未导入数据集' }}</h2>
        <p>{{ datasetSummary }}</p>
      </div>
      <RouterLink
        class="page-primary-link"
        to="/workspace"
      >
        进入分析
      </RouterLink>
    </article>

    <article class="page-card metric-card-large">
      <span>数据行数</span>
      <strong>{{ dataset?.rows.length ?? 0 }}</strong>
    </article>
    <article class="page-card metric-card-large">
      <span>字段数量</span>
      <strong>{{ dataset?.fields.length ?? 0 }}</strong>
    </article>
    <article class="page-card metric-card-large">
      <span>模板数量</span>
      <strong>{{ templates.length }}</strong>
    </article>

    <article class="page-card page-card-wide">
      <div class="page-card-title">
        <h3>字段分布</h3>
        <RouterLink to="/datasets">
          查看数据集
        </RouterLink>
      </div>
      <div
        v-if="fieldTypeSummary.length === 0"
        class="page-empty"
      >
        暂无字段信息
      </div>
      <div
        v-else
        class="summary-list"
      >
        <div
          v-for="item in fieldTypeSummary"
          :key="item.type"
          class="summary-row"
        >
          <span>{{ item.type }}</span>
          <strong>{{ item.count }}</strong>
        </div>
      </div>
    </article>

    <article class="page-card">
      <div class="page-card-title">
        <h3>最近模板</h3>
        <RouterLink to="/templates">
          管理模板
        </RouterLink>
      </div>
      <div
        v-if="templates.length === 0"
        class="page-empty"
      >
        暂无保存模板
      </div>
      <div
        v-else
        class="template-mini-list"
      >
        <span
          v-for="template in templates.slice(0, 5)"
          :key="template.id"
        >
          {{ template.name }}
        </span>
      </div>
    </article>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { loadLatestDataset, loadTemplates, type CachedDataset, type PivotTemplate } from '../db/pivotDb'
import type { FieldType } from '../types/pivot'

const dataset = ref<CachedDataset>()
const templates = ref<PivotTemplate[]>([])

const datasetSummary = computed(() => {
  if (!dataset.value) {
    return '导入 CSV 或 Excel 后，概览页会展示最近数据集的规模和字段结构。'
  }

  return `${formatDate(dataset.value.importedAt)} 导入 · ${dataset.value.rows.length} 行 · ${dataset.value.fields.length} 字段`
})
const fieldTypeSummary = computed(() => {
  if (!dataset.value) {
    return []
  }

  const counts = new Map<FieldType, number>()
  for (const field of dataset.value.fields) {
    counts.set(field.type, (counts.get(field.type) ?? 0) + 1)
  }

  return Array.from(counts, ([type, count]) => ({ type, count }))
})

onMounted(async () => {
  dataset.value = await loadLatestDataset()
  templates.value = await loadTemplates()
})

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp)
}
</script>
