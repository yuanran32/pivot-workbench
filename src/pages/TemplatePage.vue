<template>
  <section class="page-grid template-page">
    <article class="page-card page-card-wide">
      <div class="page-card-title">
        <div>
          <h3>模板库</h3>
          <p>{{ templates.length }} 个已保存模板</p>
        </div>
        <RouterLink to="/workspace">
          新建分析
        </RouterLink>
      </div>
    </article>

    <article
      v-if="templates.length === 0"
      class="page-card page-card-wide page-empty"
    >
      暂无模板
    </article>

    <article
      v-for="template in templates"
      v-else
      :key="template.id"
      class="page-card template-card"
    >
      <div>
        <h3>{{ template.name }}</h3>
        <p>更新于 {{ formatDate(template.updatedAt) }}</p>
      </div>
      <div class="config-tags">
        <span>Rows {{ template.config.rows.length }}</span>
        <span>Columns {{ template.config.columns.length }}</span>
        <span>Values {{ template.config.values.length }}</span>
        <span>Filters {{ template.config.filters.length }}</span>
      </div>
    </article>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { loadTemplates, type PivotTemplate } from '../db/pivotDb'

const templates = ref<PivotTemplate[]>([])

onMounted(async () => {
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
