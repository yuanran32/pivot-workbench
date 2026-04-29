<template>
  <div
    :class="['config-section', 'drop-zone', { 'drag-over': isDragOver }]"
    @dragover="handleDragOver"
    @dragleave="isDragOver = false"
    @drop="handleDrop($event)"
  >
    <div class="section-title">
      <h3>{{ title }}</h3>
    </div>
    <div
      v-if="items.length === 0"
      class="drop-empty"
    >
      {{ emptyLabel }}
    </div>
    <div
      v-for="(item, index) in items"
      :key="`${item}-${index}`"
      class="bucket-row"
      draggable="true"
      @dragstart="handleItemDragStart($event, index)"
      @dragover="handleDragOver"
      @drop.stop="handleDrop($event, index)"
    >
      <span class="pill">{{ item }}</span>
      <ElButton
        class="icon-button"
        size="small"
        :icon="ArrowUp"
        title="上移"
        @click="$emit('move', index, -1)"
      />
      <ElButton
        class="icon-button"
        size="small"
        :icon="ArrowDown"
        title="下移"
        @click="$emit('move', index, 1)"
      />
      <ElButton
        class="icon-button danger"
        size="small"
        :icon="Close"
        title="移除"
        @click="$emit('remove', index)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ArrowDown, ArrowUp, Close } from '@element-plus/icons-vue'
import { ref } from 'vue'

type ConfigTarget = 'rows' | 'columns'

const props = defineProps<{
  title: string
  items: string[]
  emptyLabel: string
  target: ConfigTarget
}>()

const emit = defineEmits<{
  remove: [index: number]
  move: [index: number, direction: -1 | 1]
  'drop-field': [field: string]
  reorder: [fromIndex: number, toIndex: number]
}>()

const isDragOver = ref(false)

function handleItemDragStart(event: DragEvent, index: number): void {
  if (!event.dataTransfer) {
    return
  }

  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData(
    'application/x-pivot-config',
    JSON.stringify({
      target: props.target,
      index,
    }),
  )
}

function handleDragOver(event: DragEvent): void {
  if (!event.dataTransfer || !hasSupportedDragData(event.dataTransfer)) {
    return
  }

  event.preventDefault()
  isDragOver.value = true
  event.dataTransfer.dropEffect = hasFieldDragData(event.dataTransfer) ? 'copy' : 'move'
}

function handleDrop(event: DragEvent, toIndex = props.items.length): void {
  event.preventDefault()
  isDragOver.value = false

  const field = event.dataTransfer?.getData('application/x-pivot-field') || event.dataTransfer?.getData('text/plain')
  if (field) {
    emit('drop-field', field)
    return
  }

  const rawConfigItem = event.dataTransfer?.getData('application/x-pivot-config')
  if (!rawConfigItem) {
    return
  }

  const configItem = JSON.parse(rawConfigItem) as { target: ConfigTarget; index: number }
  if (configItem.target === props.target) {
    emit('reorder', configItem.index, toIndex)
  }
}

function hasSupportedDragData(dataTransfer: DataTransfer): boolean {
  return Array.from(dataTransfer.types).some((type) => type === 'application/x-pivot-field' || type === 'application/x-pivot-config')
}

function hasFieldDragData(dataTransfer: DataTransfer): boolean {
  return Array.from(dataTransfer.types).includes('application/x-pivot-field')
}
</script>
