import { describe, expect, it } from 'vitest'
import { FORBIDDEN_BODY, GRADE_DB, isStudentId, ME, MISSING, NEIGHBOR, NOT_FOUND_BODY, PORTAL, gradesPath, requestGrades, shortId, UUID_OF } from './idor'

describe('IDOR 가짜 성적 API (6-20, p.39)', () => {
  it('강의자료 예시: 주소와 응답이 p.39와 같다', () => {
    expect(PORTAL + gradesPath(ME)).toBe('https://portal.inu.ac.kr/api/students/2026001/grades')
    expect(requestGrades({ id: ME, ownershipCheck: false }).body).toBe('{"student": "김인천", "NET301": "A+", "AI201": "B0"}')
    expect(GRADE_DB[NEIGHBOR].body).toBe('{"student": "이송도", "NET301": "B+", …}')
  })

  it('소유권 검사가 없으면 숫자 하나만 바꿔도 남의 성적이 나온다', () => {
    const r = requestGrades({ id: NEIGHBOR, ownershipCheck: false })
    expect(r).toMatchObject({ status: 200, owner: NEIGHBOR, leaked: true })
    expect(r.body).toContain('이송도')
  })

  it('소유권 검사: 실패 시 403, 존재를 숨기려면 404', () => {
    expect(requestGrades({ id: NEIGHBOR, ownershipCheck: true })).toMatchObject({ status: 403, body: FORBIDDEN_BODY, leaked: false })
    expect(requestGrades({ id: NEIGHBOR, ownershipCheck: true, deny: 404 })).toMatchObject({ status: 404, body: NOT_FOUND_BODY })
    // 자기 성적은 검사를 켜도 그대로
    expect(requestGrades({ id: ME, ownershipCheck: true }).status).toBe(200)
  })

  it('403 모드에서는 남의 학번(403)과 없는 학번(404)이 달라 존재가 드러나고, 404 모드에서는 구별되지 않는다', () => {
    const at = (deny: 403 | 404) => [NEIGHBOR, MISSING].map((id) => requestGrades({ id, ownershipCheck: true, deny }).status)
    expect(at(403)).toEqual([403, 404])
    expect(at(404)).toEqual([404, 404])
  })

  it('UUID는 추측을 막을 뿐: 새어 나간 UUID는 검사가 없으면 그대로 통과한다', () => {
    expect(requestGrades({ id: NEIGHBOR, ownershipCheck: false, idKind: 'uuid' }).status).toBe(404)
    expect(requestGrades({ id: UUID_OF[NEIGHBOR], ownershipCheck: false, idKind: 'uuid' })).toMatchObject({ status: 200, leaked: true })
    expect(requestGrades({ id: UUID_OF[NEIGHBOR], ownershipCheck: true, idKind: 'uuid' }).status).toBe(403)
  })

  it('주소창 입력 검사와 표기', () => {
    expect([isStudentId('2026002'), isStudentId('20260'), isStudentId('2026a02')]).toEqual([true, false, false])
    expect(shortId(UUID_OF[ME])).toBe('a3f1c2d4…')
    expect(shortId(ME)).toBe(ME)
  })
})
