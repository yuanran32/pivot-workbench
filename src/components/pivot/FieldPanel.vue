<template>
  <aside class="panel field-panel">
    <div class="panel-header">
      <div>
        <h2>字段</h2>
        <p>{{ filteredFields.length }} / {{ fields.length }} 个字段</p>
      </div>
    </div>

    <div class="field-toolbar">
      <ElInput
        v-model.trim="keyword"
        clearable
        size="small"
        type="search"
        placeholder="搜索字段"
        aria-label="搜索字段"
      />
      <div
        v-if="fields.length > 0"
        class="field-type-summary"
        aria-label="字段类型统计"
      >
        <span
          v-for="item in typeSummary"
          :key="item.type"
          :class="['type-dot', item.type]"
          :title="`${item.type}: ${item.count}`"
        >
          {{ item.count }}
        </span>
      </div>
    </div>

    <div
      v-if="fields.length === 0"
      class="empty-state"
    >
      导入 CSV 后会在这里显示字段。
    </div>

    <div
      v-else
      class="field-list"
    >
      <div
        v-for="field in filteredFields"
        :key="field.key"
        class="field-item"
        draggable="true"
        @dragstart="handleDragStart($event, field.key)"
      >
        <span class="field-name">{{ field.label }}</span>
        <span :class="['type-badge', field.type]">{{ field.type }}</span>
        <div class="field-actions">
          <ElButton
            size="small"
            title="加入行区域"
            @click="$emit('add-row', field.key)"
          >
            行
          </ElButton>
          <ElButton
            size="small"
            title="加入列区域"
            @click="$emit('add-column', field.key)"
          >
            列
          </ElButton>
          <ElButton
            size="small"
            title="加入值区域"
            @click="$emit('add-value', field.key)"
          >
            值
          </ElButton>
        </div>
      </div>
      <div
        v-if="filteredFields.length === 0"
        class="empty-state"
      >
        没有匹配的字段。
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { FieldMeta } from '../../types/pivot'

const props = defineProps<{
  fields: FieldMeta[]
}>()

defineEmits<{
  'add-row': [field: string]
  'add-column': [field: string]
  'add-value': [field: string]
}>()

const keyword = ref('')
const filteredFields = computed(() => {
  const query = keyword.value.toLowerCase()
  if (!query) {
    return props.fields
  }

  return props.fields.filter((field) => field.label.toLowerCase().includes(query) || field.key.toLowerCase().includes(query))
})
const typeSummary = computed(() => {
  const counts = new Map<FieldMeta['type'], number>()
  for (const field of props.fields) {
    counts.set(field.type, (counts.get(field.type) ?? 0) + 1)
  }

  return Array.from(counts, ([type, count]) => ({ type, count }))
})

function handleDragStart(event: DragEvent, field: string): void {
  if (!event.dataTransfer) {
    return
  }

  event.dataTransfer.effectAllowed = 'copy'
  event.dataTransfer.setData('application/x-pivot-field', field)
  event.dataTransfer.setData('text/plain', field)
}
</script>
