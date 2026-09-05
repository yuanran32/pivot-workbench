import Dexie, { type Table } from 'dexie'
import type { DataRow, FieldMeta, PivotConfig } from '../types/pivot'

const DATASET_CACHE_KEY = 'frontend-pivot-analysis-workbench:latest-dataset'
const CONFIG_CACHE_KEY = 'frontend-pivot-analysis-workbench:latest-config'
const TEMPLATES_CACHE_KEY = 'frontend-pivot-analysis-workbench:templates'
const MAX_LOCAL_DATASET_ROWS = 20_000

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

let indexedDbState: Promise<boolean> | null = null

function ensureIndexedDb(): Promise<boolean> {
  indexedDbState ??= pivotDb
    .open()
    .then(async () => {
      try {
        await migrateLocalStorage()
      } catch {
        // Migration failure must not disable IndexedDB; legacy keys stay for a retry.
      }
      return true
    })
    .catch(() => false)

  return indexedDbState
}

async function migrateLocalStorage(): Promise<void> {
  const legacyDataset = loadLocal<CachedDataset>(DATASET_CACHE_KEY)
  if (legacyDataset) {
    await pivotDb.datasets.put(legacyDataset)
    localStorage.removeItem(DATASET_CACHE_KEY)
  }

  const legacyConfig = loadLocal<CachedConfig>(CONFIG_CACHE_KEY)
  if (legacyConfig) {
    await pivotDb.configs.put(legacyConfig)
    localStorage.removeItem(CONFIG_CACHE_KEY)
  }

  const legacyTemplates = loadLocal<PivotTemplate[]>(TEMPLATES_CACHE_KEY)
  if (legacyTemplates && legacyTemplates.length > 0) {
    await pivotDb.templates.bulkPut(legacyTemplates)
    localStorage.removeItem(TEMPLATES_CACHE_KEY)
  }
}

export async function saveLatestDataset(dataset: CachedDataset): Promise<void> {
  const plainDataset = clonePlain(dataset)

  if (await ensureIndexedDb()) {
    try {
      await pivotDb.transaction('rw', pivotDb.datasets, async () => {
        await pivotDb.datasets.put(plainDataset)
        await pivotDb.datasets.where('id').notEqual(plainDataset.id).delete()
      })
      return
    } catch {
      // IndexedDB write failed (quota etc.); fall back to localStorage below.
    }
  }

  saveLocal(DATASET_CACHE_KEY, plainDataset, plainDataset.rows.length <= MAX_LOCAL_DATASET_ROWS)
}

export async function loadLatestDataset(): Promise<CachedDataset | undefined> {
  if (await ensureIndexedDb()) {
    try {
      return await pivotDb.datasets.orderBy('importedAt').last()
    } catch {
      return undefined
    }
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

  if (await ensureIndexedDb()) {
    try {
      await pivotDb.configs.put(plainConfig)
      return
    } catch {
      // Fall back to localStorage below.
    }
  }

  saveLocal(CONFIG_CACHE_KEY, plainConfig)
}

export async function loadLatestConfig(datasetId: string): Promise<PivotConfig | undefined> {
  let cached: CachedConfig | undefined

  if (await ensureIndexedDb()) {
    try {
      cached = await pivotDb.configs.get('latest')
    } catch {
      cached = undefined
    }
  } else {
    cached = loadLocal<CachedConfig>(CONFIG_CACHE_KEY)
  }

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

  if (await ensureIndexedDb()) {
    try {
      await pivotDb.templates.put(template)
      return template
    } catch {
      // Fall back to localStorage below.
    }
  }

  saveLocal(TEMPLATES_CACHE_KEY, [template, ...templates.filter((item) => item.id !== template.id)])
  return template
}

export async function loadTemplates(): Promise<PivotTemplate[]> {
  if (await ensureIndexedDb()) {
    try {
      return await pivotDb.templates.orderBy('updatedAt').reverse().toArray()
    } catch {
      return []
    }
  }

  return loadLocal<PivotTemplate[]>(TEMPLATES_CACHE_KEY) ?? []
}

export async function deleteTemplate(id: string): Promise<void> {
  if (await ensureIndexedDb()) {
    try {
      await pivotDb.templates.delete(id)
    } catch {
      // The UI list is already updated; a failed delete resurfaces after reload.
    }
    return
  }

  const templates = (await loadTemplates()).filter((template) => template.id !== id)
  saveLocal(TEMPLATES_CACHE_KEY, templates)
}

export async function renameTemplate(id: string, name: string): Promise<PivotTemplate | undefined> {
  if (await ensureIndexedDb()) {
    try {
      const current = await pivotDb.templates.get(id)
      if (!current) {
        return undefined
      }

      const updated: PivotTemplate = clonePlain({
        ...current,
        name,
        updatedAt: Date.now(),
      })
      await pivotDb.templates.put(updated)
      return updated
    } catch {
      return undefined
    }
  }

  const templates = loadLocal<PivotTemplate[]>(TEMPLATES_CACHE_KEY) ?? []
  const current = templates.find((template) => template.id === id)
  if (!current) {
    return undefined
  }

  const updated: PivotTemplate = clonePlain({
    ...current,
    name,
    updatedAt: Date.now(),
  })
  saveLocal(TEMPLATES_CACHE_KEY, templates.map((template) => (template.id === id ? updated : template)))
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

  indexedDbState = null
}

function clonePlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function saveLocal<T>(key: string, value: T, allowWrite = true): void {
  if (typeof localStorage === 'undefined') {
    return
  }

  if (!allowWrite) {
    console.warn('[pivotDb] 数据集超过本地缓存上限，已跳过 localStorage 备份。')
    return
  }

  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Quota errors are expected for large payloads; IndexedDB remains primary when healthy.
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
