import { GRADE_DB, gradesPath, ME, requestGrades, shortId, type IdorOptions } from '../../../lib/idor'
import type { StageNote } from '../../sequence/types'
import type { TopoBeat, TopoLink, TopoNode, TopoTag, TopologyState } from '../../topology/types'

// 6-20 IDOR (Week06 p.39) — 따라가기 Phase와 직접 해보기가 함께 쓰는 시나리오.
// 완전한 가짜 시뮬레이션이다. 응답은 src/lib/idor.ts의 requestGrades로 계산하고, 실제 요청을 보내지 않는다.

const NODES: TopoNode[] = [
  { id: 'browser', label: '김인천', sub: `브라우저 · sub=${ME}`, kind: 'browser', t: 0 },
  { id: 'api', label: 'portal.inu.ac.kr', sub: 'API', kind: 'server', t: 380 },
  { id: 'db', label: '성적 DB', kind: 'db', t: 760 },
]
const LINKS: TopoLink[] = [
  { from: 'browser', to: 'api' },
  { from: 'api', to: 'db' },
]

export const idorState = (beats: TopoBeat[], notes: StageNote[] = [], tags?: TopoTag[]): TopologyState => ({
  kind: 'topology',
  nodes: NODES,
  links: LINKS,
  tags,
  beats,
  notes,
})

export const TOKEN_OK: TopoTag = { node: 'api', text: '토큰 검증 ✓ (인증 통과)', tone: 'term' }

/**
 * 요청 하나의 재생 비트: 브라우저 → API → DB → (소유권 검사) → 브라우저.
 * prefix로 같은 Phase에 여러 요청을 이어 붙인다. 결과 비트 id는 `${prefix}-res`.
 */
export function idorBeats(o: IdorOptions, prefix = 'run', show: { token?: boolean; noCheck?: boolean } = {}): TopoBeat[] {
  const p = (id: string) => `${prefix}-${id}`
  const r = requestGrades(o)
  const out: TopoBeat[] = [
    { kind: 'flow', id: p('req'), path: ['browser', 'api'], label: `GET ${gradesPath(shortId(o.id))}`, detail: `Bearer · sub=${o.sub ?? ME}`, tone: 'request' },
  ]
  if (show.token) out.push({ kind: 'tags', id: p('token'), tags: [TOKEN_OK] })
  if (show.noCheck && !o.ownershipCheck) out.push({ kind: 'tags', id: p('nocheck'), tags: [{ node: 'api', text: '소유권 검사 없음', tone: 'warn' }] })
  out.push(
    { kind: 'flow', id: p('select'), path: ['api', 'db'], label: 'SELECT grades', detail: `id = ${shortId(o.id)}`, tone: 'request' },
    { kind: 'flow', id: p('row'), path: ['db', 'api'], label: r.owner ? `${GRADE_DB[r.owner].name}의 성적` : '없음', detail: r.owner ? `student_id = ${r.owner}` : undefined, tone: 'response' },
  )
  if (o.ownershipCheck && r.owner && r.status !== 200) out.push({ kind: 'tags', id: p('deny'), tags: [{ node: 'api', text: r.reason, tone: 'defense' }] })
  out.push({
    kind: 'flow',
    id: p('res'),
    path: ['api', 'browser'],
    label: r.status === 200 ? '200 OK' : String(r.status),
    detail: r.body,
    tone: r.status === 200 && !r.leaked ? 'response' : 'danger',
  })
  if (r.leaked) out.push({ kind: 'tags', id: p('leak'), tags: [{ node: 'browser', text: `남의 성적! (${GRADE_DB[r.owner!].name})`, tone: 'threat' }] })
  return out
}
