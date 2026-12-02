/**
 * 6-24 무차별 대입과 Rate Limiting (Week06 p.43).
 * 공격자가 일정 간격으로 로그인을 시도할 때 Rate Limit(429 · Retry-After)과 계정 잠금이 어떻게 응답하는지 계산한다.
 * 그림 위의 시뮬레이션이다. 실제 요청을 보내지 않는다.
 */

/** p.43: Brute Force — 0000~9999 모든 조합 */
export const PIN_SPACE = 10_000
/** p.43 응답 예시: Retry-After: 60 */
export const RETRY_AFTER_S = 60
/** p.43 "5회 실패 시 영구 잠금이면" */
export const LOCK_AFTER = 5
// 보충: 분당 허용 횟수 · 시간 잠금 길이 · 공격자 속도 (강의자료에 숫자가 없는 예시 값)
export const LIMIT_PER_MIN = 5
export const LOCK_MIN = 15
export const ATTACK_EVERY_S = 2
export const ATTACKER_PER_S = 10

export type LockPolicy = 'none' | 'permanent' | 'timed'
export type LimitPolicy = { rateLimit: boolean; lock: LockPolicy }

export type Attempt = {
  /** 몇 번째 시도 (1부터) */
  n: number
  /** 첫 시도로부터 몇 초 */
  at: number
  /** 401 비밀번호 틀림 · 429 너무 많은 시도 · 403 계정 잠김 */
  status: 401 | 429 | 403
  retryAfter?: number
}

export type AttemptRun = {
  attempts: Attempt[]
  /** 잠긴 시각 (초) */
  lockedAt?: number
  /** 풀리는 시각 (초). 영구 잠금이면 Infinity */
  unlockAt?: number
  /** 시간 기반 잠금에서 사용자에게 알림을 보냈는가 */
  alert: boolean
  /** 마지막 시도 직후 진짜 사용자가 로그인하면 잠겨서 막히는가 */
  victimBlocked: boolean
}

/** 공격자가 everyS초마다 틀린 비밀번호로 count번 시도한다 */
export function simulateAttempts(count: number, p: LimitPolicy, everyS = ATTACK_EVERY_S): AttemptRun {
  const attempts: Attempt[] = []
  let windowStart = 0
  let windowCount = 0
  let blockedUntil = -1
  let fails = 0
  let lockedAt: number | undefined
  let unlockAt: number | undefined
  let alert = false

  for (let n = 1; n <= count; n++) {
    const at = (n - 1) * everyS
    // 시간 잠금이 풀렸으면 실패 횟수를 다시 센다
    if (unlockAt !== undefined && at >= unlockAt) {
      unlockAt = undefined
      fails = 0
    }
    if (unlockAt !== undefined) {
      attempts.push({ n, at, status: 403 })
      continue
    }
    if (p.rateLimit) {
      if (at >= blockedUntil && blockedUntil >= 0) {
        blockedUntil = -1
        windowStart = at
        windowCount = 0
      }
      if (at - windowStart >= 60) {
        windowStart = at
        windowCount = 0
      }
      if (blockedUntil >= 0) {
        attempts.push({ n, at, status: 429, retryAfter: blockedUntil - at })
        continue
      }
      if (windowCount >= LIMIT_PER_MIN) {
        blockedUntil = at + RETRY_AFTER_S
        attempts.push({ n, at, status: 429, retryAfter: RETRY_AFTER_S })
        continue
      }
      windowCount++
    }
    attempts.push({ n, at, status: 401 })
    fails++
    if (p.lock !== 'none' && fails >= LOCK_AFTER) {
      lockedAt = lockedAt ?? at
      unlockAt = p.lock === 'permanent' ? Infinity : at + LOCK_MIN * 60
      if (p.lock === 'timed') alert = true
    }
  }
  const end = count > 0 ? (count - 1) * everyS + 1 : 0
  return { attempts, lockedAt, unlockAt, alert, victimBlocked: unlockAt !== undefined && end < unlockAt }
}

/** 이 정책에서 0000~9999를 전부 시도하는 데 걸리는 시간 (초). 영구 잠금이면 Infinity */
export function exhaustSeconds(p: LimitPolicy): number {
  if (p.lock === 'permanent') return Infinity
  let perSec = ATTACKER_PER_S
  if (p.rateLimit) perSec = Math.min(perSec, LIMIT_PER_MIN / 60)
  if (p.lock === 'timed') perSec = Math.min(perSec, LOCK_AFTER / (LOCK_MIN * 60))
  return Math.round(PIN_SPACE / perSec)
}

/** 초 → "16분 40초", "33시간 20분", "20일 20시간" (큰 단위 두 개까지, 2일 미만은 시간으로) */
export function fmtSeconds(sec: number): string {
  if (!Number.isFinite(sec)) return '끝까지 못 함'
  const units: [number, string][] = [
    ...(sec >= 2 * 86400 ? ([[86400, '일']] as [number, string][]) : []),
    [3600, '시간'],
    [60, '분'],
    [1, '초'],
  ]
  const parts: string[] = []
  let rest = Math.round(sec)
  for (const [size, name] of units) {
    const v = Math.floor(rest / size)
    rest -= v * size
    if (v > 0 || parts.length > 0) parts.push(`${v}${name}`)
    if (parts.length === 2) break
  }
  const out = parts.filter((s) => !s.startsWith('0'))
  return out.length ? out.join(' ') : '0초'
}

/** 마지막 응답의 HTTP 원문 (429는 p.43 예시 형식) */
export function responseText(a: Attempt | undefined, lock: LockPolicy): string {
  if (!a) return ''
  if (a.status === 429) {
    return `HTTP/1.1 429 Too Many Requests\nRetry-After: ${a.retryAfter}\nContent-Type: application/json\n{"detail": "too many login attempts, retry after ${a.retryAfter}s"}`
  }
  // 보충: 잠김 응답의 상태 코드 · 문구
  if (a.status === 403) return `HTTP/1.1 403 Forbidden\nContent-Type: application/json\n{"detail": "account locked${lock === 'timed' ? `, retry after ${LOCK_MIN}m` : ''}"}`
  return 'HTTP/1.1 401 Unauthorized\nContent-Type: application/json\n{"detail": "invalid credentials"}'
}
