import type { ParsedSpreadsheet } from './spreadsheet'

const REGIONS = ['华东', '华北', '华南', '西南', '东北', '西北', '华中', '港澳台']
const CATEGORIES = ['办公用品', '数码', '家具', '食品', '服饰', '工具', '耗材', '图书']
const CHANNELS = ['线上', '门店', '分销', '企业购']
const SEGMENTS = ['个人', '中小企业', '大客户', '教育', '政府']

export function generatePerformanceDataset(rowCount: number): ParsedSpreadsheet {
  const headers = [
    'date',
    'region',
    'category',
    'channel',
    'segment',
    'customerId',
    'sales',
    'quantity',
    'profit',
    'discount',
  ]

  const rows = Array.from({ length: rowCount }, (_, index) => {
    const sales = 200 + ((index * 37) % 9800)
    const quantity = 1 + (index % 12)
    const discount = Math.round(((index % 9) * 0.015) * 1000) / 1000
    const profit = Math.round(sales * (0.08 + (index % 11) * 0.006) * (1 - discount))
    const month = (index % 12) + 1
    const day = (index % 28) + 1

    return {
      date: `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      region: REGIONS[index % REGIONS.length],
      category: CATEGORIES[index % CATEGORIES.length],
      channel: CHANNELS[index % CHANNELS.length],
      segment: SEGMENTS[index % SEGMENTS.length],
      customerId: `C${String(index % Math.max(2000, Math.floor(rowCount / 5))).padStart(5, '0')}`,
      sales,
      quantity,
      profit,
      discount,
    }
  })

  return { headers, rows }
}
