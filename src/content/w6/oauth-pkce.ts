import type { StageNote } from '../../scenes/sequence/types'
import type { TopoBeat, TopoLink, TopoNode, TopoTag, TopologyState } from '../../scenes/topology/types'
import type { Step } from '../types'

// 출처: Week06 PDF p.34 (OAuth 2.0 — 왜 필요한가 · 역할 표), p.35 (발레파킹 키 · scope · 만료 · 회수 · OIDC),
//       p.36 (Authorization Code Flow + PKCE ①~⑦ · 용어 표 · Implicit Flow 비권장)
// 패널 글은 배경과 흐름이 보이게 풀어 쓴다. 강의자료에 없는 설명은 // 보충

const tags = (id: string, ...list: TopoTag[]): TopoBeat => ({ kind: 'tags', id, tags: list })

// 왼쪽 아래: 나 → 가운데 위: Auth Server, 가운데 아래: 시간표 앱 → 오른쪽 위: Calendar API
const NODES: TopoNode[] = [
  { id: 'me', label: '나', sub: '브라우저', kind: 'browser', t: 0 },
  { id: 'auth', label: '구글 인증 서버', sub: 'accounts.google.com', kind: 'auth', t: 380, side: -230 },
  { id: 'app', label: '시간표 앱', sub: 'Client', kind: 'phone', t: 380, side: 230 },
  { id: 'api', label: 'Calendar API', sub: 'Resource Server', kind: 'server', t: 760 },
]
const LINKS: TopoLink[] = [
  { from: 'me', to: 'auth' },
  { from: 'me', to: 'app' },
  { from: 'app', to: 'auth' },
  { from: 'app', to: 'api' },
]

function oauthScene(beats: TopoBeat[], notes: StageNote[], o: { tags?: TopoTag[]; attacker?: boolean } = {}): TopologyState {
  const nodes = [...NODES]
  const links = [...LINKS]
  if (o.attacker) {
    nodes.push({ id: 'evil', label: '악성 앱', sub: '같은 기기', kind: 'attacker', t: 60, side: 420 })
    links.push({ from: 'me', to: 'evil', style: 'danger' }, { from: 'evil', to: 'auth', style: 'danger' })
  }
  return { kind: 'topology', nodes, links, tags: o.tags, beats, notes }
}

const STEP_1: TopoBeat = {
  kind: 'flow',
  id: 'c1',
  path: ['app', 'me', 'auth'],
  label: '1. 로그인 페이지로',
  detail: 'client_id · scope · state · challenge',
  tone: 'request',
}

export const oauthPkce: Step = {
  id: 'oauth-pkce',
  no: '6-18',
  title: 'OAuth 2.0과 PKCE',
  slides: [34, 35, 36],
  scene: 'topology',
  star: true,
  easy: {
    title: "OAuth를 '발레파킹 키'로 이해하기",
    body: '집 열쇠까지 달린 꾸러미가 아니라, 운전만 되는 키를 준다.\n\n**마스터 키 꾸러미 = 비밀번호를 통째로 주는 것**\n· 차 시동 · 트렁크 · 글러브박스\n· 집 현관 · 사무실 · 우편함\n\n**발레 키(Valet Key) = scope가 제한된 Access Token**\n· 시동과 문 열기만 가능\n· 트렁크 · 집 열쇠는 없음\n· 주차 후 돌려받으면 끝\n\n**누가 발레 키를 주나?**\n차주인(나)이 직접 확인하고, 자동차 회사(구글)가 만들어 준다. 주차요원(앱)은 마스터 키를 본 적이 없다.\n\n· "시동만 가능" = scope (calendar.events) → 필요한 최소 권한만 요청\n· "오늘 저녁까지만" = Access Token 만료 (예: 1시간) → 시간 제한\n· "키 회수" = 구글 계정 → 연결된 앱 → 액세스 삭제 → 비밀번호 변경 없이 그 앱만 차단',
  },
  phases: [
    {
      label: '비밀번호',
      title: '앱에 구글 비밀번호를 준다면?',
      body: '"시간표 앱이 내 구글 캘린더에 일정을 넣게 하고 싶다." 가장 쉬운 방법은 앱에 구글 비밀번호를 주는 것이다.\n\n하지만 그러면 앱이 **나와 똑같은 권한**을 갖게 된다. 캘린더만 필요한데 메일 · 드라이브 · 결제까지 할 수 있다.',
      state: oauthScene(
        [
          { kind: 'flow', id: 'give', path: ['me', 'app'], label: '구글 비밀번호', tone: 'danger' },
          { kind: 'flow', id: 'login', path: ['app', 'auth'], label: '내 비밀번호로 로그인', tone: 'danger' },
          tags(
            'risks',
            { node: 'app', text: '메일·드라이브·결제까지 전부 (권한 과다)', tone: 'threat' },
            { node: 'app', text: '앱이 털리면 비밀번호 유출', tone: 'threat' },
            { node: 'app', text: '앱만 끊으려면 비밀번호 변경', tone: 'threat' },
            { node: 'app', text: 'MFA 계정은 동작조차 안 함', tone: 'threat' },
          ),
        ],
        [{ text: '비밀번호를 주면 앱이 곧 나다', after: 'risks' }],
      ),
    },
    {
      label: '위임',
      title: "비밀번호 대신 '캘린더 쓰기' 토큰만",
      body: 'OAuth 2.0은 권한을 **위임**한다.\n· 비밀번호는 **구글 로그인 화면에만** 입력한다\n· 앱은 \'캘린더 쓰기\'만 가능한 **Access Token**을 받는다 (scope)\n· 언제든 구글 설정에서 **그 앱만** 연결을 끊을 수 있다\n· 앱이 털려도 비밀번호는 안전하다',
      state: oauthScene(
        [
          { kind: 'flow', id: 'pw', path: ['me', 'auth'], label: '비밀번호 + 동의', detail: '구글 화면에만', tone: 'request' },
          { kind: 'flow', id: 'token', path: ['auth', 'app'], label: 'Access Token', detail: 'scope: 캘린더 쓰기', tone: 'response' },
          { kind: 'flow', id: 'call', path: ['app', 'api'], label: '일정 추가', detail: 'Bearer token', tone: 'request' },
          tags('safe', { node: 'app', text: '언제든 그 앱만 연결 해제', tone: 'defense' }, { node: 'app', text: '앱이 털려도 비밀번호 안전', tone: 'defense' }),
        ],
        [{ text: '앱은 비밀번호 대신 범위가 정해진 토큰을 받는다', after: 'safe' }],
      ),
    },
    {
      label: '4가지 역할',
      title: '누가 무엇을 하나',
      body: 'OAuth에는 네 가지 역할이 있다.\n· **Resource Owner** (나): "이 앱에 캘린더 쓰기를 허락합니다" 동의\n· **Client** (시간표 앱): 권한을 요청하고 Access Token으로 API 호출\n· **Authorization Server** (accounts.google.com): 로그인 · 동의 화면 제공, 토큰 발급\n· **Resource Server** (Google Calendar API): 토큰을 검증하고 데이터 제공',
      state: oauthScene(
        [
          tags('owner', { node: 'me', text: 'Resource Owner', tone: 'term' }, { node: 'me', text: '"허락합니다" 동의', tone: 'info' }),
          tags('client', { node: 'app', text: 'Client', tone: 'term' }, { node: 'app', text: '권한 요청 · 토큰으로 API 호출', tone: 'info' }),
          tags('as', { node: 'auth', text: 'Authorization Server', tone: 'term' }, { node: 'auth', text: '로그인·동의 화면 · 토큰 발급', tone: 'info' }),
          tags('rs', { node: 'api', text: 'Resource Server', tone: 'term' }, { node: 'api', text: '토큰 검증 · 데이터 제공', tone: 'info' }),
        ],
        [{ text: '동의하는 사람, 요청하는 앱, 발급하는 서버, 지키는 서버', after: 'rs' }],
      ),
    },
    {
      label: 'Code 받기',
      title: '①~③ 브라우저를 거쳐 1회용 교환권을 받는다',
      body: '앱은 사용자를 구글 로그인 페이지로 보내고(①), 사용자는 구글에 로그인해 동의한다(②). 구글은 등록된 주소로 **code**를 돌려준다(③).\n\n브라우저 주소창으로 오가는 것은 **토큰이 아니라 code**다. code는 짧은 수명의 1회용 교환권이다.\n· client_id: 앱의 공개 식별자\n· redirect_uri: 코드를 돌려받을 등록된 주소\n· state: CSRF 방지용 난수',
      state: oauthScene(
        [
          STEP_1,
          { kind: 'flow', id: 'c2', path: ['me', 'auth'], label: '2. 구글 로그인', detail: '"캘린더 허용" 동의', tone: 'request' },
          { kind: 'flow', id: 'c3', path: ['auth', 'me'], label: '3. redirect_uri', detail: '?code=AbC123', tone: 'response' },
          tags('code', { node: 'me', text: 'code: 1회용 교환권', tone: 'term' }),
        ],
        [{ text: '주소창으로 오는 것은 토큰이 아니라 code', after: 'code' }],
      ),
    },
    {
      label: '뒷단 교환',
      title: '④~⑦ 토큰은 주소창이 아닌 뒷단 요청으로',
      body: '브라우저는 code를 앱에 넘기고(④), 앱이 code를 들고 **뒷단에서** Auth Server에 토큰을 요청한다(⑤⑥). 그 토큰으로 API를 호출한다(⑦).\n\n토큰은 브라우저 주소창에 한 번도 나타나지 않는다.',
      pitfall: '토큰을 URL로 바로 주던 Implicit Flow는 더 이상 권장되지 않는다(OAuth 2.0 Security BCP). 지금은 SPA · 모바일도 Code + PKCE를 쓴다.',
      state: oauthScene(
        [
          { kind: 'flow', id: 'c4', path: ['me', 'app'], label: '4. code 전달', tone: 'request' },
          { kind: 'flow', id: 'c5', path: ['app', 'auth'], label: '5. POST /token', detail: 'code + verifier', tone: 'request' },
          { kind: 'flow', id: 'c6', path: ['auth', 'app'], label: '6. access_token', tone: 'response' },
          { kind: 'flow', id: 'c7', path: ['app', 'api'], label: '7. GET /calendar/events', detail: 'Bearer access_token', tone: 'request' },
          { kind: 'flow', id: 'ok', path: ['api', 'app'], label: '200 OK', detail: '[일정]', tone: 'response' },
        ],
        [{ text: '토큰은 앱과 서버 사이 뒷단에서만 오간다', after: 'ok' }],
      ),
    },
    {
      label: 'PKCE',
      title: '코드를 훔쳐도 토큰은 못 받는다',
      body: '③의 code는 주소창을 지나므로 같은 기기의 악성 앱이 가로챌 수 있다. **PKCE**가 이것을 막는다.\n· ①에서 앱이 비밀값(verifier)의 해시(**challenge**)를 먼저 보낸다\n· ⑤에서 원래 비밀값(**verifier**)을 보여 준다\n· 서버는 verifier의 해시가 challenge와 같은지 확인한다\n\n코드를 훔친 공격자는 비밀값이 없어 토큰을 받지 못한다.',
      state: oauthScene(
        [
          tags('keep', { node: 'auth', text: 'challenge 보관 (1단계에서 받음)', tone: 'info' }),
          { kind: 'flow', id: 'steal', path: ['me', 'evil'], label: 'code 가로챔', detail: 'code=AbC123', tone: 'danger' },
          { kind: 'flow', id: 'try', path: ['evil', 'auth'], label: 'POST /token', detail: 'code만 · verifier 없음', tone: 'danger' },
          tags('deny', { node: 'auth', text: 'verifier 없음 → 거부', tone: 'defense' }),
          { kind: 'flow', id: 'no', path: ['auth', 'evil'], label: '거부', tone: 'danger' },
          { kind: 'flow', id: 'real', path: ['app', 'auth'], label: '5. POST /token', detail: 'code + verifier', tone: 'request' },
          tags('match', { node: 'auth', text: 'SHA-256(verifier) = challenge ✓', tone: 'defense' }),
          { kind: 'flow', id: 'issue', path: ['auth', 'app'], label: '6. access_token', tone: 'response' },
        ],
        [
          { text: '공격자: code는 있어도 verifier가 없다', after: 'no' },
          { text: 'verifier를 가진 진짜 앱만 토큰을 받는다', after: 'issue' },
        ],
        { attacker: true },
      ),
    },
    {
      label: 'scope',
      title: '필요한 만큼만, 언제든 회수',
      // 보충: scope 밖 요청의 403 예시
      body: '**scope**는 앱이 요청하는 권한 범위다(예: calendar.events).\n· 필요한 **최소 권한**만 요청한다\n· Access Token은 짧게 만료된다 (예: 1시간)\n· 구글 계정 → 연결된 앱 → 액세스 삭제로, **비밀번호 변경 없이 그 앱만** 차단한다',
      signal: "OAuth는 '인가(권한 위임)' 프로토콜이다. '구글로 로그인'처럼 신원(인증)까지 받으려면 그 위에 OpenID Connect(ID Token)를 얹는다.",
      keyPoint: '비밀번호 대신 scope가 제한된 토큰을 위임받으므로, 앱은 비밀번호를 볼 일이 없고 허락받은 일만 할 수 있다. (Quick Check Q9)',
      state: oauthScene(
        [
          { kind: 'flow', id: 'cal', path: ['app', 'api'], label: 'GET /calendar/events', detail: 'scope 안', tone: 'request' },
          { kind: 'flow', id: 'cal-ok', path: ['api', 'app'], label: '200 OK', tone: 'response' },
          { kind: 'flow', id: 'mail', path: ['app', 'api'], label: 'GET /gmail/messages', detail: 'scope 밖', tone: 'request' },
          { kind: 'flow', id: 'mail-no', path: ['api', 'app'], label: '403', detail: '허락받지 않은 범위', tone: 'danger' },
          { kind: 'flow', id: 'revoke', path: ['me', 'auth'], label: '연결된 앱 → 액세스 삭제', tone: 'request' },
          tags('revoked', { node: 'auth', text: '시간표 앱 토큰 폐기', tone: 'warn' }),
          { kind: 'flow', id: 'again', path: ['app', 'api'], label: 'GET /calendar/events', tone: 'request' },
          { kind: 'flow', id: 'gone', path: ['api', 'app'], label: '401', detail: '회수된 토큰', tone: 'danger' },
        ],
        [
          { text: 'scope 밖은 거절된다', after: 'mail-no' },
          { text: '비밀번호를 바꾸지 않고 그 앱만 끊는다', after: 'gone' },
        ],
        { tags: [{ node: 'app', text: 'scope: calendar.events', tone: 'term' }] },
      ),
    },
  ],
  quiz: [
    {
      q: 'OAuth 2.0은 왜 비밀번호를 앱에 주지 않아도 되는가? scope의 역할은? (Quick Check Q9)',
      answer:
        '비밀번호는 Authorization Server(구글)의 로그인 화면에만 입력하고, 앱은 사용자가 동의한 범위만큼만 쓸 수 있는 Access Token을 위임받기 때문이다. 앱은 비밀번호를 볼 일이 없으므로 앱이 털려도 비밀번호는 안전하고, 그 앱만 연결을 끊을 수 있다. scope는 그 토큰으로 할 수 있는 일의 범위(예: calendar.events)를 정해, 앱이 필요한 최소 권한만 갖게 한다.',
      why: 'p.34 "OAuth 2.0으로 위임한다면"과 p.35 scope · 만료 · 키 회수 표.',
    },
  ],
}
