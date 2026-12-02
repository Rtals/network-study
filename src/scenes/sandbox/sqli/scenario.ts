import { login, type LoginMode } from '../../../lib/sqli'
import type { StageNote } from '../../sequence/types'
import type { TopoBeat, TopoLink, TopoNode, TopoTag, TopologyState } from '../../topology/types'

// 6-23 SQL Injection (Week06 p.42) — 따라가기 Phase와 직접 해보기가 함께 쓰는 시나리오.
// 완전한 가짜 시뮬레이션이다. 결과는 src/lib/sqli.ts의 가짜 users 표와 작은 해석기로 계산한다.

const NODES: TopoNode[] = [
  { id: 'browser', label: '로그인 폼', sub: '브라우저', kind: 'browser', t: 0 },
  { id: 'api', label: '로그인 API', kind: 'server', t: 380 },
  { id: 'db', label: 'users', sub: 'DB', kind: 'db', t: 760 },
]
const LINKS: TopoLink[] = [
  { from: 'browser', to: 'api' },
  { from: 'api', to: 'db' },
]

export const sqliState = (beats: TopoBeat[], notes: StageNote[] = [], tags?: TopoTag[]): TopologyState => ({ kind: 'topology', nodes: NODES, links: LINKS, tags, beats, notes })

const clip = (s: string, n = 36) => (s.length > n ? `${s.slice(0, n)}…` : s)
/** 칩에 보일 WHERE 절 */
export const whereOf = (sql: string) => sql.slice(sql.indexOf('WHERE'))

/** 로그인 요청 하나. 결과 비트 id는 `${prefix}-res` */
export function sqliBeats(uid: string, pw: string, mode: LoginMode, prefix = 'run'): TopoBeat[] {
  const r = login(uid, pw, mode)
  const p = (id: string) => `${prefix}-${id}`
  const out: TopoBeat[] = [
    { kind: 'flow', id: p('post'), path: ['browser', 'api'], label: 'POST /login', detail: clip(`uid=${uid}`, 24), tone: 'request' },
    {
      kind: 'tags',
      id: p('sql'),
      tags: [mode === 'bound' ? { node: 'api', text: `WHERE id = ? · ("${uid}",)`, tone: 'term' } : { node: 'api', text: clip(whereOf(r.sql), 40), tone: 'warn' }],
    },
  ]
  if (r.commentAt >= 0) out.push({ kind: 'tags', id: p('comment'), tags: [{ node: 'api', text: '-- 뒤는 주석 → 비밀번호 검사 사라짐', tone: 'threat' }] })
  if (mode === 'bound') out.push({ kind: 'tags', id: p('value'), tags: [{ node: 'api', text: '입력은 값으로만', tone: 'defense' }] })
  out.push(
    { kind: 'flow', id: p('query'), path: ['api', 'db'], label: 'SELECT', detail: mode === 'bound' ? 'id = ?' : clip(whereOf(r.sql), 28), tone: 'request' },
    { kind: 'flow', id: p('rows'), path: ['db', 'api'], label: r.status === 500 ? '문법 오류' : `${r.rowCount}행`, detail: r.user ? r.user.id : undefined, tone: 'response' },
    {
      kind: 'flow',
      id: p('res'),
      path: ['api', 'browser'],
      label: String(r.status === 200 ? '200 OK' : r.status),
      detail: r.reason,
      tone: r.bypass || r.status !== 200 ? 'danger' : 'response',
    },
  )
  if (r.bypass) out.push({ kind: 'tags', id: p('bypass'), tags: [{ node: 'browser', text: `비밀번호 없이 ${r.user!.id} 계정으로 로그인`, tone: 'threat' }] })
  return out
}
