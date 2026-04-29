<template>
  <section class="panel preview-panel">
    <div class="panel-header">
      <div>
        <h2>数据预览</h2>
        <p>{{ rows.length }} 行 · {{ fields.length }} 列</p>
      </div>
    </div>

    <div
      v-if="rows.length === 0"
      class="empty-state"
    >
      选择一个 CSV 文件开始分析。
    </div>
    <div
      v-else
      class="table-wrap compact"
    >
      <table>
        <thead>
          <tr>
            <th
              v-for="field in fields"
              :key="field.key"
            >
              {{ field.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(row, index) in previewRows"
            :key="index"
          >
            <td
              v-for="field in fields"
              :key="field.key"
            >
              {{ formatCell(row[field.key]) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DataRow, FieldMeta } from '../../types/pivot'
import { formatCell } from '../../utils/format'

const props = defineProps<{
  rows: DataRow[]
  fields: FieldMeta[]
}>()

const previewRows = computed(() => props.rows.slice(0, 30))
</script>
