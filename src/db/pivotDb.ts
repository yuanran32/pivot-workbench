import Dexie, { type Table } from 'dexie'
import type { DataRow, FieldMeta, PivotConfig } from '../types/pivot'

const DATASET_CACHE_KEY = 'frontend-pivot-analysis-workbench:latest-dataset'
const CONFIG_CACHE_KEY = 'frontend-pivot-analysis-workbench:latest-config'
const TEMPLATES_CACHE_KEY = 'frontend-pivot-analysis-workbench:templates'

export interface CachedDataset {
  id: string
  name: string
  rows: DataRow[]
  fields: FieldMeta[]
  importedAt: number
}

export interface CachedConfig {
  id: string
  datasetId: string
  config: PivotConfig
  updatedAt: number
}

export interface PivotTemplate {
  id: string
  name: string
  config: PivotConfig
  createdAt: number
  updatedAt: number
}

class PivotDb extends Dexie {
  datasets!: Table<CachedDataset, string>
  configs!: Table<CachedConfig, string>
  templates!: Table<PivotTemplate, string>

  constructor() {
    super('frontend-pivot-analysis-workbench')
    this.version(1).stores({
      datasets: 'id, importedAt',
      configs: 'id, datasetId, updatedAt',
    })
    this.version(2).stores({
      datasets: 'id, importedAt',
      configs: 'id, datasetId, updatedAt',
      templates: 'id, updatedAt',
    })
  }
}

export const pivotDb = new PivotDb()

export async function saveLatestDataset(dataset: CachedDataset): Promise<void> {
  const plainDataset = clonePlain(dataset)
  saveLocal(DATASET_CACHE_KEY, plainDataset)

  try {
    await pivotDb.datasets.put(plainDataset)
  } catch {
    // localStorage fallback above keeps refresh recovery available for small datasets.
  }
}

export async function loadLatestDataset(): Promise<CachedDataset | undefined> {
  try {
    const indexedDbDataset = await pivotDb.datasets.orderBy('importedAt').last()
    if (indexedDbDataset) {
      return indexedDbDataset
    }
  } catch {
    // Fall through to localStorage.
  }

  return loadLocal<CachedDataset>(DATASET_CACHE_KEY)
}

export async function saveLatestConfig(datasetId: string, config: PivotConfig): Promise<void> {
  const plainConfig = clonePlain({
    id: 'latest',
    datasetId,
    config,
    updatedAt: Date.now(),
  })

  saveLocal(CONFIG_CACHE_KEY, plainConfig)

  try {
    await pivotDb.configs.put(plainConfig)
  } catch {
    // localStorage fallback above keeps refresh recovery available for small configs.
  }
}

export async function loadLatestConfig(datasetId: string): Promise<PivotConfig | undefined> {
  let cached: CachedConfig | undefined

  try {
    cached = await pivotDb.configs.get('latest')
  } catch {
    cached = undefined
  }

  cached ??= loadLocal<CachedConfig>(CONFIG_CACHE_KEY)
  return cached?.datasetId === datasetId ? cached.config : undefined
}

export async function saveTemplate(name: string, config: PivotConfig): Promise<PivotTemplate> {
  const templates = await loadTemplates()
  const existing = templates.find((template) => template.name === name)
  const now = Date.now()
  const template: PivotTemplate = clonePlain({
    id: existing?.id ?? crypto.randomUUID(),
    name,
    config,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  })
  const nextTemplates = [template, ...templates.filter((item) => item.id !== template.id)]

  saveLocal(TEMPLATES_CACHE_KEY, nextTemplates)

  try {
    await pivotDb.templates.put(template)
  } catch {
    // localStorage fallback above keeps templates available if IndexedDB is blocked.
  }

  return template
}

export async function loadTemplates(): Promise<PivotTemplate[]> {
  try {
    const templates = await pivotDb.templates.orderBy('updatedAt').reverse().toArray()
    if (templates.length > 0) {
      return templates
    }
  } catch {
    // Fall through to localStorage.
  }

  return loadLocal<PivotTemplate[]>(TEMPLATES_CACHE_KEY) ?? []
}

export async function deleteTemplate(id: string): Promise<void> {
  const templates = (await loadTemplates()).filter((template) => template.id !== id)
  saveLocal(TEMPLATES_CACHE_KEY, templates)

  try {
    await pivotDb.templates.delete(id)
  } catch {
    // localStorage fallback already updated.
  }
}

export async function renameTemplate(id: string, name: string): Promise<PivotTemplate | undefined> {
  const templates = await loadTemplates()
  const current = templates.find((template) => template.id === id)

  if (!current) {
    return undefined
  }

  const updated: PivotTemplate = clonePlain({
    ...current,
    name,
    updatedAt: Date.now(),
  })
  const nextTemplates = [updated, ...templates.filter((template) => template.id !== id)]
  saveLocal(TEMPLATES_CACHE_KEY, nextTemplates)

  try {
    await pivotDb.templates.put(updated)
  } catch {
    // localStorage fallback already updated.
  }

  return updated
}

export async function clearAllCache(): Promise<void> {
  localStorage.removeItem(DATASET_CACHE_KEY)
  localStorage.removeItem(CONFIG_CACHE_KEY)
  localStorage.removeItem(TEMPLATES_CACHE_KEY)

  try {
    await pivotDb.delete()
    await pivotDb.open()
  } catch {
    // Cache clearing should not block the UI if IndexedDB is unavailable.
  }
}

function clonePlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function saveLocal<T>(key: string, value: T): void {
  if (typeof localStorage === 'undefined') {
    return
  }

  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Large datasets can exceed localStorage quota; IndexedDB remains the primary cache.
  }
}

function loadLocal<T>(key: string): T | undefined {
  if (typeof localStorage === 'undefined') {
    return undefined
  }

  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : undefined
  } catch {
    return undefined
  }
}
