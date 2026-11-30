import data from '../data/china-regions.json'

const regions: Record<string, Record<string, string[]>> = data
const municipalities = new Set(['北京市', '天津市', '上海市', '重庆市'])

/** Region choices are independent of the school directory and work offline. */
export function chinaRegionChoices(field: 'province' | 'city' | 'district', province: string, city: string): string[] {
  if (field === 'province') return Object.keys(regions)
  const cities = regions[province]
  if (!cities) return []
  if (field === 'city') return municipalities.has(province) ? [province] : Object.keys(cities)
  if (municipalities.has(province) && city === province) {
    return [...new Set(Object.values(cities).flat())]
  }
  // Retain compatibility with saved municipality values such as 市辖区 / 县.
  return cities[city] ?? []
}
