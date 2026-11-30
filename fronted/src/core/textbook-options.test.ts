import { expect, test } from 'vitest'
import { matchesTextbookGrade, textbookVersion } from './textbook-options'

test('versions from the same publisher remain distinct by series and revision', () => {
  const base={publisher:'人民教育出版社',series:'人教版',edition:'2022年课标修订'}
  expect(textbookVersion(base)).not.toBe(textbookVersion({...base,edition:'版次待核对'}))
  expect(textbookVersion(base)).not.toBe(textbookVersion({...base,series:'人教A版'}))
  expect(textbookVersion({publisher:'手动录入出版社',edition:'第一版'})).toBe('手动录入出版社')
})

test('a shared high-school book matches its explicit range without leaking into junior grades', () => {
  const book={grade:'高中年级',applicableGrades:['高一','高二','高三']}
  expect(matchesTextbookGrade(book,'高三')).toBe(true)
  expect(matchesTextbookGrade(book,'九年级')).toBe(false)
  expect(matchesTextbookGrade({grade:'七年级'},'八年级')).toBe(false)
})
