import { describe, expect, it } from "vitest"
import { compareRows, countText, overviewMonth } from "./overviewMonth"

const item = (key, amount, count, loans = 0) => ({ key, name: `${key}`, amount, count, loans })

describe("overviewMonth", () => {
  const data = {
    rates: {},
    categories: [{ id: 1, name: "Car", alias: "🚗", color: "#000", expenses_count: 1, expenses_sum_amount: "150.00" }],
    sources: [{
      id: 7, name: "Card", currency: "MXN", cutoff: 5, kind: "card",
      expenses: [{ id: 1, amount: 100 }],
      instalments: [],
      loans: [{ id: 2, amount: 30, category_id: 1 }, { id: 3, amount: 20, category_id: 1 }],
    }],
  }

  it("counts the loans of each category apart from its expenses", () => {
    expect(overviewMonth(data).categories).toEqual([expect.objectContaining({ key: 1, amount: 150, count: 1, loans: 2 })])
  })

  it("adds a row for what was spent without a category, so the list adds up to what was spent", () => {
    const sources = [{ ...data.sources[0], expenses: [{ id: 1, amount: 100, category_id: 1 }], instalments: [{ id: 4, amount: 90, instalments: 9, category_id: null }] }]
    const { categories } = overviewMonth({ ...data, sources, summary: { spent: 160 } })

    expect(categories.at(-1)).toMatchObject({ key: "none", amount: 10, count: 1, loans: 0 })
    expect(overviewMonth({ ...data, sources: [{ ...sources[0], instalments: [] }], summary: { spent: 150 } }).categories).toHaveLength(1)
  })

  it("says the records and the loans, or only the loans", () => {
    expect([countText({ count: 2, loans: 17 }), countText({ count: 0, loans: 1 }), countText({ count: 3 })]).toEqual(["2 + 17 loans", "1 loan", "3"])
  })

  it("tells the loans of a source apart from the rest, but not those of the loans type, which is named after them", () => {
    const { sources, types } = overviewMonth(data)

    expect(sources[0]).toMatchObject({ count: 3 - data.sources[0].loans.length, loans: data.sources[0].loans.length })
    expect(types.find(type => type.key === "lent")).toMatchObject({ count: data.sources[0].loans.length, loans: 0 })
  })

  it("lists each source with what was lent from it", () => {
    expect(overviewMonth(data).sources).toEqual([expect.objectContaining({ key: 7, amount: 150, count: 3 - data.sources[0].loans.length, loans: data.sources[0].loans.length })])
  })
})

describe("compareRows", () => {
  const current = [item(1, 100, 2), item(2, -10, 1), item(3, 0, 0), item(4, 200, 1), item(5, 0, 0, 1), item(6, 0, 0)]
  const previous = [item(1, 150, 3), item(3, 40, 1)]

  it("sorts by value, keeps the negative ones last and folds what moved in neither month", () => {
    const { rows, idle } = compareRows(current, previous, true)

    expect(rows.map(row => row.key)).toEqual([4, 1, 3, 2])
    expect(idle.map(row => row.key)).toEqual([5, 6])
  })

  it("measures the bars against the largest and the shares against the positive total", () => {
    const [first, second] = compareRows(current, previous, true).rows

    expect(first).toMatchObject({ bar: 1, share: 200 / 300 })
    expect(second).toMatchObject({ bar: 0.5, share: 100 / 300 })
  })

  it("says what changed, what is new and nothing without a month before", () => {
    const deltas = Object.fromEntries(compareRows(current, previous, true).rows.map(row => [row.key, row.delta]))

    expect(deltas).toEqual({ 1: -50, 2: "new", 3: -40, 4: "new" })
    expect(compareRows(current, null, true).rows.every(row => row.delta === null)).toBe(true)
  })

  it("counts the loans with the expenses by number of records", () => {
    expect(compareRows([item(1, 10, 2, 3)], [item(1, 10, 1)], false).rows[0]).toMatchObject({ value: 5, delta: 4 })
  })

  it("keeps a row that only the month before had", () => {
    expect(compareRows([], [item(9, 80, 1)], true).rows).toEqual([expect.objectContaining({ key: 9, value: 0, delta: -80 })])
  })
})
