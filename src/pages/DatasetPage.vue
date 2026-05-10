<template>
  <section class="page-grid dataset-page">
    <article class="page-card page-card-wide">
      <div class="page-card-title">
        <div>
          <h3>{{ datasetName || '最近数据集' }}</h3>
          <p>{{ datasetMeta }}</p>
        </div>
        <RouterLink to="/workspace">
          打开工作台
        </RouterLink>
      </div>
      <div class="dataset-actions">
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
          @change="handleFileChange"
        >
        <ElButton @click="openExcelPicker">
          导入 Excel
        </ElButton>
        <input
          ref="excelInputRef"
          class="hidden-file-input"
          type="file"
          accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
          @change="handleExcelFileChange"
        >
        <ElButton @click="loadSample">
          示例数据
        </ElButton>
        <ElButton @click="generateBenchmark(10000)">
          压测数据
        </ElButton>
      </div>
    </article>

    <article class="page-card page-card-wide">
      <div class="page-card-title">
        <h3>字段列表</h3>
        <span>{{ fields.length }} 个字段</span>
      </div>
      <div
        v-if="fields.length === 0"
        class="page-empty"
      >
        暂无字段信息
      </div>
      <div
        v-else
        class="field-table"
      >
        <div
          v-for="field in fields"
          :key="field.key"
          class="field-table-row"
        >
          <strong>{{ field.label }}</strong>
          <span>{{ field.type }}</span>
          <span>{{ field.role }}</span>
        </div>
      </div>
    </article>

    <DataPreview
      class="page-preview"
      :rows="rawRows"
      :fields="fields"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import DataPreview from '../components/pivot/DataPreview.vue'
import { usePivotWorkspace } from '../composables/usePivotWorkspace'

const csvInputRef = ref<HTMLInputElement | null>(null)
const excelInputRef = ref<HTMLInputElement | null>(null)
const {
  rawRows,
  fields,
  datasetName,
  datasetSummary,
  handleFileChange,
  handleExcelFileChange,
  loadSample,
  generateBenchmark,
} = usePivotWorkspace()
const datasetMeta = computed(() => {
  if (rawRows.value.length === 0) {
    return '尚未导入数据'
  }

  return datasetSummary.value
})

function openCsvPicker(): void {
  csvInputRef.value?.click()
}

function openExcelPicker(): void {
  excelInputRef.value?.click()
}
</script>
