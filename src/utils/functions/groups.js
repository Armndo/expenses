import { monthlyShare } from "./monthlyShare"
import { CHIP_COLORS } from "./overview"

/**
 * The groups of rows of a source, in the order of the table: the one place that says which they are, so the table, the filters, the
 * sort, the type chips and the search read the same list instead of each one repeating it. A colour is a group: each type of record that
 * has a colour of its own has a group of its own.
 *
 * - `key`: the name of the group, which is also the list of rows it has in a source (`source[key]`), and the key of its type chip.
 * - `label`: how its type chip reads.
 * - `record`: the kind of record its rows are (`expense`, `income` or `transfer`), which says what opens when a row is edited and
 *   which kind of record the search marks. The rows of `lent` say their own (`item.kind`: `loan` or `collection`).
 * - `cell`: the CSS class of its cells (`td.<cell>`), `null` when it has none (the expenses, whose cells are the plain ones).
 * - `color`: the colour of its type everywhere else (chips, edge of a search result); the expenses are `transparent`, which is the outline
 *   of the `In full` chip.
 * - `amount`: whether the minimum and maximum of the filters apply to its rows (what a record costs, not a movement of money).
 * - `amountOf`: what a row shows as its amount, which is what the amount orders sort by.
 * - `optional`: the source may not have the list at all (a transfer-less source of an old API), and then it is left as it is.
 */
export const TABLE_GROUPS = [
  { key: "expenses", label: "Expenses", record: "expense", cell: null, color: "transparent", amount: true, amountOf: expense => expense.amount },
  { key: "recurring", label: "Recurring", record: "expense", cell: "recurring", color: CHIP_COLORS.recurring, amount: true, amountOf: recurring => recurring.amount },
  // The expenses that pay a debt (`debt_id`): the debts themselves have no source, so they are a column of their own, not a group.
  { key: "debts", label: "Debts", record: "expense", cell: "debt", color: CHIP_COLORS.peopleDebts, amount: true, amountOf: expense => expense.amount },
  // What leaves as a loan and what arrives from who owes (`withLent`). What is owed, like the debts, is a column of its own.
  { key: "lent", label: "Loans", record: "loan", cell: "lent", color: CHIP_COLORS.lent, amount: true, amountOf: item => item.amount, optional: true },
  { key: "instalments", label: "Instalments", record: "expense", cell: "instalment", color: CHIP_COLORS.instalments, amount: true, amountOf: monthlyShare },
  { key: "transfers", label: "Transfers", record: "transfer", cell: "transfer", color: "#ffe0b2", amount: false, amountOf: transfer => transfer.signed_amount, optional: true },
  { key: "incomes", label: "Incomes", record: "income", cell: "income", color: CHIP_COLORS.debit, amount: false, amountOf: income => income.amount },
]

/** The group a row of the search belongs to: by its type, and an expense by how it bills. */
export function rowGroup(row) {
  if (row.type === "income") {
    return "incomes"
  }

  if (row.type === "transfer") {
    return "transfers"
  }

  if (row.type === "lent" || row.type === "collection") {
    return "lent"
  }

  if (row.type === "debt" || row.debt_id) {
    return "debts"
  }

  return row.instalments ? "instalments" : row.recurs_every ? "recurring" : "expenses"
}
