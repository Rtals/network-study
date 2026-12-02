import { LIMIT_PER_MIN, LOCK_AFTER, LOCK_MIN, RETRY_AFTER_S, simulateAttempts } from '../../lib/ratelimit'
import type { StageNote } from '../../scenes/sequence/types'
import type { TopoBeat, TopoLink, TopoNode, TopoTag, TopologyState } from '../../scenes/topology/types'
import type { Step } from '../types'

// 출처: Week06 PDF p.43 (무차별 대입과 Rate Limiting · 공격 방식 4종 · 방어 조합 · 429 응답 · 계정 잠금의 함정)
// 429 · Retry-After · 잠김은 src/lib/ratelimit.ts의 simulateAttempts로 계산한다 (ratelimit.test.ts)
// 패널 글은 배경과 흐름이 보이게 풀어 쓴다. 강의자료에 없는 설명은 // 보충

const tags = (id: string, ...list: TopoTag[]): TopoBeat => ({ kind: 'tags', id, tags: list })

const ATTACKER: TopoNode = { id: 'attacker', label: '공격자', kind: 'attacker', t: 0, side: 230 }
const VICTIM: TopoNode = { id: 'victim', label: '진짜 사용자', sub: 'kim', kind: 'browser', t: 0, side: -230 }
const API: TopoNode = { id: 'api', label: '로그인 API', kind: 'server', t: 400 }
const DB: TopoNode = { id: 'db', label: 'users', sub: 'DB', kind: 'db', t: 780 }

function scene(beats: TopoBeat[], notes: StageNote[], o: { victim?: boolean; tags?: TopoTag[] } = {}): TopologyState {
  const nodes = [ATTACKER, API, DB, ...(o.victim ? [VICTIM] : [])]
  const links: TopoLink[] = [
    { from: 'attacker', to: 'api', style: 'danger' },
    { from: 'api', to: 'db' },
    ...(o.victim ? [{ from: 'victim', to: 'api' }] : []),
  ]
  return { kind: 'topology', nodes, links, tags: o.tags, beats, notes }
}

/** 공격자의 로그인 시도 하나 */
const attempt = (id: string, pw: string, status: number, detail?: string): TopoBeat[] => [
  { kind: 'flow', id: `${id}-req`, path: ['attacker', 'api'], label: 'POST /login', detail: `id=kim · pw=${pw}`, tone: 'danger' },
  { kind: 'flow', id: `${id}-res`, path: ['api', 'attacker'], label: String(status), detail, tone: status === 429 || status === 403 ? 'response' : 'request' },
]

// 3단계: 분당 5회 → 6번째 시도가 429
const LIMITED = simulateAttempts(LIMIT_PER_MIN + 1, { rateLimit: true, lock: 'none' })
const SIXTH = LIMITED.attempts[LIMIT_PER_MIN]
// 5단계: 5회 실패 → 영구 잠금 / 시간 기반 잠금
const PERMANENT = simulateAttempts(LOCK_AFTER, { rateLimit: false, lock: 'permanent' })
const TIMED = simulateAttempts(LOCK_AFTER, { rateLimit: false, lock: 'timed' })

export const rateLimit: Step = {
  id: 'rate-limit',
  no: '6-24',
  title: '무차별 대입과 Rate Limiting',
  slides: [43],
  scene: 'topology',
  sandbox: true,
  phases: [
    {
      label: '무료 확인기',
      title: '틀리면 401, 맞으면 200 — 몇 번이든 물어볼 수 있다',
      body: '로그인 API는 "이 비밀번호가 맞나요?"에 답해 주는 창구다.\n\n시도 횟수에 제한이 없으면, 공격자는 맞을 때까지 계속 물어볼 수 있다. 로그인 API가 공격자에게 **\'무료 비밀번호 확인기\'**가 되는 것이다.',
      state: scene(
        [...attempt('a1', '0000', 401), ...attempt('a2', '0001', 401), ...attempt('a3', '0002', 401), tags('free', { node: 'api', text: '몇 번이든 답해 준다', tone: 'warn' })],
        [{ text: '제한이 없으면 맞을 때까지 시도한다', after: 'free' }],
      ),
    },
    {
      label: '공격 4종',
      title: '무엇을, 얼마나 대입하나',
      body: '· **Brute Force**: 한 계정에 0000~9999 모든 조합을 시도\n· **Dictionary**: 흔한 비밀번호 목록(123456, qwerty…)을 대입\n· **Credential Stuffing**: 다른 사이트에서 유출된 ID/PW 쌍을 그대로 시도\n· **Password Spraying**: 많은 계정에 흔한 비밀번호 1~2개씩 (계정 잠금을 피한다)',
      state: {
        kind: 'topology',
        nodes: [
          { id: 'brute', label: 'Brute Force', kind: 'attacker', t: 0, side: -420 },
          { id: 'dict', label: 'Dictionary', kind: 'attacker', t: 0, side: -140 },
          { id: 'stuff', label: 'Credential', sub: 'Stuffing', kind: 'attacker', t: 0, side: 140 },
          { id: 'spray', label: 'Password', sub: 'Spraying', kind: 'attacker', t: 0, side: 420 },
          { ...API, t: 440 },
        ],
        links: ['brute', 'dict', 'stuff', 'spray'].map((id) => ({ from: id, to: 'api', style: 'danger' as const })),
        beats: [
          { kind: 'flow', id: 'f-brute', path: ['brute', 'api'], label: 'kim', detail: '0000 · 0001 · … · 9999', tone: 'danger' },
          { kind: 'flow', id: 'f-dict', path: ['dict', 'api'], label: 'kim', detail: '123456 · qwerty · …', tone: 'danger' },
          { kind: 'flow', id: 'f-stuff', path: ['stuff', 'api'], label: '유출된 쌍', detail: 'kim / inu1234', tone: 'danger' },
          { kind: 'flow', id: 'f-spray', path: ['spray', 'api'], label: '많은 계정', detail: '모두 123456 한 번씩', tone: 'danger' },
          tags('spray-why', { node: 'spray', text: '계정마다 1~2번 → 잠금 회피', tone: 'threat' }),
        ],
        notes: [{ text: '한 계정을 깊게, 또는 많은 계정을 얕게', after: 'spray-why' }],
      },
    },
    {
      label: '429 제한',
      title: '너무 많이 시도하면 429 Too Many Requests',
      // 보충: 분당 5회라는 예시 값
      body: `IP · 계정별로 시도 횟수를 제한한다. 예를 들어 1분에 ${LIMIT_PER_MIN}회를 넘으면 **429 Too Many Requests**로 답하고, **Retry-After**로 몇 초 뒤에 다시 오라고 알려 준다.\n\n이제 공격자는 같은 시간에 훨씬 적게 물어볼 수밖에 없다.`,
      signal: `HTTP/1.1 429 Too Many Requests · Retry-After: ${RETRY_AFTER_S} · {"detail": "too many login attempts, retry after ${RETRY_AFTER_S}s"}`,
      state: scene(
        [
          tags('count', { node: 'api', text: `1분 동안 ${LIMIT_PER_MIN}회 실패`, tone: 'info' }),
          ...attempt('six', '0005', SIXTH.status, SIXTH.retryAfter !== undefined ? `Retry-After: ${SIXTH.retryAfter}` : undefined),
          tags('limited', { node: 'api', text: `분당 ${LIMIT_PER_MIN}회 초과 → ${SIXTH.status}`, tone: 'defense' }),
        ],
        [{ text: `${SIXTH.n}번째 시도는 ${SIXTH.status}: ${SIXTH.retryAfter}초 뒤에 다시`, after: 'limited' }],
      ),
    },
    {
      label: '방어 조합',
      title: '하나로는 부족하다, 겹쳐서 막는다',
      body: '· IP · 계정별 **시도 횟수 제한** → 429\n· 연속 실패 시 **지연 · CAPTCHA · 일시 잠금**\n· **MFA**: 비밀번호가 맞아도 한 단계 더 (6-9)\n· **유출 비밀번호 목록과 대조**해 가입 거부\n\nCredential Stuffing처럼 비밀번호를 맞혀 버린 공격도 MFA에서 멈춘다.',
      state: scene(
        [
          tags('slow', { node: 'api', text: '연속 실패 → 지연 · CAPTCHA · 일시 잠금', tone: 'defense' }),
          { kind: 'flow', id: 'right', path: ['attacker', 'api'], label: 'POST /login', detail: 'kim / inu1234 (유출된 쌍)', tone: 'danger' },
          { kind: 'flow', id: 'check', path: ['api', 'db'], label: '비밀번호 확인', tone: 'request' },
          { kind: 'flow', id: 'match', path: ['db', 'api'], label: '일치', tone: 'response' },
          tags('mfa', { node: 'api', text: 'MFA 요구 → OTP 없음 → 실패', tone: 'defense' }),
          { kind: 'flow', id: 'signup', path: ['victim', 'api'], label: 'POST /signup', detail: 'pw=123456', tone: 'request' },
          tags('breached', { node: 'api', text: '유출 비밀번호 목록에 있음 → 가입 거부', tone: 'defense' }),
        ],
        [
          { text: '비밀번호를 맞혀도 MFA에서 멈춘다', after: 'mfa' },
          { text: '처음부터 유출된 비밀번호는 못 쓰게 한다', after: 'breached' },
        ],
        { victim: true },
      ),
    },
    {
      label: '잠금 함정',
      title: '영구 잠금은 공격자의 무기가 된다',
      // 보충: 잠김 응답 403 · 알림 문구
      body: `${LOCK_AFTER}회 실패 시 **영구 잠금**이면, 공격자가 남의 계정에 일부러 ${LOCK_AFTER}번 틀려 그 계정을 잠가 버릴 수 있다. 진짜 사용자도 못 들어가니 **서비스 거부**다.\n\n**시간 기반 잠금 + 알림**이 낫다. ${LOCK_MIN}분 뒤 풀리고, 사용자는 누군가 시도했다는 사실을 알게 된다.`,
      signal: 'Rate limit은 보통 앱 코드보다 앞단(Nginx · API Gateway · Cloud WAF)에서 건다 → Week 9~12 Cloud 구조에서 다시 다룬다.',
      keyPoint: '무차별 대입은 횟수 제한 · 지연 · MFA · 유출 비밀번호 대조를 조합해 막고, 잠금은 영구가 아니라 시간 기반 + 알림으로 한다.',
      state: scene(
        [
          tags('five', { node: 'attacker', text: `kim 계정으로 ${LOCK_AFTER}번 틀림`, tone: 'threat' }),
          tags('perm', { node: 'api', text: PERMANENT.unlockAt === Infinity ? '영구 잠금' : '잠금', tone: 'warn' }),
          { kind: 'flow', id: 'v-login', path: ['victim', 'api'], label: 'POST /login', detail: '진짜 비밀번호', tone: 'request' },
          { kind: 'flow', id: 'v-locked', path: ['api', 'victim'], label: '403', detail: 'account locked', tone: 'danger' },
          tags('dos', { node: 'victim', text: PERMANENT.victimBlocked ? '본인도 못 들어감 (서비스 거부)' : '로그인 가능', tone: 'threat' }),
          tags('timed', { node: 'api', text: `시간 기반 잠금: ${LOCK_MIN}분 뒤 풀림`, tone: 'defense' }),
          ...(TIMED.alert ? [{ kind: 'flow', id: 'alert', path: ['api', 'victim'], label: '알림', detail: `누군가 ${LOCK_AFTER}번 틀렸습니다`, tone: 'response' } satisfies TopoBeat] : []),
        ],
        [
          { text: '영구 잠금: 공격자가 남을 잠근다', after: 'dos' },
          { text: '시간 기반 잠금 + 알림이 낫다', after: 'alert' },
        ],
        { victim: true },
      ),
    },
  ],
  quiz: [
    {
      q: '로그인 5회 실패 시 영구 잠금이 왜 위험한가? 어떤 방어 조합이 나은가?',
      answer:
        '공격자가 남의 계정에 일부러 5번 틀려 계정을 잠가 버릴 수 있어, 진짜 사용자가 로그인하지 못하는 서비스 거부가 된다. 대신 IP · 계정별 시도 횟수 제한(429 + Retry-After), 연속 실패 시 지연 · CAPTCHA · 시간 기반 잠금과 사용자 알림, MFA, 유출 비밀번호 대조를 조합하는 것이 낫다.',
      why: 'p.43 방어 조합과 계정 잠금의 함정. (Quick Check 문항이 아니라 이 Step의 확인 문제)',
    },
  ],
}
