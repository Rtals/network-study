import { useEffect, useId, useMemo, useState } from "react";
import { StageFrame } from "../../../components/stage/StageFrame";
import { SoftWrap } from "../../../components/ui/SoftWrap";
import {
  gradesPath,
  isStudentId,
  ME,
  MISSING,
  NEIGHBOR,
  PORTAL,
  requestGrades,
} from "../../../lib/idor";
import { useStudyStore } from "../../../store/useStudyStore";
import { TopologyDiagram } from "../../topology/TopologyDiagram";
import { idorBeats, idorState } from "./scenario";

const PRESETS = [
  { id: ME, label: "내 학번" },
  { id: NEIGHBOR, label: "옆 학번" },
  { id: MISSING, label: "없는 학번" },
];

/**
 * 6-20 직접 해보기: 공격/방어 토글.
 * 가짜 주소창의 학번을 바꾸고, 소유권 검사와 실패 응답(403/404)을 골라 결과를 본다.
 * 완전한 가짜 시뮬레이션이다. 주소창은 글자 입력칸일 뿐이며 실제 요청을 보내지 않는다 (src/lib/idor.ts).
 */
export function IdorSandbox() {
  const setEvents = useStudyStore((s) => s.setEvents);
  const speed = useStudyStore((s) => s.speed);
  const [draft, setDraft] = useState(NEIGHBOR);
  const [id, setId] = useState(NEIGHBOR);
  const [check, setCheck] = useState(false);
  const [deny, setDeny] = useState<403 | 404>(403);
  const [tries, setTries] = useState(0);
  const inputId = useId();

  const result = requestGrades({ id, ownershipCheck: check, deny });
  const state = useMemo(
    () =>
      idorState(
        idorBeats({ id, ownershipCheck: check, deny }, "run", {
          token: true,
          noCheck: true,
        }),
      ),
    [id, check, deny],
  );
  const valid = isStudentId(draft);

  useEffect(() => {
    setEvents([
      `GET ${PORTAL}${gradesPath(id)}  (Bearer · sub=${ME})`,
      "토큰 검증 ✓ (인증 통과)",
      check ? `소유권 검사: ${result.reason}` : "소유권 검사 없음",
      `${result.status} ${result.body}`,
      ...(result.leaked ? ["→ 남의 성적이 응답에 실렸다 (IDOR)"] : []),
    ]);
  }, [
    id,
    check,
    result.reason,
    result.status,
    result.body,
    result.leaked,
    setEvents,
  ]);

  const send = (next: string) => {
    setDraft(next);
    setId(next);
    setTries((n) => n + 1);
  };

  return (
    <div className="flex w-full flex-wrap items-start justify-center gap-4">
      <StageFrame className="flex-[999_1_480px]">
        <TopologyDiagram
          state={state}
          speed={speed}
          playKey={`${id}-${check}-${deny}-${tries}`}
        />
      </StageFrame>

      <div className="flex w-full max-w-[300px] flex-[1_1_240px] flex-col gap-4 rounded-xl border border-line bg-card p-4">
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) send(draft);
          }}
        >
          <label htmlFor={inputId} className="text-[13px] font-bold">
            가짜 주소창
          </label>
          <div className="rounded-[10px] border border-line bg-surface px-2.5 py-2 font-mono text-[11px] leading-relaxed text-muted">
            <span className="block">{PORTAL}</span>
            <span className="inline-flex items-center whitespace-nowrap">
              /api/students/
              <input
                id={inputId}
                value={draft}
                onChange={(e) =>
                  setDraft(e.target.value.replace(/\D/g, "").slice(0, 7))
                }
                inputMode="numeric"
                aria-invalid={!valid}
                aria-describedby={`${inputId}-hint`}
                className="mx-0.5 w-[9.5ch] rounded border border-ink-2 bg-card px-1 text-center font-mono text-[12px] font-bold text-ink"
              />
              /grades
            </span>
          </div>
          <p
            id={`${inputId}-hint`}
            className={`m-0 text-[11px] ${valid ? "text-faint" : "text-[#8f2a22]"}`}
          >
            {valid
              ? `토큰의 sub는 ${ME}(김인천)입니다.`
              : "학번은 숫자 7자리입니다."}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={id === p.id}
                onClick={() => send(p.id)}
                className="tool flex-1 px-2 text-[11.5px] whitespace-nowrap"
              >
                {p.label}
              </button>
            ))}
          </div>
          <button type="submit" disabled={!valid} className="tool">
            이 주소로 요청
          </button>
        </form>

        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 p-0 text-[13px] font-bold">서버 방어</legend>
          <button
            type="button"
            aria-pressed={check}
            onClick={() => setCheck((v) => !v)}
            className="tool"
          >
            소유권 검사 {check ? "켬" : "끔"}
          </button>
          <div
            role="group"
            aria-label="소유권 검사 실패 시 응답"
            className="flex gap-1.5"
          >
            {([403, 404] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={deny === d}
                disabled={!check}
                onClick={() => setDeny(d)}
                className="tool flex-1 text-[11.5px]"
              >
                실패 시 {d}
              </button>
            ))}
          </div>
        </fieldset>

        <div
          aria-live="polite"
          className={`rounded-[10px] border px-3 py-2 text-[12px] ${result.leaked ? "border-[#ebbcb3] bg-rose-tile" : result.status === 200 ? "border-[#c9d6b3] bg-green-tile" : "border-line bg-surface"}`}
        >
          <p className="m-0 font-bold">
            {result.status} ·{" "}
            {result.leaked
              ? "남의 성적이 보인다 (IDOR)"
              : result.status === 200
                ? "자기 성적"
                : check && result.owner
                  ? "소유권 검사로 막힘"
                  : "그런 성적이 없음"}
          </p>
          <p className="m-0 mt-1 font-mono text-[11px] leading-relaxed [overflow-wrap:anywhere] text-ink-2">
            <SoftWrap text={result.body} />
          </p>
        </div>

        <p className="m-0 text-[11px] text-faint">
          그림 위의 가짜 시뮬레이션입니다. 실제로 요청을 보내지 않습니다.
        </p>
      </div>
    </div>
  );
}
