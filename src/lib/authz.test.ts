import { describe, expect, it } from 'vitest'
import { abacAllows, authorizeWith, scopeAllows, AUTH_CARDS, authorize, cardById } from './authz'

describe('인증과 인가 판정 (6-8)', () => {
  it('인증 실패는 401에서 멈추고, 인가 실패는 403에서 멈춘다', () => {
    expect(authorize(cardById('no-token').req)).toMatchObject({ status: 401, stop: 'authn' })
    expect(authorize(cardById('expired').req)).toMatchObject({ status: 401, stop: 'authn' })
    expect(authorize(cardById('other-read').req)).toMatchObject({ status: 403, stop: 'authz' })
    expect(authorize(cardById('student-write').req)).toMatchObject({ status: 403, stop: 'authz' })
  })

  it('교수는 입력 가능, 학생은 자기 성적만 조회 가능 (p.16 예)', () => {
    expect(authorize(cardById('prof-write').req)).toMatchObject({ status: 200, stop: 'handler' })
    expect(authorize(cardById('own-read').req)).toMatchObject({ status: 200, stop: 'handler' })
  })

  it('토큰이 없으면 role이 무엇이든 인가까지 가지 않는다 (인증이 먼저)', () => {
    expect(authorize({ ...cardById('prof-write').req, token: 'none' }).status).toBe(401)
  })

  it('카드 6장, id는 겹치지 않는다', () => {
    expect(AUTH_CARDS).toHaveLength(6)
    expect(new Set(AUTH_CARDS.map((c) => c.id)).size).toBe(6)
  })
})

describe('인가 모델 (6-19, p.38)', () => {
  const prof = { method: 'POST' as const, path: '/v1/grades', action: 'write' as const, targetSid: '2026002', token: 'valid' as const, sub: 'P0012', role: 'professor' as const }
  const student = { method: 'GET' as const, path: '/v1/students/2026002/grades', action: 'read' as const, targetSid: '2026002', token: 'valid' as const, sub: '2026001', role: 'student' as const }

  it('RBAC: 교수는 남의 성적도 조회 · 입력, 소유권: 학생은 자기 성적만', () => {
    expect(authorizeWith({ ...prof, method: 'GET', action: 'read' })).toMatchObject({ status: 200, model: 'RBAC' })
    expect(authorizeWith(student)).toMatchObject({ status: 403, model: '소유권' })
    expect(authorizeWith({ ...student, targetSid: '2026001' })).toMatchObject({ status: 200, model: '소유권' })
    expect(authorizeWith({ ...student, action: 'write', method: 'POST' })).toMatchObject({ status: 403, model: 'RBAC' })
  })

  it('ABAC: 성적 입력은 학기 중, 교내망에서만', () => {
    expect(authorizeWith(prof, { ctx: { network: 'external', inSemester: true } })).toMatchObject({ status: 403, model: 'ABAC', reason: '교내망 아님' })
    expect(authorizeWith(prof, { ctx: { network: 'campus', inSemester: false } })).toMatchObject({ status: 403, reason: '학기 중 아님' })
    expect(authorizeWith(prof, { ctx: { network: 'campus', inSemester: true } })).toMatchObject({ status: 200, model: 'ABAC', reason: '학기 중 · 교내망 ✓' })
    // 조회는 ABAC 규칙의 대상이 아니다
    expect(abacAllows('read', { network: 'external', inSemester: false }).ok).toBe(true)
  })

  it('Scope: 토큰에 허용된 행동만', () => {
    expect(authorizeWith(prof, { scopes: ['grades:read'] })).toMatchObject({ status: 403, model: 'Scope', reason: 'grades:write 없음' })
    expect(authorizeWith(prof, { scopes: ['grades:read', 'grades:write'] })).toMatchObject({ status: 200, model: 'Scope' })
    expect(scopeAllows('read', ['grades:read'])).toBe(true)
  })

  it('인증이 먼저: 토큰이 없으면 어떤 인가 모델도 보지 않고 401', () => {
    expect(authorizeWith({ ...prof, token: 'none' }, { ctx: { network: 'campus', inSemester: true }, scopes: ['grades:write'] })).toMatchObject({ status: 401, model: undefined })
  })
})
