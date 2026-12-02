import { authorizeWith, type AccessContext, type AuthRequest, type Scope } from '../../lib/authz'
import type { StageNote } from '../../scenes/sequence/types'
import type { TopoBeat, TopoLink, TopoNode, TopoTag, TopologyState } from '../../scenes/topology/types'
import type { Step } from '../types'

// 출처: Week06 PDF p.37 (API Key — 사용자가 아니라 '프로그램'을 식별한다 · 비교표 · 관리 원칙),
//       p.38 (인가 모델 RBAC · 소유권 · ABAC · Scope · FastAPI 예 · 최소 권한 원칙)
// 5·6단계의 상태 코드는 src/lib/authz.ts의 authorizeWith로 계산한다 (authz.test.ts에서 확인)
// 패널 글은 배경과 흐름이 보이게 풀어 쓴다. 강의자료에 없는 설명은 // 보충

const tags = (id: string, ...list: TopoTag[]): TopoBeat => ({ kind: 'tags', id, tags: list })
const topo = (nodes: TopoNode[], links: TopoLink[], beats: TopoBeat[], notes: StageNote[], extra: { tags?: TopoTag[] } = {}): TopologyState => ({
  kind: 'topology',
  nodes,
  links,
  beats,
  notes,
  ...extra,
})

/* ── 1~4단계: API Key ── */

const BROWSER: TopoNode = { id: 'browser', label: '브라우저', sub: '프론트엔드 코드', kind: 'browser', t: 0 }
const EXT_API: TopoNode = { id: 'ext', label: '외부 API', sub: '날씨 · LLM', kind: 'server', t: 720 }
const PROXY: TopoNode = { id: 'proxy', label: '우리 서버', sub: 'Proxy', kind: 'server', t: 360 }
const KEY = 'sk-live-8f2a…'

/* ── 5~7단계: 성적 API의 인가 ── */

const PROF = { sub: 'P0012', role: 'professor' as const }
const STUDENT = { sub: '2026001', role: 'student' as const }
const read = (targetSid: string, who: typeof PROF | typeof STUDENT): AuthRequest => ({
  method: 'GET',
  path: `/v1/students/${targetSid}/grades`,
  action: 'read',
  targetSid,
  token: 'valid',
  ...who,
})
const WRITE: AuthRequest = { method: 'POST', path: '/v1/grades', action: 'write', targetSid: '2026002', token: 'valid', ...PROF }
const GRADE_API: TopoNode = { id: 'api', label: '성적 API', sub: '인가 검사', kind: 'server', t: 420 }

/** 요청 → 인가 판정 칩 → 응답. 결과는 authorizeWith로 계산 */
function judged(id: string, from: string, req: AuthRequest, label: string, o: { ctx?: AccessContext; scopes?: Scope[] } = {}): TopoBeat[] {
  const r = authorizeWith(req, o)
  const ok = r.status === 200
  return [
    { kind: 'flow', id: `${id}-req`, path: [from, 'api'], label, detail: `${req.method} ${req.path}`, tone: 'request' },
    tags(`${id}-why`, { node: 'api', text: `${r.model}: ${r.reason}`, tone: ok ? 'defense' : 'threat' }),
    { kind: 'flow', id: `${id}-res`, path: ['api', from], label: ok ? '200 OK' : `${r.status}`, detail: ok ? undefined : 'forbidden', tone: ok ? 'response' : 'danger' },
  ]
}

export const apikeyAuthz: Step = {
  id: 'apikey-authz',
  no: '6-19',
  title: 'API Key와 인가 모델',
  slides: [37, 38],
  scene: 'topology',
  star: true,
  phases: [
    {
      label: '누구를?',
      title: "비슷해 보여도 '누구를' 나타내는지가 다르다",
      body: 'API Key와 로그인 토큰은 둘 다 헤더에 실려 비슷해 보이지만, **API Key는 사용자가 아니라 \'프로그램\'을 식별한다.**\n· **API Key**: 어떤 앱 · 어떤 프로젝트. 수명이 길고(수동 교체 전까지) 개발자 콘솔에서 복사한다 (날씨 · 지도 · LLM API)\n· **Access Token**: 어떤 사용자. 분 단위로 짧고 로그인 시 자동 발급된다 (학사 시스템)\n· **OAuth Token**: 어떤 사용자가 어떤 앱에 허락한 권한. 짧고 Refresh로 갱신, 사용자 동의 후 발급된다 (구글 캘린더 연동)',
      state: topo(
        [
          { id: 'wapp', label: '날씨 앱 서버', kind: 'server', t: 0, side: -320 },
          { id: 'stu', label: '학생 브라우저', kind: 'browser', t: 0, side: 0 },
          { id: 'tapp', label: '시간표 앱', kind: 'phone', t: 0, side: 320 },
          { id: 'wapi', label: '날씨 API', kind: 'server', t: 420, side: -320 },
          { id: 'haksa', label: '학사 시스템', kind: 'server', t: 420, side: 0 },
          { id: 'gcal', label: 'Google Calendar', kind: 'server', t: 420, side: 320 },
        ],
        [
          { from: 'wapp', to: 'wapi' },
          { from: 'stu', to: 'haksa' },
          { from: 'tapp', to: 'gcal' },
        ],
        [
          { kind: 'flow', id: 'k', path: ['wapp', 'wapi'], label: 'X-API-Key', detail: 'sk-…', tone: 'request' },
          tags('k-tag', { node: 'wapp', text: 'API Key: 어떤 앱 · 프로젝트', tone: 'term' }, { node: 'wapp', text: '수명 길다 · 콘솔에서 복사', tone: 'info' }),
          { kind: 'flow', id: 'u', path: ['stu', 'haksa'], label: 'Bearer', detail: '로그인 토큰', tone: 'request' },
          tags('u-tag', { node: 'stu', text: 'Access Token: 어떤 사용자', tone: 'term' }, { node: 'stu', text: '분 단위 · 로그인 시 자동', tone: 'info' }),
          { kind: 'flow', id: 'o', path: ['tapp', 'gcal'], label: 'Bearer', detail: '위임 토큰', tone: 'request' },
          tags('o-tag', { node: 'tapp', text: 'OAuth Token: 사용자가 앱에 허락한 권한', tone: 'term' }, { node: 'tapp', text: '짧다 + Refresh · 동의 후', tone: 'info' }),
        ],
        [{ text: 'API Key는 프로그램, 토큰은 사용자를 나타낸다', after: 'o-tag' }],
      ),
    },
    {
      label: '프론트에',
      title: '프론트엔드 코드에 넣으면 누구나 본다',
      // 보충: "남의 키로 호출 성공" 장면
      body: '브라우저나 앱 코드에 넣은 키는 사용자에게 **그대로 내려간다.** DevTools → Sources만 열면 누구나 볼 수 있고, 그 키로 내 이름의 API를 호출할 수 있다.',
      signal: '✕ const KEY = "sk-live-8f2a…"; // DevTools → Sources 에 그대로 보인다',
      state: topo(
        [BROWSER, EXT_API, { id: 'thief', label: '누구나', sub: 'DevTools를 연 사람', kind: 'attacker', t: 360, side: 280 }],
        [
          { from: 'browser', to: 'ext' },
          { from: 'browser', to: 'thief', style: 'danger' },
          { from: 'thief', to: 'ext', style: 'danger' },
        ],
        [
          tags('code', { node: 'browser', text: `const KEY = "${KEY}"`, tone: 'warn' }),
          { kind: 'flow', id: 'peek', path: ['browser', 'thief'], label: 'DevTools → Sources', detail: KEY, tone: 'danger' },
          { kind: 'flow', id: 'abuse', path: ['thief', 'ext'], label: 'X-API-Key', detail: KEY, tone: 'danger' },
          { kind: 'flow', id: 'ok', path: ['ext', 'thief'], label: '200 OK', tone: 'response' },
          tags('stolen', { node: 'thief', text: '남의 키로 호출 성공', tone: 'threat' }),
        ],
        [{ text: '프론트에 넣은 키는 비밀이 아니다', after: 'stolen' }],
      ),
    },
    {
      label: '서버가 대신',
      title: '키는 서버에만, 호출은 서버가 대신',
      body: 'API Key 관리 원칙\n· 브라우저 · 앱 코드에 넣지 않는다 → **서버가 대신 호출**한다 (Proxy)\n· 서버에서도 코드가 아니라 **환경 변수**에서 읽는다\n· 키마다 **허용 IP · 도메인 · 권한 · 사용량 한도**를 건다',
      pitfall: 'Git에 올라갔다면 지우는 것으로는 부족하다(기록에 남는다). 즉시 폐기 · 재발급한다.',
      state: topo(
        [BROWSER, PROXY, EXT_API],
        [
          { from: 'browser', to: 'proxy' },
          { from: 'proxy', to: 'ext' },
        ],
        [
          { kind: 'flow', id: 'ask', path: ['browser', 'proxy'], label: 'GET /weather', detail: '키 없음', tone: 'request' },
          tags('env', { node: 'proxy', text: 'os.environ["WEATHER_API_KEY"]', tone: 'term' }),
          { kind: 'flow', id: 'call', path: ['proxy', 'ext'], label: 'X-API-Key', detail: '환경 변수의 키', tone: 'request' },
          tags('limit', { node: 'ext', text: '허용 IP · 도메인 · 권한 · 사용량 한도', tone: 'defense' }),
          { kind: 'flow', id: 'back', path: ['ext', 'proxy', 'browser'], label: '200 OK', detail: '[날씨]', tone: 'response' },
        ],
        [{ text: '브라우저는 키를 본 적이 없다', after: 'back' }],
      ),
    },
    {
      label: '키≠사용자',
      title: 'API Key만으로는 누구인지 모른다',
      body: '우리 서버가 학생 A의 요청이든 학생 B의 요청이든 **같은 키**로 외부 API를 부른다. 외부 API가 아는 것은 \'어떤 앱\'인지뿐이다.\n\n사용자별 데이터가 있는 API라면 **사용자 인증(세션 · 토큰)이 따로 필요**하다.',
      keyPoint: 'API Key는 프로그램을, 로그인 토큰은 사용자를 식별한다. 그래서 수명 · 발급 방식 · 쓰임이 다르고, 서로를 대신할 수 없다. (Quick Check Q10)',
      state: topo(
        [
          { id: 'a', label: '학생 A', kind: 'browser', t: 0, side: -220 },
          { id: 'b', label: '학생 B', kind: 'browser', t: 0, side: 220 },
          PROXY,
          EXT_API,
        ],
        [
          { from: 'a', to: 'proxy' },
          { from: 'b', to: 'proxy' },
          { from: 'proxy', to: 'ext' },
        ],
        [
          { kind: 'flow', id: 'fa', path: ['a', 'proxy', 'ext'], label: 'X-API-Key', detail: '같은 키', tone: 'request' },
          { kind: 'flow', id: 'fb', path: ['b', 'proxy', 'ext'], label: 'X-API-Key', detail: '같은 키', tone: 'request' },
          tags('who', { node: 'ext', text: '같은 키 → 누가 요청했는지 모름', tone: 'warn' }),
        ],
        [{ text: '사용자를 구별하려면 세션 · 토큰이 따로 필요하다', after: 'who' }],
      ),
    },
    {
      label: 'RBAC·소유권',
      title: '역할로 묶고, 주인인지 확인한다',
      body: '로그인했다고 끝이 아니다. 요청마다 **"이 사람이, 이 자원에, 이 행동을"** 해도 되는지 판단한다.\n· **RBAC**: 역할에 권한을 묶는다 (student: 조회 · professor: 조회 + 입력 · admin: 전체)\n· **소유권 검사**: 자원의 주인인지 확인한다. 학생은 자기 성적만 (grade.student_id == user.sub)',
      signal: 'if user["role"] == "professor": return db.grades(sid)  # RBAC → if user["sub"] != sid: raise HTTPException(403)  # 소유권 검사',
      state: topo(
        [
          { id: 'prof', label: '교수', sub: 'P0012 · professor', kind: 'browser', t: 0, side: -220 },
          { id: 'stu', label: '학생', sub: '2026001 · student', kind: 'browser', t: 0, side: 220 },
          GRADE_API,
        ],
        [
          { from: 'prof', to: 'api' },
          { from: 'stu', to: 'api' },
        ],
        [
          ...judged('p', 'prof', read('2026002', PROF), '남의 성적 조회'),
          ...judged('own', 'stu', read('2026001', STUDENT), '자기 성적 조회'),
          ...judged('other', 'stu', read('2026002', STUDENT), '남의 성적 조회'),
        ],
        [
          { text: 'RBAC: 교수라는 역할이면 허용', after: 'p-res' },
          { text: '소유권: 학생은 자기 성적만', after: 'other-res' },
        ],
      ),
    },
    {
      label: '속성·범위',
      title: '속성 조합과 토큰의 허용 범위',
      // 보충: 교외망 · 연동 앱 장면
      body: '· **ABAC**: 학과 · 시간 · 위치 · 기기 같은 **속성의 조합**으로 판단한다. 예: "성적 입력은 학기 중, 교내망에서만" — 같은 교수라도 교외망에서는 거부된다\n· **Scope**: 토큰에 허용된 **행동 목록**이다 (grades:read · grades:write, 6-18). 조회만 허락받은 토큰으로는 입력할 수 없다',
      state: topo(
        [
          { id: 'out', label: '교수', sub: '교외망', kind: 'browser', t: 0, side: -330 },
          { id: 'in', label: '교수', sub: '교내망', kind: 'browser', t: 0, side: 0 },
          { id: 'app', label: '연동 앱', sub: 'scope: grades:read', kind: 'phone', t: 0, side: 330 },
          GRADE_API,
        ],
        [
          { from: 'out', to: 'api' },
          { from: 'in', to: 'api' },
          { from: 'app', to: 'api' },
        ],
        [
          ...judged('out', 'out', WRITE, '성적 입력', { ctx: { network: 'external', inSemester: true } }),
          ...judged('in', 'in', WRITE, '성적 입력', { ctx: { network: 'campus', inSemester: true } }),
          ...judged('app', 'app', WRITE, '성적 입력', { ctx: { network: 'campus', inSemester: true }, scopes: ['grades:read'] }),
        ],
        [
          { text: 'ABAC: 같은 교수라도 위치가 다르면 거부', after: 'in-res' },
          { text: 'Scope: 허락받지 않은 행동은 거부', after: 'app-res' },
        ],
      ),
    },
    {
      label: '최소 권한',
      title: '버튼을 숨기는 것은 보안이 아니다',
      // 보충: '검사 없는 API'와 나란히 보여 주는 장면
      body: '**최소 권한 원칙**: 필요한 만큼만, 필요한 시간만 준다. 기본값은 **\'거부\'**, 허용을 명시한다.\n\n프론트에서 \'성적 입력\' 버튼을 숨겨도 요청은 curl 등으로 직접 보낼 수 있다. 그래서 **서버에서 매번 검사**한다.',
      pitfall: '인증은 프레임워크가 대부분 해 주지만, 인가는 비즈니스 규칙이라 개발자가 직접 써야 한다. 그래서 가장 자주 빠지는 검사다(→ 6-20 IDOR).',
      state: topo(
        [
          { id: 'stu', label: '학생', sub: '2026001 · student', kind: 'browser', t: 0 },
          { ...GRADE_API, side: -230 },
          { id: 'bare', label: '성적 API', sub: '검사 없음', kind: 'server', t: 420, side: 230 },
        ],
        [
          { from: 'stu', to: 'api' },
          { from: 'stu', to: 'bare' },
        ],
        [
          tags('hidden', { node: 'stu', text: '화면에서 입력 버튼 숨김', tone: 'info' }),
          { kind: 'flow', id: 'curl', path: ['stu', 'api'], label: 'POST /v1/grades', detail: 'curl로 직접', tone: 'request' },
          tags('check', { node: 'api', text: `서버 검사 → ${authorizeWith({ ...WRITE, ...STUDENT }).reason}`, tone: 'defense' }),
          { kind: 'flow', id: 'deny', path: ['api', 'stu'], label: `${authorizeWith({ ...WRITE, ...STUDENT }).status}`, detail: 'forbidden', tone: 'danger' },
          { kind: 'flow', id: 'curl2', path: ['stu', 'bare'], label: 'POST /v1/grades', detail: 'curl로 직접', tone: 'request' },
          { kind: 'flow', id: 'oops', path: ['bare', 'stu'], label: '200 OK', detail: '성적이 바뀜', tone: 'danger' },
          tags('bad', { node: 'bare', text: '버튼만 숨기고 검사 없음', tone: 'threat' }),
        ],
        [
          { text: '서버가 검사하면 403', after: 'deny' },
          { text: '버튼만 숨기면 직접 보낸 요청이 통과한다', after: 'bad' },
        ],
      ),
    },
  ],
  quiz: [
    {
      q: 'API Key와 사용자 로그인 토큰은 같은가? 무엇이 다른가? (Quick Check Q10)',
      answer:
        '다르다. API Key는 어떤 앱 · 프로젝트(프로그램)를 식별하고, 수명이 길며 개발자 콘솔에서 복사해 서버에 보관한다. 로그인 토큰(Access Token)은 어떤 사용자를 식별하고, 분 단위로 짧으며 로그인할 때 자동으로 발급된다. 그래서 API Key만으로는 어떤 사용자의 요청인지 알 수 없어, 사용자별 데이터가 있는 API에는 세션 · 토큰 같은 사용자 인증이 따로 필요하다.',
      why: 'p.37 API Key · Access Token · OAuth Token 비교표와 "API Key만으로는 어떤 사용자인지 알 수 없다".',
    },
  ],
}
