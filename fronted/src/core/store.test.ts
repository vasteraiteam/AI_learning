import { describe, expect, it } from 'vitest'
import { applyDecision, completeProposal, initialData } from './store'
import type { Data, Proposal } from './store'

const source = { courseId: 'course', materialId: 'pdf', page: 3, noteId: 'note' }
function pending(kind: Proposal['kind'] = 'review'): Data {
  return { ...initialData(), proposals: [{ id: 'review', title: '期中复习', body: '做五道题', status: 'pending', createdAt: '2026-11-21', kind, source }] }
}
describe('Agent 写入确认', () => {
  it('重复确认和执行只创建一份 Today 任务，保留证据来源', () => {
    const data = applyDecision(pending(), 'review', 'approve')
    expect(data.tasks).toHaveLength(0)
    expect(applyDecision(data, 'review', 'approve')).toBe(data)
    const after = completeProposal(data, 'review')
    expect(completeProposal(after, 'review')).toBe(after)
    expect(after.tasks).toMatchObject([{ proposalId: 'review', source }])
  })
  it('拒绝后不能执行，也不会改动任务清单', () => {
    const data = applyDecision(pending(), 'review', 'reject')
    expect(data.proposals[0].status).toBe('rejected')
    expect(completeProposal(data, 'review').tasks).toEqual([])
    expect(applyDecision(data, 'review', 'approve')).toBe(data)
  })
  it('归档操作保留原讲义页码，且不会新建 Today 任务', () => {
    const data = completeProposal(applyDecision(pending('archive'), 'review', 'approve'), 'review')
    expect(data.tasks).toEqual([])
    expect(data.records).toMatchObject([{ kind: 'learning', source }])
  })
})