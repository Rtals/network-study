import { CSP_HEADER, PAYLOAD } from '../../lib/xss'
import { plantBeats, viewBeats, xssState } from '../../scenes/sandbox/xss/scenario'
import type { TopoBeat, TopoTag } from '../../scenes/topology/types'
import type { Step } from '../types'

// 출처: Week06 PDF p.40 (XSS — 남의 페이지에 내 스크립트 심기 · 마법 쪽지 · 공격 예시 · 방어 표)
// 완전한 가짜 시뮬레이션이다. 실행 여부는 src/lib/xss.ts의 renderComment가 문자열만 보고 판정한다 (xss.test.ts)
// 패널 글은 배경과 흐름이 보이게 풀어 쓴다. 강의자료에 없는 설명은 // 보충

const tags = (id: string, ...list: TopoTag[]): TopoBeat => ({ kind: 'tags', id, tags: list })
const SAVED: TopoTag = { node: 'board', text: '댓글 그대로 저장', tone: 'warn' }

export const xss: Step = {
  id: 'xss',
  no: '6-21',
  title: '공격 실습 ② XSS',
  slides: [40],
  scene: 'topology',
  sandbox: true,
  easy: {
    title: "게시판에 붙인 '마법 쪽지'",
    body: '게시판에 글 대신 **"이 쪽지를 읽는 사람은 지갑을 나에게 보내라"**라고 붙였다.\n\n게시판(브라우저)은 쪽지를 \'글\'이 아니라 **\'명령\'**으로 실행한다. → 그 글을 본 모든 사람의 브라우저에서 공격자 코드가 돈다.\n\n**방어도 쪽지로 생각하면**\n· 출력 이스케이프 = 쪽지를 유리 액자에 넣어 읽기만 가능\n· 위험 API 피하기 = 액자에서 쪽지를 꺼내지 않기\n· CSP 헤더 = 등록된 직원의 지시만 따르기\n· HttpOnly 쿠키 = 지갑을 금고에 보관',
  },
  phases: [
    {
      label: '마법 쪽지',
      title: '댓글로 스크립트를 심는다',
      body: '**XSS**(Cross-Site Scripting)는 사용자가 입력한 글이 **\'코드\'로 실행되는 순간**이다.\n\n공격자는 글 대신 코드를 댓글로 남긴다. 이미지를 불러오다 실패하면(onerror) 토큰을 evil.example로 보내라는 코드다.',
      signal: PAYLOAD,
      state: xssState(plantBeats(PAYLOAD), [{ text: '글처럼 보이지만 코드다', after: 'plant-saved' }]),
    },
    {
      label: '코드로 실행',
      title: '댓글을 연 모든 사람의 브라우저에서',
      body: '서버가 댓글을 **그대로 HTML에 넣으면**, 브라우저는 그것을 글이 아니라 HTML · 스크립트로 읽는다.\n\n그래서 댓글을 연 **모든 사용자**의 브라우저에서 공격자 코드가 돌고, 각자의 토큰이 evil.example로 전송된다.',
      state: xssState(viewBeats(PAYLOAD, { escape: false, csp: false }), [{ text: '댓글을 연 사람의 토큰이 공격자에게', after: 'view-stolen' }], [SAVED]),
    },
    {
      label: '이스케이프',
      title: '출력 이스케이프: 글자로만 표시한다',
      body: '· **출력 이스케이프**: < > " \' 를 &lt; 등으로 바꿔 **\'글자\'로만** 표시한다. React · Jinja2의 기본 동작이다\n· **위험 API 피하기**: innerHTML · dangerouslySetInnerHTML · v-html은 이스케이프를 건너뛴다. 사용을 최소화한다',
      state: xssState(viewBeats(PAYLOAD, { escape: true, csp: false }), [{ text: '같은 댓글이 글자로만 보인다', after: 'view-result' }], [SAVED]),
    },
    {
      label: 'CSP',
      title: 'CSP: 허용된 출처의 스크립트만 실행',
      // 보충: '이스케이프를 빠뜨린 경우'의 안전망이라는 설명
      body: `**CSP 헤더**(${CSP_HEADER})는 허용된 출처의 스크립트만 실행하게 한다. 댓글 속 onerror 같은 인라인 스크립트는 허용 목록에 없으니 실행되지 않는다.\n\n이스케이프를 한 곳 빠뜨려도 한 번 더 막아 주는 **안전망**이다.`,
      state: xssState(
        [tags('miss', { node: 'board', text: '이스케이프 빠짐 (dangerouslySetInnerHTML)', tone: 'warn' }), ...viewBeats(PAYLOAD, { escape: false, csp: true })],
        [{ text: '코드가 들어가도 CSP가 실행을 막는다', after: 'view-result' }],
        [SAVED],
      ),
    },
    {
      label: '근본 대책',
      title: 'HttpOnly는 피해 축소일 뿐, XSS 자체를 막아야 한다',
      body: '**HttpOnly 쿠키**는 스크립트가 세션 쿠키를 읽지 못하게 해 **피해를 줄인다.**\n\n하지만 XSS가 성공하면 스크립트는 그 페이지에서 **\'사용자인 척\'** 무엇이든 할 수 있다. 쿠키는 자동으로 붙으니 요청은 그대로 통과한다(6-17).',
      keyPoint: '토큰 저장 위치보다 XSS 자체를 막는 것(출력 이스케이프 · CSP)이 근본 대책이다.',
      state: xssState(
        [
          tags('run', { node: 'victim', text: '공격자 코드 실행 중', tone: 'threat' }),
          tags('httponly', { node: 'victim', text: 'HttpOnly 쿠키: 읽기 ✕', tone: 'defense' }),
          { kind: 'flow', id: 'act', path: ['victim', 'board'], label: 'POST /comments', detail: '쿠키 자동 첨부 · 사용자인 척', tone: 'danger' },
          { kind: 'flow', id: 'ok', path: ['board', 'victim'], label: '200 OK', detail: '피해자 이름으로 글이 올라감', tone: 'response' },
          tags('fix', { node: 'board', text: '근본 대책: 이스케이프 · CSP', tone: 'defense' }),
        ],
        [{ text: '쿠키를 못 훔쳐도 사용자인 척은 한다', after: 'ok' }],
      ),
    },
  ],
  quiz: [
    {
      q: 'XSS를 막는 방법들은 각각 무엇을 하는가? HttpOnly 쿠키만으로 충분하지 않은 이유는?',
      answer:
        '출력 이스케이프는 < > " \' 를 엔티티로 바꿔 입력을 글자로만 표시하고, innerHTML · dangerouslySetInnerHTML 같은 위험 API를 피하면 이스케이프를 건너뛰는 일을 줄인다. CSP(script-src \'self\')는 허용된 출처의 스크립트만 실행하게 해 한 번 더 막는다. HttpOnly 쿠키는 스크립트가 세션 쿠키를 읽지 못하게 할 뿐이라, XSS가 성공하면 그 페이지에서 사용자인 척 요청을 보낼 수 있다. 그래서 XSS 자체를 막는 것이 근본 대책이다.',
      why: 'p.40 방어 표와 "토큰 저장 위치보다 XSS 자체를 막는 것이 근본 대책이다". (Quick Check 문항이 아니라 이 Step의 확인 문제)',
    },
  ],
}
