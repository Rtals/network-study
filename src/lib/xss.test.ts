import { describe, expect, it } from 'vitest'
import { escapeHtml, findVectors, PAYLOAD, renderComment, SAMPLES } from './xss'

describe('XSS 판정 (6-21, p.40)', () => {
  it('방어가 없으면 강의자료 공격 코드가 그대로 HTML에 들어가 onerror로 실행되고 토큰을 보낸다', () => {
    const r = renderComment(PAYLOAD, { escape: false, csp: false })
    expect(r.html).toBe(PAYLOAD)
    expect(r).toMatchObject({ verdict: 'executed', exfil: true })
    expect(r.reason).toContain('onerror')
  })

  it('출력 이스케이프: < > " \' 를 엔티티로 바꿔 글자로만 표시한다', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;')
    const r = renderComment(PAYLOAD, { escape: true, csp: false })
    expect(r.html.startsWith('&lt;img src=x onerror=&quot;')).toBe(true)
    expect(r).toMatchObject({ verdict: 'text', exfil: false })
  })

  it("CSP script-src 'self': 인라인 핸들러와 외부 출처 스크립트는 막고, 같은 출처 파일은 허용한다", () => {
    expect(renderComment(PAYLOAD, { escape: false, csp: true }).verdict).toBe('blocked')
    expect(renderComment(SAMPLES[2].text, { escape: false, csp: true }).verdict).toBe('blocked')
    expect(findVectors('<script src="/static/app.js"></script>')[0].allowedBySelf).toBe(true)
    expect(findVectors('<script src="//evil.example/x.js"></script>')[0].allowedBySelf).toBe(false)
  })

  it('일반 댓글은 방어와 상관없이 글자다', () => {
    for (const escape of [true, false]) expect(renderComment(SAMPLES[0].text, { escape, csp: false }).verdict).toBe('text')
  })

  it('javascript: 주소와 <script>도 찾는다', () => {
    expect(findVectors('<a href="javascript:alert(1)">x</a>').map((v) => v.kind)).toEqual(['js-url'])
    expect(renderComment(SAMPLES[2].text, { escape: false, csp: false })).toMatchObject({ verdict: 'executed', exfil: true })
  })
})
