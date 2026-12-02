import { renderComment, type XssDefense } from '../../../lib/xss'
import type { StageNote } from '../../sequence/types'
import type { TopoBeat, TopoLink, TopoNode, TopoTag, TopologyState } from '../../topology/types'

// 6-21 XSS (Week06 p.40) — 따라가기 Phase와 직접 해보기가 함께 쓰는 시나리오.
// 완전한 가짜 시뮬레이션이다. 판정은 src/lib/xss.ts가 문자열만 보고 하며, 어떤 코드도 실행하지 않는다.

const NODES: TopoNode[] = [
  { id: 'victim', label: '피해자', sub: '브라우저', kind: 'browser', t: 0, side: -180 },
  { id: 'board', label: '게시판 서버', kind: 'server', t: 440, side: -180 },
  { id: 'evil', label: 'evil.example', sub: '공격자', kind: 'attacker', t: 220, side: 300 },
]
const LINKS: TopoLink[] = [
  { from: 'victim', to: 'board' },
  { from: 'evil', to: 'board', style: 'danger' },
  { from: 'victim', to: 'evil', style: 'danger' },
]

export const xssState = (beats: TopoBeat[], notes: StageNote[] = [], tags?: TopoTag[]): TopologyState => ({ kind: 'topology', nodes: NODES, links: LINKS, tags, beats, notes })

/** 흐름 칩에 넣을 짧은 글 */
export const clip = (s: string, n = 30) => (s.length > n ? `${s.slice(0, n)}…` : s)

/** 공격자가 댓글을 심는다 */
export function plantBeats(text: string, prefix = 'plant'): TopoBeat[] {
  return [
    { kind: 'flow', id: `${prefix}-post`, path: ['evil', 'board'], label: 'POST /comments', detail: clip(text), tone: 'danger' },
    { kind: 'tags', id: `${prefix}-saved`, tags: [{ node: 'board', text: '댓글 그대로 저장', tone: 'warn' }] },
  ]
}

/** 피해자가 글을 연다 → 서버가 댓글을 넣은 HTML → 브라우저에서 실행 · 표시 · 차단. 결과 비트 id는 `${prefix}-result` */
export function viewBeats(text: string, d: XssDefense, prefix = 'view'): TopoBeat[] {
  const r = renderComment(text, d)
  const p = (id: string) => `${prefix}-${id}`
  const out: TopoBeat[] = [{ kind: 'flow', id: p('get'), path: ['victim', 'board'], label: 'GET /posts/1', tone: 'request' }]
  if (d.escape) out.push({ kind: 'tags', id: p('escape'), tags: [{ node: 'board', text: `< > " ' → &lt; …`, tone: 'defense' }] })
  out.push({ kind: 'flow', id: p('html'), path: ['board', 'victim'], label: d.csp ? '200 HTML + CSP' : '200 HTML', detail: clip(r.html), tone: 'response' })
  if (r.verdict === 'text') {
    out.push({ kind: 'tags', id: p('result'), tags: [{ node: 'victim', text: '글자로만 표시', tone: 'defense' }] })
  } else if (r.verdict === 'blocked') {
    out.push({ kind: 'tags', id: p('result'), tags: [{ node: 'victim', text: '인라인 스크립트 차단 → 실행 ✕', tone: 'defense' }] })
  } else {
    out.push({ kind: 'tags', id: p('result'), tags: [{ node: 'victim', text: r.reason, tone: 'threat' }] })
    if (r.exfil) {
      out.push(
        { kind: 'flow', id: p('steal'), path: ['victim', 'evil'], label: 'GET /steal?c=…', detail: '피해자의 토큰', tone: 'danger' },
        { kind: 'tags', id: p('stolen'), tags: [{ node: 'evil', text: '토큰 탈취', tone: 'threat' }] },
      )
    }
  }
  return out
}
