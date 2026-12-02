import { useEffect, useMemo, useState } from 'react'
import { StageFrame } from '../../../components/stage/StageFrame'
import { forgedTransfer, SID, type CsrfConfig, type SameSite } from '../../../lib/csrf'
import { useStudyStore } from '../../../store/useStudyStore'
import { TopologyDiagram } from '../../topology/TopologyDiagram'
import { csrfState, forgedBeats, heldTag } from './scenario'

const SAMESITES: SameSite[] = ['None', 'Lax', 'Strict']

/**
 * 6-22 직접 해보기: 공격/방어 토글.
 * 인증 방식 · SameSite · CSRF 토큰을 바꾸고 '이벤트 페이지 방문'을 눌러 위조 송금이 처리되는지 본다.
 * 완전한 가짜 시뮬레이션이다. 실제 요청을 보내지 않는다 (src/lib/csrf.ts).
 */
export function CsrfSandbox() {
  const setEvents = useStudyStore((s) => s.setEvents)
  const speed = useStudyStore((s) => s.speed)
  const [c, setC] = useState<CsrfConfig>({ auth: 'cookie', sameSite: 'None', csrfToken: false })
  const [tries, setTries] = useState(0)

  const r = forgedTransfer(c)
  const state = useMemo(() => csrfState(forgedBeats(c), [], [heldTag(c)]), [c])

  useEffect(() => {
    setEvents([
      c.auth === 'cookie' ? `bank.example 로그인 → ${SID} (SameSite=${c.sameSite})` : 'bank.example 로그인 → Access Token (메모리)',
      'evil.example 이벤트 페이지 방문 → 숨은 form 자동 제출',
      `POST bank.example/transfer  ${c.auth === 'bearer' ? 'Authorization 헤더 없음' : r.cookieAttached ? `Cookie: ${SID} (자동 첨부)` : '쿠키 안 붙음'}`,
      `${r.status} · ${r.reason}`,
    ])
  }, [c, r.cookieAttached, r.status, r.reason, setEvents])

  const set = (patch: Partial<CsrfConfig>) => setC((x) => ({ ...x, ...patch }))
  const cookieOnly = c.auth === 'cookie'

  return (
    <div className="flex w-full flex-wrap items-start justify-center gap-4">
      <StageFrame className="flex-[999_1_480px]">
        <TopologyDiagram state={state} speed={speed} playKey={`${c.auth}-${c.sameSite}-${c.csrfToken}-${tries}`} />
      </StageFrame>

      <div className="flex w-full max-w-[300px] flex-[1_1_240px] flex-col gap-4 rounded-xl border border-line bg-card p-4">
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 p-0 text-[13px] font-bold">인증 방식</legend>
          <div className="flex gap-1.5">
            <button type="button" aria-pressed={c.auth === 'cookie'} onClick={() => set({ auth: 'cookie' })} className="tool flex-1 text-[11.5px]">
              세션 쿠키
            </button>
            <button type="button" aria-pressed={c.auth === 'bearer'} onClick={() => set({ auth: 'bearer' })} className="tool flex-1 text-[11.5px]">
              Bearer 헤더
            </button>
          </div>
        </fieldset>

        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0" disabled={!cookieOnly}>
          <legend className={`mb-2 p-0 text-[13px] font-bold ${cookieOnly ? '' : 'text-faint'}`}>쿠키 방어</legend>
          <div role="group" aria-label="SameSite" className="flex gap-1.5">
            {SAMESITES.map((s) => (
              <button key={s} type="button" aria-pressed={c.sameSite === s} onClick={() => set({ sameSite: s })} className="tool flex-1 px-1 text-[11.5px] whitespace-nowrap">
                {s}
              </button>
            ))}
          </div>
          <button type="button" aria-pressed={c.csrfToken} onClick={() => set({ csrfToken: !c.csrfToken })} className="tool">
            CSRF 토큰 요구
          </button>
          {!cookieOnly && <p className="m-0 text-[11px] text-faint">Bearer 헤더는 쿠키를 쓰지 않습니다.</p>}
        </fieldset>

        <button type="button" onClick={() => setTries((n) => n + 1)} className="tool">
          이벤트 페이지 방문 (다시 재생)
        </button>

        <div aria-live="polite" className={`rounded-[10px] border px-3 py-2 text-[12px] ${r.transferred ? 'border-[#ebbcb3] bg-rose-tile' : 'border-[#c9d6b3] bg-green-tile'}`}>
          <p className="m-0 font-bold">{r.transferred ? `${r.status} · 위조 송금 처리됨` : `${r.status} · 위조 송금 막힘`}</p>
          <p className="m-0 mt-0.5 text-[11.5px] text-ink-2">{r.reason}</p>
        </div>

        <p className="m-0 text-[11px] text-faint">그림 위의 가짜 시뮬레이션입니다. 실제로 요청을 보내지 않습니다.</p>
      </div>
    </div>
  )
}
