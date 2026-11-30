type BookScope = { grade: string; applicableGrades?: string[] }
type BookVersion = { publisher: string; series?: string; edition: string }

export const matchesTextbookGrade = (book: BookScope, grade: string) => book.grade === grade || Boolean(book.applicableGrades?.includes(grade))
export const textbookVersion = (book: BookVersion) => book.series ? `${book.series} · ${book.publisher} · ${book.edition}` : book.publisher
