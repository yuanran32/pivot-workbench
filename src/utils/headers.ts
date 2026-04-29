export function normalizeHeaders(headers: unknown[]): string[] {
  const seen = new Map<string, number>()
  const used = new Set<string>()

  return headers.map((header, index) => {
    const text = String(header ?? '').trim()
    const base = text.length > 0 ? text : `field_${index + 1}`
    let count = (seen.get(base) ?? 0) + 1
    let normalized = count === 1 ? base : `${base}_${count}`

    while (used.has(normalized)) {
      count += 1
      normalized = `${base}_${count}`
    }

    seen.set(base, count)
    used.add(normalized)
    return normalized
  })
}
