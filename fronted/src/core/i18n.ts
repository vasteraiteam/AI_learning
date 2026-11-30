import { english } from './translations';

export const regions = ['中国', '新加坡', '英国', '美国', '其他'] as const;
export type Locale = 'zh-CN' | 'en-SG' | 'en-GB' | 'en-US';
let currentLocale: Locale = 'zh-CN';

export function localeForRegion(region: string): Locale {
  if (region === '中国' || region === 'China') return 'zh-CN';
  if (region === '新加坡' || region === 'Singapore') return 'en-SG';
  if (region === '英国' || region === 'United Kingdom') return 'en-GB';
  return 'en-US';
}

export function setRegionLocale(region: string) {
  currentLocale = localeForRegion(region);
  document.documentElement.lang = currentLocale;
  document.title = currentLocale === 'zh-CN' ? '爱学纪 · AI 学习空间' : 'Ailo · AI study space';
}

export function getLocale() { return currentLocale; }

function regionalEnglish(value: string) {
  if (currentLocale !== 'en-US') return value;
  return value.replace(/\bfavourites\b/g, 'favorites').replace(/\bfavourite\b/g, 'favorite')
    .replace(/\b[Pp]ersonalised\b/g, word => word[0] === 'P' ? 'Personalized' : 'personalized')
    .replace(/\b[Cc]ustomise\b/g, word => word[0] === 'C' ? 'Customize' : 'customize')
    .replace(/\borganise\b/g, 'organize').replace(/\bcentre\b/g, 'center')
    .replace(/\bMaths\b/g, 'Math').replace(/\bpractise\b/g, 'practice')
    .replace(/\bPractise\b/g, 'Practice').replace(/\blearnt\b/g, 'learned')
    .replace(/\bYear (\d+)\b/g, 'Grade $1').replace(/Primary school/g, 'Elementary school');
}

/** Translate interface strings without mutating stored values or non-text React children. */
export function t<T>(value: T): T {
  if (currentLocale === 'zh-CN' || typeof value !== 'string') return value;
  const trimmed = value.trim();
  let translation = english[trimmed];
  if (!translation) {
    // Dynamic interface labels retain their interpolated names and numbers.
    const patterns: Array<[RegExp, string]> = [
      [/^(\d+) 项待完成$/, '$1 tasks remaining'],
      [/^(\d+) 条学习与成长记录$/, '$1 learning and growth records'],
      [/^(\d+) 门课程$/, '$1 courses'],
      [/^(\d+) 份学习资料$/, '$1 study materials'],
      [/^(\d+) 门$/, '$1 courses'],
      [/^(\d+) 项$/, '$1 items'],
      [/^(\d+) 个$/, '$1 goals'],
      [/^查看讲义第 (\d+) 页$/, 'View material, page $1'],
      [/^· 第 (\d+) 页$/, '· Page $1'],
      [/^上次读到第 (\d+) 页 \/ 共 (\d+) 页$/, 'Last read page $1 / $2'],
      [/^(\d+) 页 · 上次读到第 (\d+) 页$/, '$1 pages · Last read page $2'],
      [/^关联讲义第 (\d+) 页$/, 'Linked material, page $1'],
      [/^第 (\d+) 页$/, 'Page $1'],
      [/^正在绘制第 (\d+) 页…$/, 'Rendering page $1…'],
      [/^无法显示第 (\d+) 页。$/, 'Unable to display page $1.'],
    ];
    for (const [pattern, replacement] of patterns) {
      if (pattern.test(trimmed)) { translation = trimmed.replace(pattern, replacement); break; }
    }
  }
  return (translation ? value.replace(trimmed, regionalEnglish(translation)) : value) as T;
}

export function formatDate(value: Date | string, options?: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(currentLocale, options).format(typeof value === 'string' ? new Date(value) : value);
}

export function weekdayShort(index: number) {
  return currentLocale === 'zh-CN' ? '一二三四五六日'[index] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][index];
}
