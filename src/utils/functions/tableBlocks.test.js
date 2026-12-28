import { describe, expect, it } from "vitest"
import { tableBlocks } from "./tableBlocks"

const source = {
  expenses: [{ id: 1, date: "2026-12-26", amount: 100 }, { id: 2, date: "2026-12-10", amount: 900 }],
  recurring: [{ id: 3, date: "2026-01-24", occurrence_date: "2026-12-24", amount: 200 }],
  debts: [{ id: 4, date: "2026-12-15", amount: 50 }],
  instalments: [{ id: 5, date: "2026-03-23", occurrence_date: "2026-12-23", amount: 1200, instalments: 12 }],
  transfers: [{ id: 6, date: "2026-12-28", signed_amount: -500 }],
  incomes: [{ id: 7, date: "2026-12-01", amount: 3000 }],
}

const ids = block => block.rows[0].map(entry => entry.item.id)
const filled = blocks => blocks.filter(block => block.height > 0).map(block => block.key)

describe("tableBlocks", () => {
  it("is one block per group when it groups by type", () => {
    expect(filled(tableBlocks([source], { sort: "date-desc" }))).toEqual(["expenses", "recurring", "debts", "instalments", "transfers", "incomes"])
  })

  it("mixes everything, sorting a recurring one and an instalment by the charge of the month", () => {
    const blocks = tableBlocks([source], { grouped: false, sort: "date-desc" })

    expect(filled(blocks)).toEqual(["mixed"])
    expect(ids(blocks[0])).toEqual([6, 1, 3, 5, 4, 2, 7])
  })

  it("sorts the mixed list by amount with what each row shows", () => {
    expect(ids(tableBlocks([source], { grouped: false, sort: "amount-desc" })[0])).toEqual([7, 2, 3, 1, 5, 4, 6])
  })

  it("makes a block of the loans and then one of what was collected, each in the order they came", () => {
    const lent = [{ id: 1, kind: "collection" }, { id: 2, kind: "loan" }, { id: 3, kind: "collection" }, { id: 4, kind: "loan" }]
    const blocks = tableBlocks([{ lent }], { sort: "date-desc" }).filter(block => block.height > 0)

    expect(blocks.map(block => [block.key, ids(block)])).toEqual([["lent", [2, 4]], ["collected", [1, 3]]])
  })

  it("is as tall as the source with more rows", () => {
    const [mixed] = tableBlocks([source, { expenses: [], instalments: [], incomes: [] }], { grouped: false, sort: "date-desc" })

    expect(mixed.height).toBe(7)
    expect(mixed.rows[1]).toEqual([])
  })
})
