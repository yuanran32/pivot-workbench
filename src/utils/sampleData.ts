export function createSampleCsv(): string {
  const regions = ['华东', '华北', '华南', '西南']
  const categories = ['办公用品', '数码', '家具']
  const channels = ['线上', '门店', '分销']
  const lines = ['date,region,category,channel,sales,quantity,profit']

  for (let index = 0; index < 240; index += 1) {
    const region = regions[index % regions.length]
    const category = categories[index % categories.length]
    const channel = channels[index % channels.length]
    const sales = 800 + ((index * 73) % 5000)
    const quantity = 1 + (index % 9)
    const profit = Math.round(sales * (0.12 + (index % 7) * 0.015))
    const date = `2026-${String((index % 12) + 1).padStart(2, '0')}-${String((index % 28) + 1).padStart(2, '0')}`
    lines.push(`${date},${region},${category},${channel},${sales},${quantity},${profit}`)
  }

  return lines.join('\n')
}
