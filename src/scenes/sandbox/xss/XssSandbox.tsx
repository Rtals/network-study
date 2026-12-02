import { useEffect, useId, useMemo, useState } from 'react'
import { StageFrame } from '../../../components/stage/StageFrame'
import { SoftWrap } from '../../../components/ui/SoftWrap'
import { CSP_HEADER, PAYLOAD, renderComment, SAMPLES } from '../../../lib/xss'
import { useStudyStore } from '../../../store/useStudyStore'
import { TopologyDiagram } from '../../topology/TopologyDiagram'
import { plantBeats, viewBeats, xssState } from './scenario'

const MAX = 300
const VERDICT = {
  executed: { head: '실행됨 → 공격자 코드가 돈다', box: 'border-[#ebbcb3] bg-rose-tile' },
  blocked: { head: 'CSP가 차단 → 실행 ✕', box: 'border-[#c9d6b3] bg-green-tile' },
  text: { head: '글자로만 표시', box: 'border-[#c9d6b3] bg-green-tile' },
} as const

/**
 * 6-21 직접 해보기: 공격/방어 토글.
 * 댓글을 쓰고 출력 이스케이프 · CSP를 켜고 끄며, 그 댓글이 '글자'인지 '코드'인지 본다.
 * 완전한 가짜 시뮬레이션이다. 입력은 어디에도 HTML로 넣지 않고 글자로만 보여 준다 (src/lib/xss.ts).
 */
export function XssSandbox() {
  const setEvents = useStudyStore((s) => s.setEvents)
  const speed = useStudyStore((s) => s.speed)
  const [draft, setDraft] = useState<string>(PAYLOAD)
  const [text, setText] = useState<string>(PAYLOAD)
  const [escape, setEscape] = useState(false)
  const [csp, setCsp] = useState(false)
  const [tries, setTries] = useState(0)
  const boxId = useId()

  const result = renderComment(text, { escape, csp })
  const state = useMemo(() => xssState([...plantBeats(text), ...viewBeats(text, { escape, csp })]), [text, escape, csp])

  useEffect(() => {
    setEvents([
      `POST /comments  ${text}`,
      'GET /posts/1',
      `서버가 넣은 HTML: ${result.html}`,
      ...(csp ? [CSP_HEADER] : []),
      `브라우저: ${result.reason}`,
      ...(result.exfil ? ['→ 피해자의 토큰이 evil.example로 전송됨'] : []),
    ])
  }, [text, csp, result.html, result.reason, result.exfil, setEvents])

  const post = (next: string) => {
    setDraft(next)
    setText(next)
    setTries((n) => n + 1)
  }
  const v = VERDICT[result.verdict]

  return (
    <div className="flex w-full flex-wrap items-start justify-center gap-4">
      <StageFrame className="flex-[999_1_480px]">
        <TopologyDiagram state={state} speed={speed} playKey={`${text}-${escape}-${csp}-${tries}`} />
      </StageFrame>

      <div className="flex w-full max-w-[300px] flex-[1_1_240px] flex-col gap-4 rounded-xl border border-line bg-card p-4">
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            post(draft)
          }}
        >
          <label htmlFor={boxId} className="text-[13px] font-bold">
            댓글 (공격자가 입력)
          </label>
          <textarea
            id={boxId}
            value={draft}
            maxLength={MAX}
            rows={4}
            spellCheck={false}
            onChange={(e) => setDraft(e.target.value)}
            className="resize-none rounded-[10px] border border-line bg-surface px-2.5 py-2 font-mono text-[11px] leading-relaxed text-ink"
          />
          <p className="m-0 mt-1 text-[11.5px] text-muted">예시</p>
          <div role="group" aria-label="댓글 예시" className="flex flex-wrap gap-1.5">
            {SAMPLES.map((s) => (
              <button key={s.id} type="button" aria-pressed={text === s.text} onClick={() => post(s.text)} className="tool min-h-7 grow px-2.5 py-0.5 text-[11px] whitespace-nowrap">
                {s.label}
              </button>
            ))}
          </div>
          <button type="submit" className="tool">
            댓글 등록
          </button>
        </form>

        <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
          <legend className="mb-2 p-0 text-[13px] font-bold">방어</legend>
          <button type="button" aria-pressed={escape} onClick={() => setEscape((x) => !x)} className="tool">
            출력 이스케이프
          </button>
          <button type="button" aria-pressed={csp} onClick={() => setCsp((x) => !x)} className="tool">
            CSP: script-src &apos;self&apos;
          </button>
        </fieldset>

        <div aria-live="polite" className={`rounded-[10px] border px-3 py-2 text-[12px] ${v.box}`}>
          <p className="m-0 font-bold">{v.head}</p>
          {result.exfil && <p className="m-0 mt-0.5 text-[11.5px]">피해자의 토큰이 evil.example로 전송된다.</p>}
          <p className="m-0 mt-1.5 text-[11px] text-muted">서버가 페이지에 넣은 HTML</p>
          <pre className="m-0 font-mono text-[11px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] text-ink-2">{result.html ? <SoftWrap text={result.html} /> : '(빈 댓글)'}</pre>
        </div>

        <p className="m-0 text-[11px] text-faint">그림 위의 가짜 시뮬레이션입니다. 입력한 글은 실행되지 않고 글자로만 보입니다.</p>
      </div>
    </div>
  )
}
