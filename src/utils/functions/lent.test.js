import { describe, expect, it } from "vitest"
import { hiddenTypes, paymentFor } from "./debts"
import { lastMonthOwed } from "./lastMonthPaid"
import { collectionPreview, canShare, collectPerson, collectRecord, collectionPayload, equalShare, lentError, lentPayload, lentTotals, ownShare, pendingByPerson, sharesError, sharesPayload, sharesSummary, splitLent, withLent } from "./lent"
import { evolutionCharts, overviewBars, overviewSources } from "./overview"
import { expensePayload } from "./recurring"

const record = (patch = {}) => ({ id: 1, person_id: 7, person: "Ana", amount: 900, pending: 900, total_pending: 900, paid: 0, total_paid: 0, parts: null, next_part: null, ...patch })

describe("the data", () => {
  it("is nothing with an API that does not send it, and then the type is hidden", () => {
    expect(splitLent({})).toEqual({ lent: null, people: [] })
    expect(hiddenTypes([], null)).toEqual(["lent"])
    expect(hiddenTypes([], [])).toEqual([])
  })

  it("puts the loans and the collections of a source in one group, each saying which it is", () => {
    const [source] = withLent([{ id: 1, loans: [{ id: 3 }], collections: [{ id: 3 }] }])

    expect(source.lent.map(item => [item.kind, item.id])).toEqual([["loan", 3], ["collection", 3]])
  })

  it("adds up the column and says who still owes", () => {
    const records = [record({ total_pending: 100.1, pending: 100.1, paid: 799.9 }), record({ id: 2, total_pending: 0.2, pending: 0.2 }), record({ id: 3, person_id: 8, person: "beto", total_pending: 0 })]

    expect(lentTotals(records)).toEqual({ amount: 2700, paid: 799.9, pending: 1000.3 })
    expect(pendingByPerson(records)).toEqual([{ person_id: 7, person: "Ana", pending: 100.3 }])
  })
})

describe("the forms of a loan and of a collection", () => {
  const form = { person: " Ana ", amount: "500", date: "2026-11-10", description: "", source_id: null, category_id: 4, parts: "" }

  it("sends a loan with no account without a category", () => {
    expect(lentPayload(form)).toEqual({ person: "Ana", amount: 500, date: "2026-11-10", description: null, source_id: null, category_id: null, parts: null })
    expect(lentPayload({ ...form, source_id: 2, parts: "3" })).toMatchObject({ source_id: 2, category_id: 4, parts: 3 })
  })

  it("refuses less than what was collected, and parts out of range", () => {
    expect(lentError(form)).toBeNull()
    expect(lentError({ ...form, id: 1, total_paid: 600 })).toContain("$600.00")
    expect(lentError({ ...form, parts: "0" })).toContain("Parts")
    expect(lentError({ ...form, person: " " })).not.toBeNull()
  })

  it("collects a record by its next part, and a person by all they owe", () => {
    expect(collectRecord(record({ parts: 3, next_part: { number: 2, amount: 300 } }))).toMatchObject({ debt_id: 1, amount: 300, owed: 900, description: "PAGO Ana 2/3" })
    expect(collectRecord(record())).toMatchObject({ amount: 900, description: "PAGO Ana" })
    expect(collectPerson({ person_id: 7, person: "Ana", pending: 100 })).toMatchObject({ person_id: 7, amount: 100, owed: 100 })
  })

  it("says who pays only when it is new", () => {
    const base = { source_id: 2, amount: "100", date: "2026-11-10", description: "" }

    expect(collectionPayload({ ...base, debt_id: 1, person_id: 7 })).toMatchObject({ debt_id: 1 })
    expect(collectionPayload({ ...base, person_id: 7 })).toMatchObject({ person_id: 7 })
    expect(Object.keys(collectionPayload({ ...base, id: 5, person_id: 7 }))).toEqual(["source_id", "amount", "date", "description", "skip_budget"])
  })

  it("suggests the next part of a debt", () => {
    expect(paymentFor({ id: 2, person: "Larry", parts: 6, next_part: { number: 3, amount: 500 } })).toEqual({ debt_id: 2, description: "PAGO Larry 3/6", amount: 500 })
  })
})

describe("the parts of others", () => {
  const expense = (patch = {}) => ({ amount: "100", shares: [{ person: "Ana", amount: "30" }, { person: "Beto", amount: "20" }], ...patch })

  it("splits equally among them and the user, who takes the cents", () => {
    expect(equalShare("100", 2)).toBe(33.33)
    expect(ownShare(expense({ split: true }))).toBe(33.34)
    expect(sharesPayload(expense({ split: true }))).toEqual([{ person: "Ana", amount: 33.33 }, { person: "Beto", amount: 33.33 }])
    expect(ownShare(expense())).toBe(50)
  })

  it("follows the rules of the API", () => {
    expect(sharesError(expense())).toBeNull()
    expect(sharesError(expense({ amount: "40" }))).toContain("more than")
    expect(sharesError(expense({ shares: [{ person: "Ana", amount: 1 }, { person: "ana ", amount: 1 }] }))).toContain("one part")
    expect(sharesError(expense({ shares: [{ person: "", amount: 1 }] }))).not.toBeNull()
    expect(sharesError(expense(), [{ person: "Ana", total_paid: 40 }])).toContain("Ana")
    expect(sharesError(expense({ shares: [] }), [{ person: "Ana", total_paid: 40 }])).toContain("Ana")
  })

  it("is only for a purchase in pesos", () => {
    expect(canShare({ amount: 100 }, "one", { currency: "MXN" })).toBe(true)
    expect(canShare({ amount: 100 }, "instalments")).toBe(true)
    expect(canShare({ amount: 100 }, "repeats")).toBe(false)
    expect(canShare({ amount: -100 }, "one")).toBe(false)
    expect(canShare({ amount: 100, debt_id: 1 }, "one")).toBe(false)
    expect(canShare({ amount: 100 }, "one", { currency: "USD" })).toBe(false)
  })

  it("says who owes what on the mark of the expense", () => {
    const summary = sharesSummary({ amount: 900, shares: [{ person: "Ana", amount: 300, paid: 300, pending: 0 }, { person: "Beto", amount: 300, paid: 100, pending: 200 }] })

    expect(summary).toEqual({ settled: false, lines: ["Ana $300.00 · settled", "Beto $300.00 · $200.00 left", "Your part $300.00"] })
    expect(sharesSummary({ amount: 1, shares: [] })).toBeNull()
  })

  it("is not sent by the expense payload on its own", () => {
    expect(expensePayload({ amount: "1", shares: [{}], split: true })).not.toHaveProperty("shares")
  })
})

describe("what else the money of the loans reaches", () => {
  it("counts a collection into a card as a payment of it", () => {
    expect(lastMonthOwed({ kind: "card", balance: 0, previous_balance: -500, transfers: [{ signed_amount: 200 }], collections: [{ amount: 100 }] })).toBe(200)
  })

  it("adds the loans of a source to its spending, as a type of its own", () => {
    const out = overviewSources([{ id: 1, name: "bank", kind: "account", currency: "MXN", expenses: [], instalments: [], loans: [{ amount: 500 }] }], {})

    expect(out.items[0]).toMatchObject({ expenses_count: 1, expenses_sum_amount: 500 })
    expect(out.types.find(type => type.name === "Lent")).toMatchObject({ expenses_count: 1, expenses_sum_amount: 500 })
  })

  it("keeps a category that only has collections, which is negative", () => {
    expect(overviewBars([{ id: 1, expenses_count: 0, expenses_sum_amount: -50 }], true)).toHaveLength(1)
  })

  it("charts what is owed both ways only when there is something", () => {
    const month = (date, pending_debts, pending_lent) => ({ month: date, spent: 1, pending_debts, pending_lent })

    expect(evolutionCharts([month("2026-09-01", null, 0)]).map(chart => chart.key)).toEqual(["spent"])

    const owed = evolutionCharts([month("2026-09-01", 0, 0), month("2026-10-01", 100, 0)]).find(chart => chart.key === "owed")

    expect(owed.series.map(serie => serie.label)).toEqual(["Debt"])
    expect(owed.data.map(row => row.at)).toEqual(["2026-10"])
  })
})

describe("collectionPreview", () => {
  const records = [
    { id: 1, person_id: 7, total_pending: 300, payments: [{ collection_id: 9, amount: 100 }] },
    { id: 2, person_id: 7, total_pending: 850, payments: [] },
    { id: 3, person_id: 8, total_pending: 50, payments: [] },
  ]

  it("says what a person owes before and after", () => {
    expect(collectionPreview(records, { person_id: 7, person: "Ana", amount: "150" })).toEqual({ person: "Ana", before: 1150, after: 1000, over: 0 })
    expect(collectionPreview(records, { debt_id: 1, person_id: 7, person: "Ana", amount: 500 })).toMatchObject({ before: 300, after: 0, over: 200 })
    expect(collectionPreview(records, { person_id: 7, person: "Ana", amount: "" })).toMatchObject({ before: 1150, after: 1150 })
  })

  it("takes back what an edited collection had paid", () => {
    expect(collectionPreview(records, { id: 9, debt_id: 1, person_id: 7, person: "Ana", amount: 60 })).toMatchObject({ before: 400, after: 340 })
  })

  it("is nothing without records of whom it is from", () => {
    expect(collectionPreview(null, { person_id: 7, amount: 1 })).toBeNull()
    expect(collectionPreview(records, { person_id: 99, amount: 1 })).toBeNull()
  })
})
