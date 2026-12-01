import { describe, expect, it } from 'vitest'
import { assignmentProgress, type Submission } from './collaboration'

describe('assignment progress', () => {
  const submission: Submission = {
    id: 'submission-1', assignmentId: 'assignment-1', studentId: 'student-1',
    text: 'My answer', attachmentIds: [], status: 'submitted', submittedAt: '2026-11-27T09:00:00Z',
  }

  it('distinguishes tasks awaiting submission from submitted and reviewed work', () => {
    expect(assignmentProgress()).toBe('not_submitted')
    expect(assignmentProgress(submission)).toBe('submitted')
    expect(assignmentProgress({ ...submission, status: 'feedback_published' })).toBe('feedback_published')
  })
})
