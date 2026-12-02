/**
 * 6-22 공격 실습 ③ CSRF (Week06 p.41).
 * evil.example의 숨은 자동 제출 form이 bank.example로 POST를 보낼 때, 송금이 처리되는지 계산한다.
 * 완전한 가짜 시뮬레이션이다. 실제 요청을 보내지 않는다.
 */

export type SameSite = 'None' | 'Lax' | 'Strict'
export type CsrfConfig = {
  /** 쿠키(세션) 인증 / Authorization: Bearer 헤더 인증 */
  auth: 'cookie' | 'bearer'
  sameSite: SameSite
  /** 폼마다 서버가 준 난수(CSRF 토큰)를 요구하는가 */
  csrfToken: boolean
}

export type CsrfResult = {
  status: 200 | 401 | 403
  transferred: boolean
  /** 위조 요청에 세션 쿠키가 붙었는가 */
  cookieAttached: boolean
  reason: string
}

export const SID = 'sid=a91f…'
// 보충: CSRF 토큰 예시 값
export const CSRF_TOKEN = 'csrf_token=7f3a…'

/** 다른 사이트에서 시작된 POST에 쿠키가 붙는가 (p.41 · 6-13: Lax · Strict는 안 붙음) */
export const sendsCookieCrossSitePost = (s: SameSite) => s === 'None'

/** 공격: evil.example의 숨은 form이 자동 제출한 POST /transfer */
export function forgedTransfer(c: CsrfConfig): CsrfResult {
  if (c.auth === 'bearer') return { status: 401, transferred: false, cookieAttached: false, reason: 'Authorization 헤더 없음 → 인증 안 됨' }
  const cookieAttached = sendsCookieCrossSitePost(c.sameSite)
  if (!cookieAttached) return { status: 401, transferred: false, cookieAttached, reason: `SameSite=${c.sameSite} → 쿠키 안 붙음 → 거부` }
  if (c.csrfToken) return { status: 403, transferred: false, cookieAttached, reason: 'CSRF 토큰 없음 → 거부' }
  return { status: 200, transferred: true, cookieAttached, reason: '쿠키 자동 첨부 → 송금 처리' }
}

/** 정상: 은행 자기 화면에서 보낸 송금 (같은 사이트 → 쿠키 · CSRF 토큰 · Bearer 헤더 모두 있음) */
export function ownTransfer(c: CsrfConfig): CsrfResult {
  return { status: 200, transferred: true, cookieAttached: c.auth === 'cookie', reason: c.csrfToken ? 'CSRF 토큰 일치 → 처리' : '정상 요청 → 처리' }
}
