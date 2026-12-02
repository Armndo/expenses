import { describe, expect, it } from "vitest"
import { debtsAvailable, debtsOf } from "./debts"

const debt = { id: 1, person: "Larry", amount: 15571.35, date: "2026-11-10", paid: 2495.23, pending: 13076.12 }

describe("debtsOf", () => {
  it("is the list of debts of the answer", () => {
    expect(debtsOf({ debts: [debt] })).toEqual([debt])
    expect(debtsOf({ debts: [] }, null)).toEqual([])
  })

  it("is the fallback when the API does not send them (an older one) or sends something else", () => {
    expect(debtsOf({ expenses: [] })).toEqual([])
    expect(debtsOf({ expenses: [] }, null)).toBeNull()
    expect(debtsOf({ debts: "no" }, null)).toBeNull()
    expect(debtsOf(null, null)).toBeNull()
    expect(debtsOf(undefined)).toEqual([])
  })
})

describe("debtsAvailable", () => {
  it("is true once the API answered with a list, even an empty one", () => {
    expect(debtsAvailable([debt])).toBe(true)
    expect(debtsAvailable([])).toBe(true)
  })

  it("is false while they are not loaded or when the API has no debts", () => {
    expect(debtsAvailable(null)).toBe(false)
    expect(debtsAvailable(undefined)).toBe(false)
  })
})
