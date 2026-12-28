import { describe, expect, it } from "vitest"
import { FILTER_TYPES, emptyFilters } from "./filters"
import { TABLE_GROUPS, rowGroup } from "./groups"
import { sortSources } from "./sorting"
import { visibleSources } from "./visibleSources"

describe("TABLE_GROUPS", () => {
  it("has the groups of the table in its order, each with the list its source keeps", () => {
    expect(TABLE_GROUPS.map(group => group.key)).toEqual(["expenses", "recurring", "debts", "lent", "instalments", "transfers", "incomes"])
  })

  it("gives each group the kind of record, the cell class and the colour of its type", () => {
    expect(TABLE_GROUPS.map(group => [group.key, group.record, group.cell])).toEqual([
      ["expenses", "expense", null], ["recurring", "expense", "recurring"], ["debts", "expense", "debt"], ["lent", "loan", "lent"],
      ["instalments", "expense", "instalment"],
      ["transfers", "transfer", "transfer"], ["incomes", "income", "income"],
    ])
    expect(TABLE_GROUPS.find(group => group.key === "expenses").color).toBe("transparent")
    expect(TABLE_GROUPS.find(group => group.key === "transfers").color).toBe("#ffe0b2")
    expect(new Set(TABLE_GROUPS.map(group => group.color)).size).toBe(TABLE_GROUPS.length) // a colour is a group
  })

  it("is what the type chips of the filters list, in the same order", () => {
    expect(FILTER_TYPES).toEqual(TABLE_GROUPS.map(({ key, label }) => ({ key, label })))
  })

  it("says which groups the amount filters apply to: what a record costs, not a movement of money", () => {
    expect(TABLE_GROUPS.filter(group => group.amount).map(group => group.key)).toEqual(["expenses", "recurring", "debts", "lent", "instalments"])
  })

  it("says what a row shows as its amount", () => {
    const of = key => TABLE_GROUPS.find(group => group.key === key).amountOf

    expect(of("expenses")({ amount: 100 })).toBe(100)
    expect(of("instalments")({ amount: 600, instalments: 6 })).toBe(100)
    expect(of("transfers")({ amount: 50, signed_amount: -50 })).toBe(-50)
    expect(of("incomes")({ amount: 70 })).toBe(70)
  })
})

describe("rowGroup", () => {
  it("is the group of a row of the search", () => {
    expect(rowGroup({ type: "income" })).toBe("incomes")
    expect(rowGroup({ type: "lent" })).toBe("lent")
    expect(rowGroup({ type: "collection" })).toBe("lent")
    expect(rowGroup({ type: "transfer" })).toBe("transfers")
    expect(rowGroup({ type: "expense", instalments: 6, recurs_every: null })).toBe("instalments")
    expect(rowGroup({ type: "expense", instalments: null, recurs_every: 1 })).toBe("recurring")
    expect(rowGroup({ type: "expense", instalments: null, recurs_every: null })).toBe("expenses")
    expect(rowGroup({ type: "expense", instalments: null, recurs_every: null, debt_id: 3 })).toBe("debts")
    expect(rowGroup({ type: "debt", id: 3, debt_id: 3 })).toBe("debts")
  })
})

describe("what reads the groups", () => {
  const source = (patch = {}) => ({ id: 1, name: "bank", currency: "MXN", expenses: [], recurring: [], debts: [], instalments: [], incomes: [], transfers: [], ...patch })

  it("sorts the rows of every group and leaves a transfers list that is not there as it is", () => {
    const [sorted] = sortSources([source({ expenses: [{ id: 1, amount: 5 }, { id: 2, amount: 9 }], transfers: undefined })], "amount-desc")

    expect(sorted.expenses.map(row => row.id)).toEqual([2, 1])
    expect(sorted.transfers).toBeUndefined()
    expect(sorted.recurring).toEqual([])
  })

  it("shows a source that has rows in any group, and hides the one with none", () => {
    const filters = emptyFilters()
    const visible = state => visibleSources({ sources: state, filters, categories: [], rates: {} }).map(s => s.id)

    expect(visible([source({ id: 1 }), source({ id: 2, incomes: [{ id: 1, amount: 1, description: "x" }] }), source({ id: 3, transfers: [{ id: 1, amount: 1, signed_amount: -1, direction: "out" }] })])).toEqual([2, 3])
  })
})
