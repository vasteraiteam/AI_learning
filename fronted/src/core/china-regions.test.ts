import { describe, expect, it } from 'vitest'
import { chinaRegionChoices } from './china-regions'

describe('China region choices independent of schools', () => {
  it('provides provinces, multiple cities and their own districts', () => {
    expect(chinaRegionChoices('province', '', '')).toHaveLength(31)
    expect(chinaRegionChoices('city', '广东省', '')).toEqual(expect.arrayContaining(['广州市', '深圳市', '珠海市']))
    expect(chinaRegionChoices('district', '广东省', '深圳市')).toContain('南山区')
    expect(chinaRegionChoices('district', '浙江省', '杭州市')).toContain('西湖区')
    expect(chinaRegionChoices('district', '浙江省', '深圳市')).toEqual([])
  })
  it('offers municipalities as cities and merges their district groups', () => {
    expect(chinaRegionChoices('city', '北京市', '')).toEqual(['北京市'])
    expect(chinaRegionChoices('district', '北京市', '北京市')).toContain('海淀区')
    expect(chinaRegionChoices('district', '重庆市', '重庆市')).toEqual(expect.arrayContaining(['渝中区', '丰都县']))
    expect(chinaRegionChoices('district', '北京市', '市辖区')).toContain('海淀区')
    expect(chinaRegionChoices('city', '不存在的省份', '')).toEqual([])
  })
})
