/**
 * 6-20 공격 실습 ① IDOR (Week06 p.39).
 * 가짜 성적 API: 주소의 id로 가짜 DB에서 성적을 꺼내고, 소유권 검사를 켜고 끄며 결과를 계산한다.
 * 완전한 가짜 시뮬레이션이다. 실제 요청을 보내지 않는다.
 */

export const PORTAL = 'https://portal.inu.ac.kr'
/** 로그인한 사용자 (토큰의 sub) */
export const ME = '2026001'
/** p.39 예시의 '옆 학번' */
export const NEIGHBOR = '2026002'
// 보충: 없는 학번 예시
export const MISSING = '2026099'

export const gradesPath = (id: string) => `/api/students/${id}/grades`

/** p.39 예시 응답 (강의자료 표기 그대로) */
export const GRADE_DB: Record<string, { name: string; body: string }> = {
  '2026001': { name: '김인천', body: '{"student": "김인천", "NET301": "A+", "AI201": "B0"}' },
  '2026002': { name: '이송도', body: '{"student": "이송도", "NET301": "B+", …}' },
}

// 보충: 학번 대신 쓰는 UUID 예시 (추측하기 어려운 id)
export const UUID_OF: Record<string, string> = {
  '2026001': 'a3f1c2d4-7b8e-4f90-9c1a-2b3d4e5f6a7b',
  '2026002': 'e7b2a9c1-4d3f-4a6b-8e2c-9f1d0b3a5c7e',
}

export const FORBIDDEN_BODY = '{"detail": "forbidden"}'
export const NOT_FOUND_BODY = '{"detail": "not found"}'

export type IdorOptions = {
  /** 토큰의 sub */
  sub?: string
  /** 주소에 넣은 id (학번 또는 UUID) */
  id: string
  /** 소유권 검사 (grade.student_id == user.sub) */
  ownershipCheck: boolean
  /** 소유권 검사 실패 시 응답. 404면 존재 자체를 숨긴다 */
  deny?: 403 | 404
  /** 주소의 id 형식 */
  idKind?: 'sid' | 'uuid'
}

export type IdorResult = {
  status: 200 | 403 | 404
  body: string
  /** DB에서 찾은 성적의 주인 학번 (없으면 undefined) */
  owner?: string
  /** 남의 성적이 응답에 실렸는가 */
  leaked: boolean
  /** 서버가 판단한 이유 한 줄 */
  reason: string
}

/** 주소의 id → 성적 주인 학번 */
export function resolveOwner(id: string, idKind: 'sid' | 'uuid' = 'sid'): string | undefined {
  if (idKind === 'sid') return GRADE_DB[id] ? id : undefined
  return Object.keys(UUID_OF).find((sid) => UUID_OF[sid] === id)
}

/**
 * 토큰 검증은 통과한 요청이라고 가정한다 (IDOR는 인증 뒤의 문제).
 * DB에서 성적을 찾고 → 소유권 검사(켜져 있으면) → 응답.
 */
export function requestGrades(o: IdorOptions): IdorResult {
  const { sub = ME, id, ownershipCheck, deny = 403, idKind = 'sid' } = o
  const owner = resolveOwner(id, idKind)
  if (!owner) return { status: 404, body: NOT_FOUND_BODY, leaked: false, reason: '그런 성적이 없음' }
  if (owner === sub) return { status: 200, body: GRADE_DB[owner].body, owner, leaked: false, reason: '자기 성적 ✓' }
  if (!ownershipCheck) return { status: 200, body: GRADE_DB[owner].body, owner, leaked: true, reason: '소유권 검사 없음 → 그대로 응답' }
  return {
    status: deny,
    body: deny === 403 ? FORBIDDEN_BODY : NOT_FOUND_BODY,
    owner,
    leaked: false,
    reason: `주인 ${owner} ≠ sub ${sub} → 거부`,
  }
}

/** 가짜 주소창 입력 검사: 학번은 숫자 7자리 */
export const isStudentId = (s: string) => /^\d{7}$/.test(s)

/** 주소에 보일 id (UUID는 앞부분만) */
export const shortId = (id: string) => (id.length > 12 ? `${id.slice(0, 8)}…` : id)
