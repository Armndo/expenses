import { describe, expect, it } from "vitest"
import { canConvert, convertPayload, debtError, debtOptionLabel, debtPayload, debtPreview, debtTotals, debtsAvailable, expenseTitle, hiddenTypes, payableDebts, paymentFor, personBalances, splitDebts, visibleDebts, withDebtPayments } from "./debts"
import { emptyFilters } from "./filters"

const debt = { id: 1, person: "Larry", amount: 15571.35, date: "2026-11-10", paid: 2495.23, pending: 13076.12 }

describe("splitDebts", () => {
  const sent = { ...debt, total_paid: 5090.46, total_pending: 10480.89 }

  it("keeps what is left of the month for the column and what is left of everything for the forms", () => {
    const { debts, allDebts } = splitDebts({ debts: [sent] })

    expect(debts).toEqual([sent])
    expect(allDebts[0]).toMatchObject({ id: 1, paid: 5090.46, pending: 10480.89 })
  })

  it("is available with an empty list", () => {
    expect(splitDebts({ debts: [] })).toEqual({ debts: [], allDebts: [] })
  })

  it("has nothing for the forms with an API that does not send the debts or their totals", () => {
    expect(splitDebts({ expenses: [] })).toEqual({ debts: [], allDebts: null })
    expect(splitDebts({ debts: [debt] })).toEqual({ debts: [debt], allDebts: null })
    expect(splitDebts(undefined)).toEqual({ debts: [], allDebts: null })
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

describe("withDebtPayments", () => {
  const rows = { expenses: [{ id: 1, amount: 100, debt_id: null }, { id: 2, amount: 2495.23, debt_id: 7 }, { id: 3, amount: 5 }], instalments: [], incomes: [], transfers: [] }

  it("puts the expenses that pay a debt in a group of their own and leaves the rest in expenses", () => {
    const [source] = withDebtPayments([{ id: 9, ...rows }])

    expect(source.expenses.map(expense => expense.id)).toEqual([1, 3])
    expect(source.debts.map(expense => expense.id)).toEqual([2])
    expect([source.expenses_count, source.debts_count]).toEqual([2, 1])
    expect(source.instalments).toEqual([])
  })

  it("leaves everything in expenses when the API does not send debt_id (an older one)", () => {
    const [source] = withDebtPayments([{ id: 9, expenses: [{ id: 1, amount: 100 }], instalments: [] }])

    expect(source.debts).toEqual([])
    expect(source.expenses).toHaveLength(1)
  })

  it("works on a source with no expenses at all", () => {
    expect(withDebtPayments([{ id: 9 }])[0]).toMatchObject({ expenses: [], debts: [], debts_count: 0 })
  })
})

describe("hiddenTypes", () => {
  it("leaves the debts type out until the API has debts", () => {
    expect(hiddenTypes(null)).toEqual(["debts"])
    expect(hiddenTypes([])).toEqual([])
    expect(hiddenTypes([{ id: 1 }])).toEqual([])
  })
})

describe("the form of a debt", () => {
  const form = (patch = {}) => ({ person: "Larry", amount: "15571.35", date: "2026-11-10", description: "rx 9070 xt", ...patch })

  it("needs a person, an amount above zero and a date", () => {
    expect(debtError(form())).toBeNull()
    expect(debtError(form({ person: "   " }))).toBe("Write who it is owed to.")
    expect(debtError(form({ person: null }))).toBe("Write who it is owed to.")

    for (const amount of [null, "", "0", "-5", "much"]) {
      expect(debtError(form({ amount }))).toBe("Incorrect 'Amount' format.")
    }

    expect(debtError(form({ date: "" }))).toBe("Choose a date.")
  })

  it("sends the person without the spaces around it, the amount as a number and nothing for what is empty", () => {
    expect(debtPayload(form({ person: " Larry " }))).toEqual({ person: "Larry", amount: 15571.35, date: "2026-11-10", description: "rx 9070 xt", parts: null })
    expect(debtPayload(form({ description: "" }))).toMatchObject({ description: null })
    expect(debtPayload(form({ category_id: 4 }))).not.toHaveProperty("category_id")
  })
})

describe("converting an expense into a debt", () => {
  const expense = { id: 1406, amount: 15571.35, instalments: null, recurs_every: null, debt_id: null }

  it("can be done to a plain expense above zero, in pesos, that does not pay a debt", () => {
    expect(canConvert(expense, { currency: "MXN" })).toBe(true)
    expect(canConvert(expense, undefined)).toBe(true)
  })

  it("cannot be done to a refund, an instalment, a recurring one, one that pays a debt, one in dollars or one that is not saved", () => {
    expect(canConvert({ ...expense, amount: -5 }, { currency: "MXN" })).toBe(false)
    expect(canConvert({ ...expense, instalments: 6 }, { currency: "MXN" })).toBe(false)
    expect(canConvert({ ...expense, recurs_every: 1 }, { currency: "MXN" })).toBe(false)
    expect(canConvert({ ...expense, debt_id: 3 }, { currency: "MXN" })).toBe(false)
    expect(canConvert(expense, { currency: "USD" })).toBe(false)
    expect(canConvert({ ...expense, id: undefined }, { currency: "MXN" })).toBe(false)
    expect(canConvert(null, { currency: "MXN" })).toBe(false)
  })

  it("sends the expense it comes from with what the form says", () => {
    expect(convertPayload({ ...expense, person: "Larry", amount: "15571.35", date: "2026-11-10", description: "rx 9070 xt", parts: null, category_id: 4 }))
      .toEqual({ from_expense_id: 1406, person: "Larry", amount: 15571.35, date: "2026-11-10", description: "rx 9070 xt", parts: null })
  })
})

describe("paying a debt", () => {
  const debts = [
    { id: 1, person: "Ana", date: "2026-10-01", description: null, pending: 0, amount: 100, paid: 100 },
    { id: 2, person: "Larry", date: "2026-11-10", description: "rx 9070 xt", pending: 13076.12, amount: 15571.35, paid: 2495.23 },
    { id: 3, person: "Beto", date: "2026-11-20", description: "dinner", pending: 300, amount: 300, paid: 0 },
  ]

  it("offers the debts with something left, newest first, and the one it already pays even if it is settled", () => {
    expect(payableDebts(debts).map(debt => debt.id)).toEqual([3, 2])
    expect(payableDebts(debts, 1).map(debt => debt.id)).toEqual([3, 2, 1])
    expect(payableDebts(null)).toEqual([])
  })

  it("reads each debt as the person, what it was and what is left", () => {
    expect(debtOptionLabel(debts[1])).toBe("Larry · rx 9070 xt · $13,076.12 left")
    expect(debtOptionLabel(debts[0])).toBe("Ana · 01/10/2026 · $0.00 left")
  })

  it("opens a new expense for the payment, linked to the debt, with no category and no amount", () => {
    expect(paymentFor({ id: 2, person: "Larry" })).toEqual({ debt_id: 2, description: "PAGO Larry", amount: null })
  })

  it("adds up what was made, paid and left", () => {
    expect(debtTotals(debts)).toEqual({ amount: 15971.35, paid: 2595.23, pending: 13376.12 })
  })
})

describe("visibleDebts", () => {
  const categories = [{ id: 4, name: "Tech", alias: "💻" }]
  const debts = [
    { id: 1, person: "Ana", amount: 100, date: "2026-11-01", description: "dinner", pending: 100, paid: 0 },
    { id: 2, person: "Larry", amount: 15571.35, date: "2026-11-10", description: "rx 9070 xt", pending: 13076.12, paid: 2495.23 },
  ]
  const state = patch => ({ debts, filters: emptyFilters({ expenses: true, recurring: true, debts: true, instalments: true, incomes: true, transfers: true }), sort: "date-desc", categories, ...patch })

  it("sorts them like the rows of a group", () => {
    expect(visibleDebts(state()).map(debt => debt.id)).toEqual([2, 1])
    expect(visibleDebts(state({ sort: "amount-asc" })).map(debt => debt.id)).toEqual([1, 2])
  })

  it("leaves out the ones the filters leave out: the type, the text (the person too), a category (a debt has none) and the amount", () => {
    const types = { expenses: true, recurring: true, debts: false, instalments: true, incomes: true, transfers: true }

    expect(visibleDebts(state({ filters: { ...emptyFilters(types) } }))).toEqual([])
    expect(visibleDebts(state({ filters: { ...emptyFilters(), text: "larry" } })).map(debt => debt.id)).toEqual([2])
    expect(visibleDebts(state({ filters: { ...emptyFilters(), categories: [4] } }))).toEqual([])
    expect(visibleDebts(state({ filters: { ...emptyFilters(), min: 1000 } })).map(debt => debt.id)).toEqual([2])
  })

  it("is empty when the API sends no debts", () => {
    expect(visibleDebts(state({ debts: undefined }))).toEqual([])
  })
})

describe("debtPreview", () => {
  const debts = [{ id: 2, person: "Larry", amount: 15571.35, pending: 13076.12 }, { id: 3, person: "Beto", amount: 300, pending: 300 }]

  it("says how much is left of the debt before and after a new payment", () => {
    expect(debtPreview(debts, { debt_id: 2, amount: "2495.23" }, null)).toEqual({ person: "Larry", before: 13076.12, after: 10580.89 })
  })

  it("leaves 0 when the payment is as much as what is left, or more", () => {
    expect(debtPreview(debts, { debt_id: 3, amount: "300" }, null)).toEqual({ person: "Beto", before: 300, after: 0 })
    expect(debtPreview(debts, { debt_id: 3, amount: "500" }, null)).toMatchObject({ after: 0 })
  })

  it("takes back what the expense already paid when it is the payment of that debt that is being edited", () => {
    // 2495.23 is already paid, so 12,976.12 is left; writing 2495.2 leaves 3 cents more
    const left = [{ id: 2, person: "Larry", amount: 15571.35, pending: 12976.12 }]

    expect(debtPreview(left, { debt_id: 2, amount: "2495.2" }, { debt_id: 2, amount: 2495.23 })).toEqual({ person: "Larry", before: 12976.12, after: 12976.15 })
    expect(debtPreview(left, { debt_id: 2, amount: "2495.23" }, { debt_id: 2, amount: 2495.23 })).toBeNull()
  })

  it("counts a payment that moves to this debt from none as new", () => {
    expect(debtPreview(debts, { debt_id: 3, amount: "100" }, { debt_id: null, amount: 100 })).toEqual({ person: "Beto", before: 300, after: 200 })
  })

  it("is nothing when it pays no debt, has no amount or the debt is not known", () => {
    expect(debtPreview(debts, { debt_id: null, amount: "100" }, null)).toBeNull()
    expect(debtPreview(debts, { debt_id: 2, amount: "" }, null)).toBeNull()
    expect(debtPreview(debts, { debt_id: 2, amount: null }, null)).toBeNull()
    expect(debtPreview(debts, { debt_id: 2, amount: "0" }, null)).toBeNull()
    expect(debtPreview(debts, { debt_id: 99, amount: "100" }, null)).toBeNull()
    expect(debtPreview(null, { debt_id: 2, amount: "100" }, null)).toBeNull()
  })
})

describe("expenseTitle", () => {
  it("says what saving will do", () => {
    expect(expenseTitle({}, null)).toBe("Add Expense")
    expect(expenseTitle({ debt_id: 4 }, null)).toBe("Add Payment")
    expect(expenseTitle({ id: 1 }, { id: 1 })).toBe("Edit Expense")
    expect(expenseTitle({ id: 1, debt_id: 4 }, { id: 1 })).toBe("Convert to Payment")
    expect(expenseTitle({ id: 1, debt_id: 5 }, { id: 1, debt_id: 4 })).toBe("Edit Payment")
    expect(expenseTitle({ id: 1, debt_id: null }, { id: 1, debt_id: 4 })).toBe("Convert to Expense")
    expect(expenseTitle({ id: 1, debt_id: 4, billing: "instalments" }, { id: 1, debt_id: 4 })).toBe("Convert to Expense")
    expect(expenseTitle({ id: 1, debt_id: 4, billing: "repeats" }, { id: 1, debt_id: 4 })).toBe("Convert to Expense")
    expect(expenseTitle({ debt_id: 4, billing: "repeats" }, null)).toBe("Add Expense")
  })
})

describe("personBalances", () => {
  const debts = [{ id: 1, person: "Larry", total_pending: 100 }, { id: 2, person: "Larry", total_pending: 50 }]
  const lent = [{ id: 1, person: "Larry", total_pending: 30 }]

  it("says both sides without netting them", () => {
    expect(personBalances(" larry ", "owe", {}, debts, lent)).toEqual([{ key: "owe", before: 150, after: 150 }, { key: "owed", before: 30, after: 30 }])
  })

  it("moves only the side of the form, by what the record still has", () => {
    expect(personBalances("Larry", "owe", { amount: "25" }, debts, lent)[0].after).toBe(175)
    expect(personBalances("Larry", "owe", { id: 1, amount: 300, paid: 200 }, debts, lent)[0].after).toBe(150)
    expect(personBalances("Larry", "owed", { id: 1, amount: 80, forgiven: true }, debts, lent)[1].after).toBe(0)
  })

  it("starts a new person from zero, and says nothing without an amount or a name", () => {
    expect(personBalances("Ana", "owed", { amount: 500 }, debts, lent)).toEqual([{ key: "owed", before: 0, after: 500 }])
    expect(personBalances("Ana", "owed", { amount: "" }, debts, lent)).toEqual([])
    expect(personBalances("", "owed", { amount: 500 }, debts, lent)).toEqual([])
  })
})
