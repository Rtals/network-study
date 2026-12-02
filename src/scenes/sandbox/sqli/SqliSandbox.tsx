import { useEffect, useId, useMemo, useState } from 'react'
import { StageFrame } from '../../../components/stage/StageFrame'
import { SoftWrap } from '../../../components/ui/SoftWrap'
import { INJECTION, login, OR_TRUE, type LoginMode } from '../../../lib/sqli'
import { useStudyStore } from '../../../store/useStudyStore'
import { TopologyDiagram } from '../../topology/TopologyDiagram'
import { sqliBeats, sqliState } from './scenario'

const MAX = 60
const PRESETS = [
  { id: 'normal', label: '정상 로그인', uid: 'kim', pw: 'inu1234' },
  { id: 'comment', label: INJECTION, uid: INJECTION, pw: '아무거나' },
  { id: 'or', label: "' OR '1'='1'", uid: OR_TRUE, pw: '' },
]

/**
 * 6-23 직접 해보기: 공격/방어 토글.
 * 아이디 · 비밀번호를 넣고 '문자열 이어 붙이기'와 '파라미터 바인딩'을 바꿔 가며 만들어진 SQL과 결과를 본다.
 * 완전한 가짜 시뮬레이션이다. 가짜 users 표와 작은 해석기로 계산하며 실제 DB · eval을 쓰지 않는다 (src/lib/sqli.ts).
 */
export function SqliSandbox() {
  const setEvents = useStudyStore((s) => s.setEvents)
  const speed = useStudyStore((s) => s.speed)
  const [form, setForm] = useState({ uid: INJECTION, pw: '아무거나' })
  const [sent, setSent] = useState(form)
  const [mode, setMode] = useState<LoginMode>('concat')
  const [tries, setTries] = useState(0)
  const uidId = useId()
  const pwId = useId()

  const r = login(sent.uid, sent.pw, mode)
  const state = useMemo(() => sqliState(sqliBeats(sent.uid, sent.pw, mode)), [sent, mode])

  useEffect(() => {
    setEvents([
      `POST /login  uid=${sent.uid}`,
      mode === 'bound' ? `${r.sql}  ← ("${sent.uid}",)` : r.sql,
      ...(r.commentAt >= 0 ? [`주석 처리된 부분: ${r.sql.slice(r.commentAt)}`] : []),
      `응답: ${r.status} · ${r.reason}`,
    ])
  }, [sent, mode, r.sql, r.commentAt, r.status, r.reason, setEvents])

  const send = (next: { uid: string; pw: string }) => {
    setForm(next)
    setSent(next)
    setTries((n) => n + 1)
  }
  const bad = r.bypass
  const box = bad ? 'border-[#ebbcb3] bg-rose-tile' : r.status === 200 ? 'border-[#c9d6b3] bg-green-tile' : 'border-line bg-surface'

  return (
    <div className="flex w-full flex-wrap items-start justify-center gap-4">
      <StageFrame className="flex-[999_1_480px]">
        <TopologyDiagram state={state} speed={speed} playKey={`${sent.uid}-${sent.pw}-${mode}-${tries}`} />
      </StageFrame>

      <div className="flex w-full max-w-[300px] flex-[1_1_240px] flex-col gap-4 rounded-xl border border-line bg-card p-4">
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            send(form)
          }}
        >
          <p className="m-0 text-[13px] font-bold">가짜 로그인 폼</p>
          <label htmlFor={uidId} className="text-[11.5px] text-muted">
            아이디
          </label>
          <input
            id={uidId}
            value={form.uid}
            maxLength={MAX}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => setForm((f) => ({ ...f, uid: e.target.value }))}
            className="rounded-[8px] border border-line bg-surface px-2 py-1.5 font-mono text-[12px]"
          />
          <label htmlFor={pwId} className="text-[11.5px] text-muted">
            비밀번호
          </label>
          <input
            id={pwId}
            value={form.pw}
            maxLength={MAX}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => setForm((f) => ({ ...f, pw: e.target.value }))}
            className="rounded-[8px] border border-line bg-surface px-2 py-1.5 font-mono text-[12px]"
          />
          <p className="m-0 mt-1 text-[11.5px] text-muted">예시</p>
          <div role="group" aria-label="입력 예시" className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button key={p.id} type="button" aria-pressed={sent.uid === p.uid && sent.pw === p.pw} onClick={() => send({ uid: p.uid, pw: p.pw })} className="tool min-h-7 grow px-2.5 py-0.5 text-[11px] whitespace-nowrap font-mono">
                {p.label}
              </button>
            ))}
          </div>
          <button type="submit" className="tool">
            로그인
          </button>
        </form>

        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 p-0 text-[13px] font-bold">서버의 쿼리 만들기</legend>
          <div className="flex gap-1.5">
            <button type="button" aria-pressed={mode === 'concat'} onClick={() => setMode('concat')} className="tool flex-1 text-[11.5px]">
              이어 붙이기
            </button>
            <button type="button" aria-pressed={mode === 'bound'} onClick={() => setMode('bound')} className="tool flex-1 text-[11.5px]">
              파라미터 바인딩
            </button>
          </div>
        </fieldset>

        <div aria-live="polite" className={`rounded-[10px] border px-3 py-2 text-[12px] ${box}`}>
          <p className="m-0 font-bold">
            {r.status} · {r.reason}
          </p>
          <p className="m-0 mt-1.5 text-[11px] text-muted">DB로 가는 SQL</p>
          <p className="m-0 font-mono text-[11px] leading-relaxed [overflow-wrap:anywhere] text-ink-2">
            {r.commentAt >= 0 ? (
              <>
                <SoftWrap text={r.sql.slice(0, r.commentAt)} />
                <span className="text-faint line-through" title="주석 처리됨">
                  <SoftWrap text={r.sql.slice(r.commentAt)} />
                </span>
              </>
            ) : (
              <SoftWrap text={r.sql} />
            )}
          </p>
          {r.params && <p className="m-0 mt-0.5 font-mono text-[11px] [overflow-wrap:anywhere] text-ink-2">값: ("{r.params[0]}",)</p>}
        </div>

        <p className="m-0 text-[11px] text-faint">그림 위의 가짜 시뮬레이션입니다. 실제 DB에 쿼리를 보내지 않습니다.</p>
      </div>
    </div>
  )
}
