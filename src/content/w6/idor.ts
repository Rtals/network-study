import { ME, MISSING, NEIGHBOR, UUID_OF } from '../../lib/idor'
import { idorBeats, idorState, TOKEN_OK } from '../../scenes/sandbox/idor/scenario'
import type { TopoBeat, TopoTag } from '../../scenes/topology/types'
import type { Step } from '../types'

// 출처: Week06 PDF p.39 (IDOR — 주소창 숫자 하나만 바꿨을 뿐인데 · 사물함 비유 · 방어 · OWASP)
// 완전한 가짜 시뮬레이션이다. 응답은 src/lib/idor.ts의 requestGrades로 계산한다 (idor.test.ts에서 강의자료 값 확인)
// 패널 글은 배경과 흐름이 보이게 풀어 쓴다. 강의자료에 없는 설명은 // 보충

const tags = (id: string, ...list: TopoTag[]): TopoBeat => ({ kind: 'tags', id, tags: list })

export const idor: Step = {
  id: 'idor',
  no: '6-20',
  title: '공격 실습 ① IDOR',
  slides: [39],
  scene: 'topology',
  sandbox: true,
  easy: {
    title: '사물함 번호로 이해하기',
    body: '내 열쇠로 내 사물함 312번을 연다. → **인증 ✓**\n\n그런데 313번에도 내 열쇠가 맞는다?!\n\n→ 자물쇠가 \'열쇠 주인\'을 확인하지 않았다. → **인가 ✕**\n\nIDOR도 같다. 서버는 "로그인한 사람인가"(열쇠가 진짜인가)만 보고, "이 성적의 주인인가"(이 사물함의 주인인가)는 보지 않았다.',
  },
  phases: [
    {
      label: '정상 요청',
      title: '내 학번으로 내 성적을 본다',
      body: '로그인한 김인천이 자기 성적을 조회한다. 서버는 토큰을 검증하고, 주소에 든 학번으로 성적을 꺼내 돌려준다.\n\n주소에 **학번이 그대로** 들어 있다는 점을 기억해 두자.',
      state: idorState(idorBeats({ id: ME, ownershipCheck: false }, 'run', { token: true }), [{ text: '주소의 학번으로 성적을 꺼낸다', after: 'run-res' }]),
    },
    {
      label: '숫자 하나',
      title: '2026001을 2026002로 바꿨을 뿐인데',
      body: '같은 토큰으로 주소의 숫자만 바꿔 다시 요청했더니 **남의 성적**이 나왔다.\n\n**IDOR**(Insecure Direct Object Reference)는 인증은 했지만 **\'소유권\'을 검사하지 않은 API**다. 서버는 "누구인지"(인증)만 확인하고, "이 자원의 주인인지"(인가)는 확인하지 않았다.',
      pitfall: "OWASP Top 10에서 '접근 제어 실패(Broken Access Control)'는 가장 위험한 항목으로 꼽힌다. 토큰 검증만 하고 끝난 AI 코드에서 가장 많이 발견된다.",
      state: idorState(
        [tags('edit', { node: 'browser', text: `${ME} → ${NEIGHBOR}로 바꿈`, tone: 'threat' }), ...idorBeats({ id: NEIGHBOR, ownershipCheck: false }, 'run', { token: true, noCheck: true })],
        [{ text: '인증은 통과, 소유권은 아무도 안 봤다', after: 'run-leak' }],
      ),
    },
    {
      label: '소유권',
      title: '성적의 주인과 토큰의 sub를 비교한다',
      body: '**방어**: 서버에서 path의 id(꺼낸 성적의 주인)가 **토큰의 sub**와 같은지, 또는 교수 같은 권한이 있는지 검사한다. 다르면 **403**으로 거부한다.\n\n6-19의 소유권 검사(grade.student_id == user.sub)가 바로 이것이다.',
      state: idorState(idorBeats({ id: NEIGHBOR, ownershipCheck: true }, 'run'), [{ text: '주인이 아니면 403', after: 'run-res' }], [TOKEN_OK]),
    },
    {
      label: '403·404',
      title: '존재 자체를 숨기려면 404',
      // 보충: 없는 학번 2026099 예시
      body: '403은 "그 성적은 있지만 당신은 안 된다"는 뜻이다. 없는 학번에는 404가 오므로, 403과 404를 비교하면 **어떤 학번이 존재하는지** 알 수 있다.\n\n**존재 자체를 숨기려면** 남의 것에도 **404**로 답한다. 그러면 남의 학번과 없는 학번이 구별되지 않는다.',
      state: idorState(
        [
          ...idorBeats({ id: NEIGHBOR, ownershipCheck: true, deny: 404 }, 'other'),
          ...idorBeats({ id: MISSING, ownershipCheck: true, deny: 404 }, 'none'),
          tags('same', { node: 'browser', text: '둘 다 404 → 있는 학번인지 알 수 없음', tone: 'defense' }),
        ],
        [
          { text: '남의 학번: 404', after: 'other-res' },
          { text: '없는 학번도 404 → 구별되지 않는다', after: 'same' },
        ],
        [TOKEN_OK],
      ),
    },
    {
      label: 'UUID',
      title: 'UUID는 추측을 어렵게 할 뿐, 검사를 대신하지 못한다',
      // 보충: UUID 예시 값과 '공유된 링크로 새는' 장면
      body: 'id를 학번 대신 **UUID**처럼 추측하기 어렵게 만들면, 숫자를 1 올리는 공격은 통하지 않는다.\n\n하지만 UUID는 공유된 링크 · 로그 등으로 **새어 나갈 수 있다.** 새는 순간 검사가 없으면 다시 뚫린다. UUID는 **보조 수단일 뿐**이다.',
      keyPoint: 'IDOR의 방어는 id를 숨기는 것이 아니라, 서버에서 요청마다 소유권을 검사하는 것이다.',
      state: idorState(
        [
          ...idorBeats({ id: NEIGHBOR, ownershipCheck: false, idKind: 'uuid' }, 'guess'),
          tags('leaked', { node: 'browser', text: `공유된 링크에서 ${UUID_OF[NEIGHBOR].slice(0, 8)}… 입수`, tone: 'threat' }),
          ...idorBeats({ id: UUID_OF[NEIGHBOR], ownershipCheck: false, idKind: 'uuid' }, 'nocheck'),
          ...idorBeats({ id: UUID_OF[NEIGHBOR], ownershipCheck: true, idKind: 'uuid' }, 'check'),
        ],
        [
          { text: 'UUID: 숫자 추측은 404', after: 'guess-res' },
          { text: '새어 나간 UUID + 검사 없음 → 뚫림', after: 'nocheck-leak' },
          { text: '소유권 검사가 있으면 403', after: 'check-res' },
        ],
        [TOKEN_OK],
      ),
    },
  ],
  quiz: [
    {
      q: '토큰 검증을 통과한 요청인데도 남의 성적이 보였다. 무엇이 빠졌고, 어떻게 막는가?',
      answer:
        '인가 중 소유권 검사가 빠졌다(IDOR). 서버는 토큰으로 누구인지만 확인하고, 요청한 성적의 주인이 그 사용자인지는 확인하지 않았다. 서버에서 path의 id(성적의 주인)가 토큰의 sub와 같은지, 또는 교수 같은 권한이 있는지 요청마다 검사하고, 실패하면 403(존재를 숨기려면 404)으로 답한다. id를 UUID로 바꾸는 것은 보조 수단일 뿐 검사를 대신하지 못한다.',
      why: 'p.39 방어 3줄. (Quick Check 문항이 아니라 이 Step의 확인 문제)',
    },
  ],
}
