import { describe, expect, it } from 'vitest'
import { BOUND_SQL, concatQuery, INJECTION, lex, login, OR_TRUE, runSql } from './sqli'

describe('SQL Injection 가짜 로그인 (6-23, p.42)', () => {
  it("강의자료 예시: uid = admin' -- 이면 쿼리가 p.42와 같고, -- 뒤가 주석이 된다", () => {
    const sql = concatQuery(INJECTION, '…')
    expect(sql).toBe("SELECT * FROM users WHERE id='admin' --' AND pw='…'")
    expect(sql.slice(lex(sql).commentAt)).toBe("--' AND pw='…'")
  })

  it('이어 붙이기: 비밀번호 검사가 사라져 admin으로 로그인된다', () => {
    expect(login(INJECTION, 'whatever', 'concat')).toMatchObject({ status: 200, bypass: true, user: { id: 'admin' } })
  })

  it("' OR '1'='1' -- 은 모든 행이 참이 되어 첫 행(admin)으로 들어간다", () => {
    const r = login(OR_TRUE, '', 'concat')
    expect(r).toMatchObject({ status: 200, bypass: true, rowCount: 2, user: { id: 'admin' } })
  })

  it('정상 입력은 이어 붙여도 정상 동작하고, 틀린 비밀번호는 실패한다', () => {
    expect(login('kim', 'inu1234', 'concat')).toMatchObject({ status: 200, bypass: false, user: { id: 'kim' } })
    expect(login('kim', 'wrong', 'concat').status).toBe(401)
  })

  it('파라미터 바인딩: 입력은 값으로만 취급되어 같은 공격이 실패한다', () => {
    const r = login(INJECTION, 'whatever', 'bound')
    expect(r).toMatchObject({ sql: BOUND_SQL, params: [INJECTION], status: 401, bypass: false, rowCount: 0 })
    expect(login(OR_TRUE, '', 'bound').status).toBe(401)
    expect(login('kim', 'inu1234', 'bound').status).toBe(200)
  })

  it('따옴표 하나만 넣으면 문법 오류(500)가 난다', () => {
    expect(login("kim'", 'x', 'concat').status).toBe(500)
  })

  it('해석기: AND가 OR보다 먼저 묶이고, 괄호 · NOT · <> 를 처리한다', () => {
    expect(runSql("SELECT * FROM users WHERE id='kim' OR id='admin' AND pw='x'").rows.map((r) => r.id)).toEqual(['kim'])
    expect(runSql("SELECT * FROM users WHERE (id='kim' OR id='admin') AND NOT role='admin'").rows.map((r) => r.id)).toEqual(['kim'])
    expect(runSql("SELECT * FROM users WHERE role <> 'admin'").rows.map((r) => r.id)).toEqual(['kim'])
  })
})
