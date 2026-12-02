import { describe, expect, it } from 'vitest'
import { exhaustSeconds, fmtSeconds, LIMIT_PER_MIN, responseText, simulateAttempts } from './ratelimit'

const statuses = (r: ReturnType<typeof simulateAttempts>) => r.attempts.map((a) => a.status)

describe('Rate Limiting과 계정 잠금 (6-24, p.43)', () => {
  it('제한이 없으면 몇 번이든 401로 답한다 (무료 비밀번호 확인기)', () => {
    expect(statuses(simulateAttempts(30, { rateLimit: false, lock: 'none' })).every((s) => s === 401)).toBe(true)
  })

  it('분당 5회: 6번째 시도부터 429, 첫 429의 Retry-After는 p.43 예시처럼 60', () => {
    const r = simulateAttempts(8, { rateLimit: true, lock: 'none' })
    expect(statuses(r)).toEqual([401, 401, 401, 401, 401, 429, 429, 429])
    expect(r.attempts[LIMIT_PER_MIN].retryAfter).toBe(60)
    expect(r.attempts[6].retryAfter).toBe(58)
  })

  it('Retry-After가 지나면 다시 5번 시도할 수 있다', () => {
    // 2초 간격: 6번째(10초)에 막힘 → 70초부터 다시 허용 → 36번째 시도(70초)
    const r = simulateAttempts(36, { rateLimit: true, lock: 'none' })
    expect(r.attempts[35]).toMatchObject({ at: 70, status: 401 })
  })

  it('영구 잠금: 5번 틀리면 공격자도 진짜 사용자도 막힌다 (서비스 거부)', () => {
    const r = simulateAttempts(7, { rateLimit: false, lock: 'permanent' })
    expect(statuses(r)).toEqual([401, 401, 401, 401, 401, 403, 403])
    expect(r).toMatchObject({ lockedAt: 8, unlockAt: Infinity, victimBlocked: true, alert: false })
  })

  it('시간 기반 잠금: 15분 뒤 풀리고 알림을 보낸다', () => {
    const r = simulateAttempts(6, { rateLimit: false, lock: 'timed' })
    expect(r).toMatchObject({ lockedAt: 8, unlockAt: 8 + 900, alert: true })
  })

  it('0000~9999 전부 시도하는 시간: 제한 없음 16분 40초 · 분당 5회 33시간 20분 · 영구 잠금은 끝까지 못 함', () => {
    expect(fmtSeconds(exhaustSeconds({ rateLimit: false, lock: 'none' }))).toBe('16분 40초')
    expect(fmtSeconds(exhaustSeconds({ rateLimit: true, lock: 'none' }))).toBe('33시간 20분')
    expect(exhaustSeconds({ rateLimit: true, lock: 'none' })).toBe(120_000)
    expect(fmtSeconds(exhaustSeconds({ rateLimit: false, lock: 'timed' }))).toBe('20일 20시간')
    expect(fmtSeconds(exhaustSeconds({ rateLimit: false, lock: 'permanent' }))).toBe('끝까지 못 함')
  })

  it('429 응답 원문은 p.43 예시와 같은 형식', () => {
    expect(responseText({ n: 6, at: 10, status: 429, retryAfter: 60 }, 'none')).toBe(
      'HTTP/1.1 429 Too Many Requests\nRetry-After: 60\nContent-Type: application/json\n{"detail": "too many login attempts, retry after 60s"}',
    )
  })
})
