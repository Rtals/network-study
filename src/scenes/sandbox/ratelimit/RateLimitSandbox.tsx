import { useEffect, useId, useMemo, useState } from 'react'
import { StageFrame } from '../../../components/stage/StageFrame'
import {
  ATTACK_EVERY_S,
  exhaustSeconds,
  fmtSeconds,
  LIMIT_PER_MIN,
  LOCK_AFTER,
  LOCK_MIN,
  responseText,
  simulateAttempts,
  type Attempt,
  type LockPolicy,
} from '../../../lib/ratelimit'
import { useStudyStore } from '../../../store/useStudyStore'
import { directionColors, protocolColors } from '../../../theme'

const MAX = 30
const LOCKS: { id: LockPolicy; label: string }[] = [
  { id: 'none', label: '없음' },
  { id: 'permanent', label: `${LOCK_AFTER}회 → 영구` },
  { id: 'timed', label: `${LOCK_MIN}분 + 알림` },
]

// 시간축 (viewBox 1000 × 400): 0초 ~ 58초
const X0 = 70
const X1 = 950
const SPAN = (MAX - 1) * ATTACK_EVERY_S
const x = (s: number) => X0 + ((X1 - X0) * s) / SPAN
const Y = 200
const INK = '#34302b'
const MUTED = '#6f6961'

const DOT: Record<Attempt['status'], { fill: string; stroke: string; label: string }> = {
  401: { fill: '#ebe5dc', stroke: '#8b847a', label: '401 틀림' },
  429: { fill: directionColors.backwardFill, stroke: directionColors.backward, label: '429 너무 많음' },
  403: { fill: protocolColors.error.bg, stroke: protocolColors.error.fg, label: '403 잠김' },
}

/**
 * 6-24 직접 해보기: 시도 횟수 슬라이더.
 * 공격자가 2초마다 틀린 비밀번호로 시도할 때, Rate Limit과 잠금 정책에 따라 응답이 어떻게 바뀌는지 본다.
 * 계산은 src/lib/ratelimit.ts. 그림 위의 시뮬레이션이며 실제 요청을 보내지 않는다.
 */
export function RateLimitSandbox() {
  const setEvents = useStudyStore((s) => s.setEvents)
  const [count, setCount] = useState(12)
  const [rateLimit, setRateLimit] = useState(true)
  const [lock, setLock] = useState<LockPolicy>('none')
  const sliderId = useId()

  const policy = useMemo(() => ({ rateLimit, lock }), [rateLimit, lock])
  const run = useMemo(() => simulateAttempts(count, policy), [count, policy])
  const last = run.attempts.at(-1)
  const tally = run.attempts.reduce((m, a) => ({ ...m, [a.status]: (m[a.status] ?? 0) + 1 }), {} as Record<number, number>)
  const checked = tally[401] ?? 0

  useEffect(() => {
    setEvents(run.attempts.map((a) => `${String(a.at).padStart(2, ' ')}초  ${a.n}번째 시도 → ${a.status}${a.retryAfter !== undefined ? ` (Retry-After: ${a.retryAfter})` : ''}`))
  }, [run, setEvents])

  return (
    <div className="flex w-full flex-wrap items-start justify-center gap-4">
      <StageFrame className="flex-[999_1_480px]">
        <div className="absolute inset-0 flex flex-col gap-2 p-4">
          <svg viewBox="0 0 1000 400" className="min-h-0 w-full flex-1" role="img" aria-label={`로그인 시도 ${count}회의 응답`}>
            <text x={X0} y={60} fontSize="22" fontWeight="800" fill={INK} fontFamily="var(--font-mono)">
              공격자의 로그인 시도 ({ATTACK_EVERY_S}초마다)
            </text>
            <text x={X0} y={92} fontSize="15" fill={MUTED} fontFamily="var(--font-mono)">
              {rateLimit ? `Rate Limit: 분당 ${LIMIT_PER_MIN}회` : 'Rate Limit 없음'} · 잠금: {LOCKS.find((l) => l.id === lock)!.label}
            </text>

            {/* 잠긴 구간 */}
            {run.lockedAt !== undefined && (
              <g>
                <rect x={x(run.lockedAt) + 14} y={Y - 44} width={X1 + 20 - x(run.lockedAt) - 14} height={88} rx="12" fill={protocolColors.error.bg} stroke={protocolColors.error.fg} strokeDasharray="6 5" strokeWidth="1.3" />
                <text x={x(run.lockedAt) + 26} y={Y - 54} fontSize="14" fontWeight="800" fill={protocolColors.error.fg} fontFamily="var(--font-mono)">
                  {lock === 'permanent' ? '영구 잠금 — 진짜 사용자도 못 들어감' : `${LOCK_MIN}분 잠금 + 사용자에게 알림`}
                </text>
              </g>
            )}

            <line x1={X0 - 20} y1={Y} x2={X1 + 20} y2={Y} stroke="#ddd3c5" strokeWidth="1.5" />
            {run.attempts.map((a) => (
              <circle key={a.n} cx={x(a.at)} cy={Y} r={a.status === 401 ? 10 : 12} fill={DOT[a.status].fill} stroke={DOT[a.status].stroke} strokeWidth="2" />
            ))}

            {/* 시간축 */}
            <line x1={X0 - 20} y1={Y + 80} x2={X1 + 20} y2={Y + 80} stroke={INK} strokeWidth="1.3" />
            {[0, 10, 20, 30, 40, 50].map((s) => (
              <g key={s} fontFamily="var(--font-mono)">
                <line x1={x(s)} y1={Y + 74} x2={x(s)} y2={Y + 86} stroke={INK} strokeWidth="1.3" />
                <text x={x(s)} y={Y + 108} textAnchor="middle" fontSize="14" fill={MUTED}>
                  {s}초
                </text>
              </g>
            ))}

            {/* 범례 */}
            {([401, 429, 403] as const).map((s, i) => (
              <g key={s} transform={`translate(${X0 + i * 210} ${Y + 160})`} fontFamily="var(--font-mono)">
                <circle cx={10} cy={-5} r={9} fill={DOT[s].fill} stroke={DOT[s].stroke} strokeWidth="2" />
                <text x={28} y={0} fontSize="15" fill={INK}>
                  {DOT[s].label} {tally[s] ?? 0}
                </text>
              </g>
            ))}
          </svg>

          <div aria-live="polite" className="rounded-[10px] border border-line bg-card px-4 py-2.5 text-[12.5px]">
            <p className="m-0 font-bold">
              {count}번 시도 중 비밀번호를 실제로 확인받은 횟수: {checked}번
            </p>
            <p className="m-0 mt-0.5 text-[12px] text-ink-2">
              이 설정에서 0000~9999를 전부 시도하려면: <b>{fmtSeconds(exhaustSeconds(policy))}</b>
            </p>
          </div>
        </div>
      </StageFrame>

      <div className="flex w-full max-w-[300px] flex-[1_1_240px] flex-col gap-4 rounded-xl border border-line bg-card p-4">
        <div className="flex flex-col gap-2">
          <label htmlFor={sliderId} className="text-[13px] font-bold">
            시도 횟수: {count}회
          </label>
          <input id={sliderId} type="range" min={1} max={MAX} step={1} value={count} onChange={(e) => setCount(Number(e.target.value))} className="accent-[#24521c]" />
          <p className="m-0 text-[11.5px] text-muted">공격자가 {ATTACK_EVERY_S}초마다 틀린 비밀번호를 보낸다.</p>
        </div>

        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 p-0 text-[13px] font-bold">방어</legend>
          <button type="button" aria-pressed={rateLimit} onClick={() => setRateLimit((v) => !v)} className="tool">
            Rate Limit (분당 {LIMIT_PER_MIN}회)
          </button>
          <p className="m-0 mt-1 text-[11.5px] text-muted">잠금 정책</p>
          <div role="group" aria-label="잠금 정책" className="flex flex-wrap gap-1.5">
            {LOCKS.map((l) => (
              <button key={l.id} type="button" aria-pressed={lock === l.id} onClick={() => setLock(l.id)} className="tool min-h-7 grow px-2.5 py-0.5 text-[11px] whitespace-nowrap">
                {l.label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className={`rounded-[10px] border px-3 py-2 text-[12px] ${run.victimBlocked && lock === 'permanent' ? 'border-[#ebbcb3] bg-rose-tile' : 'border-line bg-surface'}`}>
          <p className="m-0 text-[11px] text-muted">마지막 응답</p>
          <pre className="m-0 font-mono text-[11px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] text-ink-2">{responseText(last, lock)}</pre>
          {run.victimBlocked && <p className="m-0 mt-1.5 font-bold">{lock === 'permanent' ? '진짜 사용자도 로그인 불가 (서비스 거부)' : `진짜 사용자는 ${LOCK_MIN}분 뒤 로그인 가능 · 알림 받음`}</p>}
        </div>

        <p className="m-0 text-[11px] text-faint">분당 {LIMIT_PER_MIN}회 · {LOCK_MIN}분 · 공격 속도는 예시 값입니다. 그림 위의 시뮬레이션이며 실제로 요청을 보내지 않습니다.</p>
      </div>
    </div>
  )
}
