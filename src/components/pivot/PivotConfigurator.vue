<template>
  <section class="panel config-panel">
    <div class="panel-header">
      <div>
        <h2>透视配置</h2>
        <p>拖拽字段到 Rows / Columns / Values</p>
      </div>
    </div>

    <div class="config-stack">
      <ConfigBucket
        title="Rows 行"
        target="rows"
        :items="config.rows"
        :empty-label="'拖入维度字段'"
        @remove="(index) => $emit('remove-field', 'rows', index)"
        @move="(index, direction) => $emit('move-field', 'rows', index, direction)"
        @drop-field="(field) => $emit('drop-field', 'rows', field)"
        @reorder="(fromIndex, toIndex) => $emit('reorder-field', 'rows', fromIndex, toIndex)"
      />
      <ConfigBucket
        title="Columns 列"
        target="columns"
        :items="config.columns"
        :empty-label="'拖入列维度，可为空'"
        @remove="(index) => $emit('remove-field', 'columns', index)"
        @move="(index, direction) => $emit('move-field', 'columns', index, direction)"
        @drop-field="(field) => $emit('drop-field', 'columns', field)"
        @reorder="(fromIndex, toIndex) => $emit('reorder-field', 'columns', fromIndex, toIndex)"
      />
    </div>

    <div
      :class="['config-section', 'drop-zone', { 'drag-over': valueDragOver }]"
      @dragover="handleValueDragOver"
      @dragleave="valueDragOver = false"
      @drop="handleValueDrop($event)"
    >
      <div class="section-title">
        <h3>Values 值</h3>
      </div>
      <div
        v-if="config.values.length === 0"
        class="drop-empty"
      >
        添加数值字段或计数字段
      </div>
      <div
        v-for="(value, index) in config.values"
        :key="`${value.field}-${index}`"
        class="value-row"
        draggable="true"
        @dragstart="handleValueDragStart($event, index)"
        @dragover="handleValueDragOver"
        @drop.stop="handleValueDrop($event, index)"
      >
        <span class="pill">{{ value.field }}</span>
        <ElSelect
          :model-value="value.aggregator"
          size="small"
          @change="(aggregator: Aggregator) => updateValueAggregator(index, value, aggregator)"
        >
          <ElOption
            v-for="option in aggregatorOptions"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </ElSelect>
        <ElButton
          class="icon-button"
          size="small"
          :icon="ArrowUp"
          title="上移"
          @click="$emit('move-field', 'values', index, -1)"
        />
        <ElButton
          class="icon-button"
          size="small"
          :icon="ArrowDown"
          title="下移"
          @click="$emit('move-field', 'values', index, 1)"
        />
        <ElButton
          class="icon-button danger"
          size="small"
          :icon="Close"
          title="移除"
          @click="$emit('remove-field', 'values', index)"
        />
      </div>
    </div>

    <div :class="['config-section', 'collapsible-section', { collapsed: !filtersOpen }]">
      <div class="section-title">
        <button
          class="section-toggle"
          type="button"
          @click="filtersOpen = !filtersOpen"
        >
          <span>Filters 筛选</span>
          <span>{{ filtersOpen ? '−' : '+' }}</span>
        </button>
        <ElButton
          v-if="filtersOpen"
          size="small"
          :disabled="fields.length === 0"
          @click="handleAddFilter"
        >
          添加筛选
        </ElButton>
      </div>

      <div v-if="filtersOpen">
        <div
          v-if="config.filters.length === 0"
          class="drop-empty"
        >
          可按文本、数字范围或空值筛选
        </div>
        <div
          v-for="(filter, index) in config.filters"
          :key="index"
          class="filter-row"
        >
          <ElSelect
            :model-value="filter.field"
            size="small"
            @change="(field: string) => updateFilterField(index, filter, field)"
          >
            <ElOption
              v-for="field in fields"
              :key="field.key"
              :label="field.label"
              :value="field.key"
            />
          </ElSelect>
          <ElSelect
            :model-value="filter.operator"
            size="small"
            @change="(operator: FilterOperator) => updateFilterOperator(index, filter, operator)"
          >
            <ElOption
              v-for="option in filterOperatorOptions"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </ElSelect>
          <ElInput
            v-if="filter.operator !== 'notEmpty'"
            :model-value="filter.value ?? ''"
            size="small"
            placeholder="值"
            @input="(value: string) => updateFilterValue(index, filter, value)"
          />
          <ElInput
            v-if="filter.operator === 'between'"
            :model-value="filter.valueTo ?? ''"
            size="small"
            placeholder="结束值"
            @input="(valueTo: string) => updateFilterValueTo(index, filter, valueTo)"
          />
          <ElButton
            class="icon-button danger"
            size="small"
            :icon="Close"
            title="删除筛选"
            @click="$emit('remove-filter', index)"
          />
        </div>
      </div>
    </div>

    <div :class="['config-section', 'collapsible-section', { collapsed: !sortOpen }]">
      <div class="section-title">
        <button
          class="section-toggle"
          type="button"
          @click="sortOpen = !sortOpen"
        >
          <span>Sort 排序</span>
          <span>{{ sortOpen ? '−' : '+' }}</span>
        </button>
      </div>
      <div
        v-if="sortOpen"
        class="sort-row"
      >
        <ElSelect
          :model-value="config.sort.target"
          size="small"
          @change="(target: SortTarget) => updateSortTarget(target)"
        >
          <ElOption
            v-for="option in sortTargetOptions"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </ElSelect>
        <ElSelect
          :model-value="config.sort.direction"
          size="small"
          @change="(direction: SortDirection) => updateSortDirection(direction)"
        >
          <ElOption
            v-for="option in sortDirectionOptions"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </ElSelect>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ArrowDown, ArrowUp, Close } from '@element-plus/icons-vue'
import { ref, watch } from 'vue'
import ConfigBucket from './internal/ConfigBucket.vue'
import type {
  Aggregator,
  FieldMeta,
  FilterConfig,
  FilterOperator,
  PivotConfig,
  SortConfig,
  SortDirection,
  SortTarget,
  ValueConfig,
} from '../../types/pivot'

type ConfigTarget = 'rows' | 'columns' | 'values'

const props = defineProps<{
  fields: FieldMeta[]
  config: PivotConfig
}>()

const emit = defineEmits<{
  'remove-field': [target: 'rows' | 'columns' | 'values', index: number]
  'move-field': [target: 'rows' | 'columns' | 'values', index: number, direction: -1 | 1]
  'drop-field': [target: 'rows' | 'columns', field: string]
  'drop-value': [field: string]
  'reorder-field': [target: 'rows' | 'columns' | 'values', fromIndex: number, toIndex: number]
  'update-value': [index: number, value: ValueConfig]
  'add-filter': []
  'update-filter': [index: number, filter: FilterConfig]
  'remove-filter': [index: number]
  'update-sort': [sort: SortConfig]
}>()

const valueDragOver = ref(false)
const filtersOpen = ref(false)
const sortOpen = ref(false)

watch(
  () => props.config.filters.length,
  (length) => {
    if (length > 0) {
      filtersOpen.value = true
    }
  },
)

const aggregatorOptions: Array<{ label: string; value: Aggregator }> = [
  { label: '求和', value: 'sum' },
  { label: '计数', value: 'count' },
  { label: '平均', value: 'avg' },
  { label: '最小', value: 'min' },
  { label: '最大', value: 'max' },
]

const filterOperatorOptions: Array<{ label: string; value: FilterOperator }> = [
  { label: '包含', value: 'contains' },
  { label: '等于', value: 'equals' },
  { label: '范围', value: 'between' },
  { label: '大于', value: 'gt' },
  { label: '小于', value: 'lt' },
  { label: '非空', value: 'notEmpty' },
]

const sortTargetOptions: Array<{ label: string; value: SortTarget }> = [
  { label: '行标签', value: 'row' },
  { label: '首个指标', value: 'firstValue' },
  { label: '行总计', value: 'total' },
]

const sortDirectionOptions: Array<{ label: string; value: SortDirection }> = [
  { label: '升序', value: 'asc' },
  { label: '降序', value: 'desc' },
]

function updateValueAggregator(index: number, value: ValueConfig, aggregator: Aggregator): void {
  emit('update-value', index, {
    ...value,
    aggregator,
  })
}

function updateFilterField(index: number, filter: FilterConfig, field: string): void {
  emit('update-filter', index, {
    ...filter,
    field,
  })
}

function updateFilterOperator(index: number, filter: FilterConfig, operator: FilterOperator): void {
  emit('update-filter', index, {
    ...filter,
    operator,
  })
}

function updateFilterValue(index: number, filter: FilterConfig, value: string): void {
  emit('update-filter', index, {
    ...filter,
    value,
  })
}

function updateFilterValueTo(index: number, filter: FilterConfig, valueTo: string): void {
  emit('update-filter', index, {
    ...filter,
    valueTo,
  })
}

function updateSortTarget(target: SortTarget): void {
  emit('update-sort', {
    ...props.config.sort,
    target,
  })
}

function updateSortDirection(direction: SortDirection): void {
  emit('update-sort', {
    ...props.config.sort,
    direction,
  })
}

function handleAddFilter(): void {
  filtersOpen.value = true
  emit('add-filter')
}

function handleValueDragStart(event: DragEvent, index: number): void {
  if (!event.dataTransfer) {
    return
  }

  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData(
    'application/x-pivot-config',
    JSON.stringify({
      target: 'values',
      index,
    }),
  )
}

function handleValueDragOver(event: DragEvent): void {
  if (!event.dataTransfer || !hasSupportedDragData(event.dataTransfer)) {
    return
  }

  event.preventDefault()
  valueDragOver.value = true
  event.dataTransfer.dropEffect = hasFieldDragData(event.dataTransfer) ? 'copy' : 'move'
}

function handleValueDrop(event: DragEvent, toIndex = props.config.values.length): void {
  event.preventDefault()
  valueDragOver.value = false

  const field = event.dataTransfer?.getData('application/x-pivot-field') || event.dataTransfer?.getData('text/plain')
  if (field) {
    emit('drop-value', field)
    return
  }

  const rawConfigItem = event.dataTransfer?.getData('application/x-pivot-config')
  if (!rawConfigItem) {
    return
  }

  const configItem = JSON.parse(rawConfigItem) as { target: ConfigTarget; index: number }
  if (configItem.target === 'values') {
    emit('reorder-field', 'values', configItem.index, toIndex)
  }
}

function hasSupportedDragData(dataTransfer: DataTransfer): boolean {
  return Array.from(dataTransfer.types).some((type) => type === 'application/x-pivot-field' || type === 'application/x-pivot-config')
}

function hasFieldDragData(dataTransfer: DataTransfer): boolean {
  return Array.from(dataTransfer.types).includes('application/x-pivot-field')
}
</script>
