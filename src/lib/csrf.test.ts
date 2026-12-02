import { describe, expect, it } from 'vitest'
import { forgedTransfer, ownTransfer, type CsrfConfig } from './csrf'

const base: CsrfConfig = { auth: 'cookie', sameSite: 'None', csrfToken: false }

describe('CSRF 판정 (6-22, p.41)', () => {
  it('방어가 없으면 쿠키가 자동으로 붙어 위조 송금이 처리된다', () => {
    expect(forgedTransfer(base)).toMatchObject({ status: 200, transferred: true, cookieAttached: true })
  })

  it('SameSite=Lax/Strict: 다른 사이트에서 시작된 POST에는 쿠키를 붙이지 않는다', () => {
    for (const sameSite of ['Lax', 'Strict'] as const) expect(forgedTransfer({ ...base, sameSite })).toMatchObject({ status: 401, cookieAttached: false })
  })

  it('CSRF 토큰: 쿠키가 붙어도 공격자는 토큰을 몰라 403, 은행 자기 폼은 통과', () => {
    expect(forgedTransfer({ ...base, csrfToken: true })).toMatchObject({ status: 403, cookieAttached: true, transferred: false })
    expect(ownTransfer({ ...base, csrfToken: true }).status).toBe(200)
  })

  it('Bearer 헤더 인증: 자동 첨부되지 않아 SameSite와 상관없이 위조 요청이 인증되지 않는다', () => {
    for (const sameSite of ['None', 'Lax', 'Strict'] as const) expect(forgedTransfer({ auth: 'bearer', sameSite, csrfToken: false }).status).toBe(401)
  })
})
