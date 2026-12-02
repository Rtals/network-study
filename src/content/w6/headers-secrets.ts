import type { StageNote } from '../../scenes/sequence/types'
import type { TopoBeat, TopoLink, TopoNode, TopoTag, TopologyState } from '../../scenes/topology/types'
import type { Step } from '../types'

// 출처: Week06 PDF p.44 (보안 응답 헤더 표 · curl 확인 · 어디서 붙이나 · Report-Only),
//       p.45 (Secret 관리 — 위험 · 권장 · 4원칙 · AI에 붙여 넣지 않기)
// 패널 글은 배경과 흐름이 보이게 풀어 쓴다. 강의자료에 없는 설명은 // 보충

const tags = (id: string, ...list: TopoTag[]): TopoBeat => ({ kind: 'tags', id, tags: list })
const topo = (nodes: TopoNode[], links: TopoLink[], beats: TopoBeat[], notes: StageNote[]): TopologyState => ({ kind: 'topology', nodes, links, beats, notes })

/* ── 1~4단계: 브라우저 ← 서버 ── */

const BROWSER: TopoNode = { id: 'browser', label: '브라우저', kind: 'browser', t: 0 }
const SERVER: TopoNode = { id: 'server', label: 'portal.inu.ac.kr', sub: '서버', kind: 'server', t: 420 }
const BASE_LINK: TopoLink = { from: 'browser', to: 'server' }

const HSTS = 'Strict-Transport-Security: max-age=31536000; includeSubDomains'
const CSP = "Content-Security-Policy: default-src 'self'; script-src 'self'"

/* ── 6~7단계: 개발자 → GitHub → 봇 ── */

const DEV: TopoNode = { id: 'dev', label: '개발자 PC', sub: 'app.py', kind: 'browser', t: 0 }
const GITHUB: TopoNode = { id: 'github', label: 'GitHub', sub: '공개 저장소', kind: 'server', t: 400 }
const BOT: TopoNode = { id: 'bot', label: '수집 봇', kind: 'attacker', t: 800 }
const REPO_LINKS: TopoLink[] = [
  { from: 'dev', to: 'github' },
  { from: 'github', to: 'bot', style: 'danger' },
]

export const headersSecrets: Step = {
  id: 'headers-secrets',
  no: '6-25',
  title: '보안 응답 헤더와 Secret 관리',
  slides: [44, 45],
  scene: 'topology',
  phases: [
    {
      label: '헤더로 지시',
      title: '응답 헤더 한 줄로 켜는 브라우저 방어',
      body: '서버는 응답 헤더로 **"이 페이지는 이렇게 다뤄 달라"**고 브라우저에 지시한다.\n\n코드를 고치지 않아도 헤더 한 줄로 켤 수 있는 방어가 여섯 가지 있다. 다음 단계에서 둘씩 본다.',
      state: topo(
        [BROWSER, SERVER],
        [BASE_LINK],
        [
          { kind: 'flow', id: 'res', path: ['server', 'browser'], label: '200 OK', detail: '+ 보안 헤더 6개', tone: 'response' },
          tags(
            'six',
            { node: 'browser', text: 'Strict-Transport-Security', tone: 'term' },
            { node: 'browser', text: 'Content-Security-Policy', tone: 'term' },
            { node: 'browser', text: 'X-Content-Type-Options', tone: 'term' },
            { node: 'browser', text: 'frame-ancestors', tone: 'term' },
            { node: 'browser', text: 'Referrer-Policy', tone: 'term' },
            { node: 'browser', text: 'Cache-Control', tone: 'term' },
          ),
        ],
        [{ text: '서버가 헤더로 브라우저에게 규칙을 건넨다', after: 'six' }],
      ),
    },
    {
      label: 'HSTS·CSP',
      title: 'HTTPS만 쓰고, 허용된 스크립트만 실행한다',
      signal: `${HSTS}\n${CSP}`,
      body: '· **HSTS**(Strict-Transport-Security): 브라우저가 이 사이트를 **HTTPS로만** 접속하게 강제한다. max-age=31536000은 1년 동안 기억하라는 뜻이다 (6-7)\n· **CSP**(Content-Security-Policy): **허용된 출처의 스크립트만** 실행해 XSS 피해를 줄인다 (6-21)',
      state: topo(
        [BROWSER, SERVER],
        [BASE_LINK],
        [
          { kind: 'flow', id: 'hsts', path: ['server', 'browser'], label: '200 OK', detail: HSTS.slice(0, 40) + '…', tone: 'response' },
          tags('remember', { node: 'browser', text: '1년 동안 HTTPS만', tone: 'defense' }),
          // 보충: 주소창에 http://를 써도 브라우저가 https로 바꿔 접속하는 장면
          { kind: 'flow', id: 'typed', path: ['browser', 'server'], label: 'https://portal…', detail: '주소창엔 http://로 씀', tone: 'request' },
          { kind: 'flow', id: 'csp', path: ['server', 'browser'], label: '200 OK', detail: "CSP: script-src 'self'", tone: 'response' },
          tags('csp-ok', { node: 'browser', text: '허용된 출처의 스크립트만', tone: 'defense' }),
        ],
        [
          { text: 'HSTS: http로 써도 https로만 간다', after: 'typed' },
          { text: 'CSP: 허용 목록 밖 스크립트는 실행 ✕', after: 'csp-ok' },
        ],
      ),
    },
    {
      label: 'nosniff',
      title: '파일을 추측하지 않고, 남의 iframe에 들어가지 않는다',
      body: '· **X-Content-Type-Options: nosniff**: 브라우저가 Content-Type을 **추측하지 않는다.** 업로드된 파일이 스크립트로 실행되는 것을 막는다\n· **X-Frame-Options: DENY / CSP frame-ancestors \'none\'**: 다른 사이트가 이 페이지를 **iframe으로 감싸지 못하게** 한다. 투명한 iframe 위에 버튼을 겹쳐 클릭을 훔치는 Clickjacking을 막는다',
      state: topo(
        [BROWSER, SERVER, { id: 'evil', label: 'evil.example', sub: 'iframe으로 감쌈', kind: 'attacker', t: 0, side: 330 }],
        [BASE_LINK, { from: 'evil', to: 'browser', style: 'danger' }],
        [
          { kind: 'flow', id: 'file', path: ['server', 'browser'], label: '200 text/plain', detail: 'nosniff', tone: 'response' },
          tags('nosniff', { node: 'browser', text: '추측 ✕ → 스크립트로 실행 ✕', tone: 'defense' }),
          { kind: 'flow', id: 'frame', path: ['evil', 'browser'], label: '<iframe src=portal…>', tone: 'danger' },
          { kind: 'flow', id: 'framed', path: ['server', 'browser'], label: '200 OK', detail: "frame-ancestors 'none'", tone: 'response' },
          tags('deny', { node: 'browser', text: 'iframe 표시 거부 → Clickjacking ✕', tone: 'defense' }),
        ],
        [
          { text: 'nosniff: 글자 파일은 글자로만', after: 'nosniff' },
          { text: 'frame-ancestors: 남의 페이지 안에 안 들어간다', after: 'deny' },
        ],
      ),
    },
    {
      label: 'Referrer',
      title: '주소를 흘리지 않고, 성적 페이지를 남기지 않는다',
      body: '· **Referrer-Policy: strict-origin-when-cross-origin**: 다른 사이트로 이동할 때 **출처(도메인)만** 보내고, URL 경로 · 쿼리는 보내지 않는다\n· **Cache-Control: no-store**: 개인정보 응답을 **저장하지 않게** 한다. 공용 PC · 프록시에 성적 페이지가 남지 않는다',
      state: topo(
        [
          BROWSER,
          SERVER,
          { id: 'ext', label: '다른 사이트', sub: '외부 링크', kind: 'server', t: 420, side: 320 },
          { id: 'cache', label: '공용 PC · 프록시', sub: '캐시', kind: 'storage', t: 210, side: -320 },
        ],
        [BASE_LINK, { from: 'browser', to: 'ext' }, { from: 'browser', to: 'cache' }],
        [
          { kind: 'flow', id: 'go', path: ['browser', 'ext'], label: '링크 이동', detail: 'Referer: https://portal.inu.ac.kr', tone: 'request' },
          tags('origin', { node: 'ext', text: '/grades?sid=… 는 안 보임', tone: 'defense' }),
          { kind: 'flow', id: 'grades', path: ['server', 'browser'], label: '200 [성적]', detail: 'Cache-Control: no-store', tone: 'response' },
          tags('nostore', { node: 'cache', text: '저장하지 않음', tone: 'defense' }),
        ],
        [
          { text: 'Referrer: 도메인만 보낸다', after: 'origin' },
          { text: 'no-store: 개인정보 응답은 남기지 않는다', after: 'nostore' },
        ],
      ),
    },
    {
      label: '어디서',
      title: '앞단에서 일괄로, 관찰한 뒤에 엄격하게',
      body: '보안 헤더는 보통 **Nginx · Reverse Proxy**에서 모든 응답에 일괄로 붙이거나, **FastAPI middleware**에서 모든 응답에 추가한다.\n\n내 서비스에 헤더가 붙었는지는 curl로 바로 확인할 수 있다.',
      signal: '$ curl -sI https://www.example.com | grep -iE "strict-transport|content-security|x-frame|nosniff"',
      pitfall: 'CSP는 강력하지만 처음부터 엄격하게 걸면 페이지가 깨진다 → Content-Security-Policy-Report-Only로 먼저 관찰한 뒤 적용한다.',
      state: topo(
        [BROWSER, { id: 'nginx', label: 'Nginx', sub: 'Reverse Proxy', kind: 'network', t: 380 }, { id: 'app', label: 'FastAPI', sub: '앱', kind: 'server', t: 760 }],
        [
          { from: 'browser', to: 'nginx' },
          { from: 'nginx', to: 'app' },
        ],
        [
          { kind: 'flow', id: 'raw', path: ['app', 'nginx'], label: '200 OK', detail: '앱의 응답', tone: 'response' },
          tags('add', { node: 'nginx', text: '모든 응답에 보안 헤더 일괄 추가', tone: 'defense' }),
          { kind: 'flow', id: 'out', path: ['nginx', 'browser'], label: '200 OK', detail: '+ 보안 헤더', tone: 'response' },
          tags('report', { node: 'browser', text: 'CSP는 Report-Only로 먼저 관찰', tone: 'info' }),
        ],
        [{ text: '한 곳에서 붙이면 빠뜨리는 응답이 없다', after: 'out' }],
      ),
    },
    {
      label: '코드에 비밀',
      title: 'push되는 순간 전 세계에 공개된다',
      // 보충: 훔친 HS256 키로 JWT를 직접 서명하는 결과 (6-14와 잇기)
      body: 'JWT 서명 키 · DB 비밀번호 · API Key는 **\'코드\'가 아니라 \'설정\'**이다.\n\n코드에 적은 채 GitHub에 push하면 그 순간 **전 세계에 공개**되고, 봇이 **수 분 안에** 수집해 악용한다. HS256 키를 손에 넣은 사람은 원하는 role로 JWT를 직접 서명할 수 있다(6-14).',
      signal: '✕ SECRET_KEY = "mysecretkey" · DATABASE_URL = "postgresql://admin:1234@db/app"',
      state: topo(
        [DEV, GITHUB, BOT],
        REPO_LINKS,
        [
          tags('code', { node: 'dev', text: 'SECRET_KEY = "mysecretkey"', tone: 'warn' }, { node: 'dev', text: 'postgresql://admin:1234@db/app', tone: 'warn' }),
          { kind: 'flow', id: 'push', path: ['dev', 'github'], label: 'git push', detail: '비밀이 든 코드', tone: 'request' },
          { kind: 'flow', id: 'scrape', path: ['github', 'bot'], label: '수 분 안에 수집', detail: 'mysecretkey', tone: 'danger' },
          tags('abuse', { node: 'bot', text: '이 키로 JWT를 직접 서명', tone: 'threat' }),
        ],
        [{ text: '코드에 적은 비밀은 공개된 비밀이다', after: 'abuse' }],
      ),
    },
    {
      label: '환경 변수',
      title: '코드에는 이름만, 값은 환경에',
      body: '비밀은 **환경 변수**에서 읽는다. 값이 없으면 서버가 아예 시작하지 않게 해 실수를 빨리 드러낸다.\n· **.env**는 로컬 전용으로 쓰고 **.gitignore**에 추가한다\n· 키는 사람이 짓지 않고 무작위로 만든다',
      signal: '○ SECRET_KEY = os.environ["JWT_SECRET"]  # 없으면 시작 실패 · $ python -c "import secrets; print(secrets.token_hex(32))"',
      state: topo(
        [DEV, GITHUB, BOT],
        REPO_LINKS,
        [
          tags('env', { node: 'dev', text: 'os.environ["JWT_SECRET"]', tone: 'term' }, { node: 'dev', text: '.env 는 .gitignore에', tone: 'info' }),
          { kind: 'flow', id: 'push', path: ['dev', 'github'], label: 'git push', detail: '.env 없음', tone: 'request' },
          tags('name', { node: 'github', text: '코드에는 이름만 있음', tone: 'defense' }),
          { kind: 'flow', id: 'scrape', path: ['github', 'bot'], label: '수집 시도', tone: 'danger' },
          tags('nothing', { node: 'bot', text: '가져갈 비밀이 없다', tone: 'defense' }),
        ],
        [{ text: '저장소에 비밀이 없으면 새어 나갈 것도 없다', after: 'nothing' }],
      ),
    },
    {
      label: '4원칙',
      title: '길고 무작위로, 환경별로, 유출되면 교체',
      body: '· **길고 무작위로**: JWT HS256 비밀키는 최소 256비트(32바이트) 무작위 값. "secret", "changeme" 금지\n· **환경별로 다르게**: 개발 · 스테이징 · 운영이 같은 키를 쓰지 않는다\n· **유출 시 즉시 교체**: Git 기록에서 지워도 이미 복제됐다고 가정한다 → 폐기 · 재발급(Rotation)이 먼저\n· **전용 저장소**: 운영 환경은 Secret Manager(AWS · GCP · Vault) · Kubernetes Secret (Week 9~12)',
      keyPoint: 'AI에게 코드를 붙여 넣을 때도 마찬가지다 — 실제 키 · 토큰 · 비밀번호가 들어 있는 .env나 로그를 그대로 붙여 넣지 않는다.',
      state: topo(
        [
          { id: 'sm', label: 'Secret Manager', sub: 'AWS · GCP · Vault', kind: 'db', t: 0 },
          { id: 'devenv', label: '개발', kind: 'server', t: 420, side: -320 },
          { id: 'stage', label: '스테이징', kind: 'server', t: 420 },
          { id: 'prod', label: '운영', kind: 'server', t: 420, side: 320 },
        ],
        [
          { from: 'sm', to: 'devenv' },
          { from: 'sm', to: 'stage' },
          { from: 'sm', to: 'prod' },
        ],
        [
          { kind: 'flow', id: 'k1', path: ['sm', 'devenv'], label: 'JWT_SECRET', detail: '개발용 · 256비트 무작위', tone: 'response' },
          tags('weak', { node: 'devenv', text: '"secret" · "changeme" 금지', tone: 'threat' }),
          { kind: 'flow', id: 'k2', path: ['sm', 'stage'], label: 'JWT_SECRET', detail: '스테이징용 · 다른 키', tone: 'response' },
          { kind: 'flow', id: 'k3', path: ['sm', 'prod'], label: 'JWT_SECRET', detail: '운영용 · 다른 키', tone: 'response' },
          tags('rotate', { node: 'prod', text: '유출되면 폐기 · 재발급 먼저', tone: 'warn' }),
        ],
        [{ text: '환경마다 다른 키, 한 곳에서 관리하고 바로 교체', after: 'rotate' }],
      ),
    },
  ],
  quiz: [
    {
      q: 'JWT 비밀키를 코드에 적어 GitHub에 올렸다. 그 커밋을 지우면 해결되는가?',
      answer:
        '아니다. push되는 순간 공개되고 봇이 수 분 안에 수집하므로, Git 기록에서 지워도 이미 복제됐다고 가정해야 한다. 먼저 그 키를 폐기하고 새 키를 발급(Rotation)해야 한다. 이후에는 키를 코드가 아니라 환경 변수(.env는 .gitignore에) 또는 Secret Manager에 두고, 256비트 이상의 무작위 값을 환경별로 다르게 쓴다.',
      why: 'p.45 위험 · 권장 · 4원칙의 "유출 시 즉시 교체". (Quick Check 문항이 아니라 이 Step의 확인 문제)',
    },
  ],
}
