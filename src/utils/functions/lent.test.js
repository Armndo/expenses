import { describe, expect, it } from "vitest"
import { hiddenTypes, paymentFor } from "./debts"
import { lastMonthOwed } from "./lastMonthPaid"
import { collectionLines, collectedInFull, canLend, convertLoanPayload, collectionPreview, collectedBefore, suggestedAmount, whose, canShare, freeNames, collectPerson, collectRecord, collectionPayload, equalShare, lentError, lentPayload, lentTotals, ownShare, pendingByPerson, sharesError, sharesPayload, sharesSummary, splitLent, withLent } from "./lent"
import { evolutionCharts, overviewSources } from "./overview"
import { compareRows } from "./overviewMonth"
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
    expect(out.types.find(type => type.name === "Loans")).toMatchObject({ expenses_count: 1, expenses_sum_amount: 500 })
  })

  it("keeps a category that only has collections, which is negative", () => {
    expect(compareRows([{ key: 1, amount: -50, count: 0, loans: 0 }], null, true).rows).toHaveLength(1)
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
    { id: 1, person_id: 7, date: "2026-11-05", total_pending: 300, payments: [{ collection_id: 9, amount: 100 }] },
    { id: 2, person_id: 7, date: "2026-12-10", total_pending: 850, payments: [] },
    { id: 3, person_id: 8, date: "2026-11-01", total_pending: 50, payments: [] },
  ]

  it("says what a person owes before and after", () => {
    expect(collectionPreview(records, { person_id: 7, person: "Ana", date: "2026-12-28", amount: "150" })).toEqual({ person: "Ana", before: 1150, after: 1000, over: 0, mayBeOver: false, partial: false, nothing: false })
    expect(collectionPreview(records, { debt_id: 1, person_id: 7, person: "Ana", date: "2026-12-28", amount: 500 })).toMatchObject({ before: 300, after: 0, over: 200 })
    expect(collectionPreview(records, { person_id: 7, person: "Ana", date: "2026-12-28", amount: "" })).toMatchObject({ before: 1150, after: 1150 })
  })

  it("takes back what an edited collection had paid", () => {
    expect(collectionPreview(records, { id: 9, debt_id: 1, person_id: 7, person: "Ana", date: "2026-12-28", amount: 60 })).toMatchObject({ before: 400, after: 340 })
  })

  it("is nothing without records of whom it is from", () => {
    expect(collectionPreview(null, { person_id: 7, amount: 1 })).toBeNull()
    expect(collectionPreview(records, { person_id: 99, amount: 1 })).toBeNull()
  })
})

describe("a collection only pays what is dated up to it", () => {
  const records = [
    { id: 1, person_id: 7, date: "2026-11-05", total_pending: 100, payments: [] },
    { id: 2, person_id: 7, date: "2026-12-10", total_pending: 200, payments: [], next_part: { amount: 50 } },
  ]
  const collection = { person_id: 7, person: "Ana", date: "2026-11-30", amount: 300 }

  it("leaves out what is dated later", () => {
    expect(collectionPreview(records, collection, { shown: "2026-12" })).toMatchObject({ before: 100, after: 0, over: 200, partial: false })
    expect(suggestedAmount(records, collection)).toBe(100)
  })

  it("says when nothing was owed by then", () => {
    expect(collectionPreview(records, { ...collection, date: "2026-11-01" })).toMatchObject({ before: 0, nothing: true })
    expect(suggestedAmount(records, { ...collection, date: "2026-11-01" })).toBeNull()
  })

  it("tells no excess when the date is past the month on screen", () => {
    expect(collectionPreview(records.slice(0, 1), { ...collection, date: "2026-12-28" }, { shown: "2026-11" })).toMatchObject({ before: 100, over: 0, mayBeOver: true, partial: true, nothing: false })
  })

  it("keeps the excess of an edit that changes neither the amount nor the date", () => {
    const paid = [{ id: 1, person_id: 7, date: "2026-11-05", total_pending: 0, payments: [{ collection_id: 9, amount: 100 }] }, { id: 4, person_id: 7, date: "2026-11-06", total_pending: 80, payments: [] }]
    const original = { id: 9, date: "2026-11-30", amount: 130, excess: 30 }

    expect(collectionPreview(paid, { ...collection, ...original }, { original })).toMatchObject({ before: 180, after: 80, over: 30 })
  })

  it("suggests the next part of one record", () => {
    expect(suggestedAmount(records, { debt_id: 2, date: "2026-12-28" })).toBe(50)
  })

  it("finds the collection a date cannot be moved past", () => {
    const paid = [{ payments: [{ date: "2026-12-01" }, { date: "2026-11-20" }] }]

    expect(collectedBefore(paid, "2026-12-15")).toBe("2026-11-20")
    expect(collectedBefore(paid, "2026-11-20")).toBeNull()
  })

  it("keeps the person and the date of a loan with collections", () => {
    const original = { id: 1, person: "Ana", date: "2026-11-05" }
    const loan = { ...original, amount: 100, total_paid: 40 }

    expect(lentError({ ...loan, person: "Beto" }, original)).toContain("stays with Ana")
    expect(lentError({ ...loan, date: "2026-12-05" }, original, [{ id: 1, payments: [{ date: "2026-11-20" }] }])).toContain("cannot be after")
    expect(lentError(loan, original)).toBeNull()
  })

  it("names the person unless the description already does, as a word", () => {
    expect(whose({ person: "Al", description: "Alcohol" })).toBe("Al · Alcohol")
    expect(whose({ person: "Larry", description: "PAGO Larry 1/3" })).toBe("PAGO Larry 1/3")
    expect(whose({ person: "Ana", description: null })).toBe("Ana")
  })
})

describe("converting an expense into a loan", () => {
  const original = { id: 4, amount: 900, instalments: null, recurs_every: null, next: false }

  it("is only for a plain one that bills in its own period", () => {
    expect([{}, { next: true }, { instalments: 3 }, { debt_id: 1 }, { shares: [{}] }].map(patch => canLend({ ...original, ...patch }))).toEqual([true, false, false, false, false])
  })

  it("sends what the form says and who owes it", () => {
    expect(convertLoanPayload({ ...original, person: " Ana ", date: "2026-10-10", source_id: 2, category_id: 0, description: "" }))
      .toEqual({ from_expense_id: 4, person: "Ana", amount: 900, date: "2026-10-10", description: null, source_id: 2, category_id: null, parts: null })
  })
})

describe("collectedInFull", () => {
  it("counts what was collected, not what was forgiven", () => {
    expect(collectedInFull({ amount: 100, paid: 100 })).toBe(true)
    expect(collectedInFull({ amount: 100, paid: 40, pending: 60 })).toBe(false)
    expect(collectedInFull({ amount: 100, paid: 40, pending: 0, forgiven: 60 })).toBe(false)
    expect(collectedInFull({ amount: 100 })).toBe(false)
  })
})

describe("freeNames", () => {
  const names = ["Ana", "Beto", "Caro"]
  const rows = [{ person: "ana " }, { person: "Beto" }, { person: "" }]

  it("leaves out who another row has, not who this one has", () => {
    expect(freeNames(names, rows, 0)).toEqual(["Ana", "Caro"])
    expect(freeNames(names, rows, 2)).toEqual(["Caro"])
  })
})

describe("collectionLines", () => {
  const records = [
    { id: 1, person_id: 7, person: "Ana", date: "2026-11-05", total_pending: 300, payments: [{ collection_id: 9, amount: 100 }] },
    { id: 2, person_id: 7, person: "Ana", date: "2027-01-10", total_pending: 850, payments: [] },
  ]
  const lines = (collection, debts = []) => collectionLines(records, debts, collection, collectionPreview(records, collection))

  it("says the record apart from all the person owes, and what is owed to them", () => {
    expect(lines({ debt_id: 1, person_id: 7, person: "Ana", date: "2026-12-28", amount: 100 }, [{ person: "ana", total_pending: 40 }])).toEqual([
      { key: "loan", before: 300, after: 200 },
      { key: "owed", before: 1150, after: 1050 },
      { key: "owe", before: 40, after: 40 },
    ])
    expect(lines({ person_id: 7, person: "Ana", date: "2026-12-28", amount: 100 }).map(line => line.key)).toEqual(["by", "owed"])
    expect(lines({ person_id: 7, person: "Ana", date: "2027-01-31", amount: 100 })).toEqual([{ key: "owed", before: 1150, after: 1050 }])
  })

  it("counts back what an edited collection had paid", () => {
    expect(lines({ id: 9, debt_id: 1, person_id: 7, person: "Ana", date: "2026-12-28", amount: 60 })[1]).toEqual({ key: "owed", before: 1250, after: 1190 })
  })
})
