/** Shared domain contract for the planned collaboration API. IDs are opaque server IDs. */
export type Role = 'student' | 'parent' | 'teacher'
export type RelationshipStatus = 'pending' | 'active' | 'revoked'
export type AssignmentStatus = 'draft' | 'published' | 'closed'
export type SubmissionStatus = 'submitted' | 'feedback_published'
export type GuardianScope = 'assignment_progress' | 'published_feedback'

export interface Account {
  id: string
  displayName: string
  roles: Role[]
}

export interface Classroom {
  id: string
  name: string
  teacherId: string
  createdAt: string
}

export interface ClassMembership {
  classroomId: string
  studentId: string
  status: RelationshipStatus
}

export interface GuardianRelationship {
  id: string
  studentId: string
  parentId: string
  status: RelationshipStatus
  scopes: GuardianScope[]
  updatedAt: string
}

export interface Assignment {
  id: string
  classroomId: string
  teacherId: string
  title: string
  instructions: string
  status: AssignmentStatus
  dueAt: string | null
  attachmentIds: string[]
  createdAt: string
  publishedAt: string | null
}

export interface Submission {
  id: string
  assignmentId: string
  studentId: string
  text: string
  attachmentIds: string[]
  status: SubmissionStatus
  submittedAt: string
}

export interface PublishedFeedback {
  id: string
  submissionId: string
  teacherId: string
  text: string
  publishedAt: string
}

/** Display state only; the server must derive and authorise it independently. */
export function assignmentProgress(submission?: Submission): 'not_submitted' | SubmissionStatus {
  return submission?.status ?? 'not_submitted'
}
