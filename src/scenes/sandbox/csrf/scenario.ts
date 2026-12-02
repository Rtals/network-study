import { CSRF_TOKEN, forgedTransfer, ownTransfer, SID, type CsrfConfig } from '../../../lib/csrf'
import type { StageNote } from '../../sequence/types'
import type { TopoBeat, TopoLink, TopoNode, TopoTag, TopologyState } from '../../topology/types'

// 6-22 CSRF (Week06 p.41) — 따라가기 Phase와 직접 해보기가 함께 쓰는 시나리오.
// 완전한 가짜 시뮬레이션이다. 판정은 src/lib/csrf.ts가 하며 실제 요청을 보내지 않는다.

const NODES: TopoNode[] = [
  { id: 'browser', label: '내 브라우저', kind: 'browser', t: 0 },
  { id: 'bank', label: 'bank.example', sub: '은행', kind: 'server', t: 420, side: -200 },
  { id: 'evil', label: 'evil.example', sub: '이벤트 페이지', kind: 'attacker', t: 420, side: 220 },
]
const LINKS: TopoLink[] = [
  { from: 'browser', to: 'bank' },
  { from: 'browser', to: 'evil', style: 'danger', both: true },
]

export const csrfState = (beats: TopoBeat[], notes: StageNote[] = [], tags?: TopoTag[]): TopologyState => ({ kind: 'topology', nodes: NODES, links: LINKS, tags, beats, notes })

/** 지금 브라우저가 들고 있는 인증 수단 */
export const heldTag = (c: CsrfConfig): TopoTag =>
  c.auth === 'cookie' ? { node: 'browser', text: `${SID} (SameSite=${c.sameSite})`, tone: 'info' } : { node: 'browser', text: 'Access Token (메모리)', tone: 'info' }

/** ① 은행 로그인 */
export function loginBeats(c: CsrfConfig): TopoBeat[] {
  return [
    { kind: 'flow', id: 'login', path: ['browser', 'bank'], label: '1. POST /login', tone: 'request' },
    { kind: 'flow', id: 'set', path: ['bank', 'browser'], label: '200 OK', detail: c.auth === 'cookie' ? `Set-Cookie: ${SID}` : 'access_token', tone: 'response' },
    { kind: 'tags', id: 'held', tags: [heldTag(c)] },
  ]
}

/** ②~④ 이벤트 페이지 → 숨은 자동 제출 form → POST /transfer. 결과 비트 id는 `${prefix}-res` */
export function forgedBeats(c: CsrfConfig, prefix = 'atk'): TopoBeat[] {
  const r = forgedTransfer(c)
  const p = (id: string) => `${prefix}-${id}`
  const carried = c.auth === 'bearer' ? 'Authorization 헤더 없음' : r.cookieAttached ? `Cookie: ${SID} (자동!)` : '쿠키 안 붙음'
  return [
    { kind: 'flow', id: p('visit'), path: ['browser', 'evil'], label: '2. 이벤트 페이지 방문', tone: 'request' },
    { kind: 'flow', id: p('form'), path: ['evil', 'browser'], label: '3. 숨은 자동 제출 form', detail: 'action=bank.example/transfer', tone: 'danger' },
    { kind: 'flow', id: p('post'), path: ['browser', 'bank'], label: '4. POST /transfer', detail: carried, tone: r.cookieAttached ? 'danger' : 'request' },
    { kind: 'tags', id: p('why'), tags: [{ node: 'bank', text: r.reason, tone: r.transferred ? 'threat' : 'defense' }] },
    { kind: 'flow', id: p('res'), path: ['bank', 'browser'], label: r.status === 200 ? '200 OK' : String(r.status), detail: r.transferred ? '송금 완료' : undefined, tone: r.transferred ? 'danger' : 'response' },
  ]
}

/** 은행 자기 화면에서 보낸 정상 송금 */
export function ownBeats(c: CsrfConfig, prefix = 'own'): TopoBeat[] {
  const r = ownTransfer(c)
  const p = (id: string) => `${prefix}-${id}`
  const detail = c.auth === 'bearer' ? 'Authorization: Bearer …' : c.csrfToken ? `Cookie: ${SID} · ${CSRF_TOKEN}` : `Cookie: ${SID}`
  return [
    { kind: 'flow', id: p('post'), path: ['browser', 'bank'], label: 'POST /transfer', detail, tone: 'request' },
    { kind: 'tags', id: p('why'), tags: [{ node: 'bank', text: r.reason, tone: 'defense' }] },
    { kind: 'flow', id: p('res'), path: ['bank', 'browser'], label: '200 OK', detail: '내가 한 송금', tone: 'response' },
  ]
}
