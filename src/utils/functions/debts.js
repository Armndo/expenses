import { billingOf } from "./recurring"
import { formatDate } from "./formatDate"
import { filterDebts } from "./filters"
import { partsError } from "./lent"
import { numberFormat } from "./numberFormat"
import { sortItems } from "./sorting"

/*
 * The debts (phase 3.10b): what the user owes to a person for something that person paid for them. `GET /data` sends the ones made in the
 * month on screen (`debts`, each with `paid` and `pending` as of that month) and `GET /debts` all of them, which the form of an expense
 * needs to say which debt it pays. An API that does not know about debts sends neither, and then everything about them stays hidden.
 */

/**
 * The debts of `GET /data` as the web uses them: `debts` for the column of the month, with what is paid and left as of that month, and
 * `allDebts` for the forms, where what is left counts every registered payment (`total_paid`, `total_pending`). `allDebts` is `null` with
 * an API that does not send them, and everything about debts is hidden then.
 */
export function splitDebts(data) {
  const debts = Array.isArray(data?.debts) ? data.debts : null

  if (!debts || debts.some(debt => debt.total_pending === undefined)) {
    return { debts: debts ?? [], allDebts: null }
  }

  return { debts, allDebts: debts.map(debt => ({ ...debt, paid: debt.total_paid, pending: debt.total_pending })) }
}

/**
 * The sources with the expenses that pay a debt (the ones with a `debt_id`) in a group of their own, `debts` (and `debts_count`), so every
 * piece that works by group (the table, the chips, the filters, the order) sees one more, as with `withRecurring`. An API that does not
 * send `debt_id` leaves everything in `expenses`.
 */
export function withDebtPayments(sources) {
  return sources.map(source => {
    const debts = (source.expenses ?? []).filter(expense => expense.debt_id !== null && expense.debt_id !== undefined)
    const expenses = (source.expenses ?? []).filter(expense => expense.debt_id === null || expense.debt_id === undefined)

    return { ...source, expenses, expenses_count: expenses.length, debts, debts_count: debts.length }
  })
}

/** The types of the filters to leave out while the API has no debts: asking it for `debts` would be an error. */
export function hiddenTypes(allDebts, lent = []) {
  return [...(debtsAvailable(allDebts) ? [] : ["debts"]), ...(Array.isArray(lent) ? [] : ["lent"])]
}

/** Whether the API knows about debts: it answered `GET /debts` with a list (maybe an empty one). */
export function debtsAvailable(allDebts) {
  return Array.isArray(allDebts)
}

// ---- the form of a debt, the conversion and the payments

/** What is wrong with the debt of its form, as the text to show, or `null` when it can be saved (the same rules as the API). */
export function debtError(debt) {
  if (!`${debt.person ?? ""}`.trim()) {
    return "Write who it is owed to."
  }

  if (debt.amount === null || debt.amount === undefined || debt.amount === "" || isNaN(debt.amount) || +debt.amount <= 0) {
    return "Incorrect 'Amount' format."
  }

  if (!/^\d{4}-\d{2}-\d{2}/.test(debt.date ?? "")) {
    return "Choose a date."
  }

  return partsError(debt.parts)
}

/** What goes to the API to create or edit a debt (a debt is in pesos). */
export function debtPayload(debt) {
  return {
    person: debt.person.trim(),
    amount: +debt.amount,
    date: debt.date.slice(0, 10),
    description: debt.description ? debt.description : null,
    parts: debt.parts ? +debt.parts : null,
  }
}

/** The names to suggest for a debt, to write the same one the same way: everyone in `people`, or those of the debts with an older API. */
export function debtPeople(people, debts) {
  return people?.length > 0 ? people.map(person => person.name) : [...new Set((debts ?? []).map(debt => debt.person))]
}

/**
 * Whether an expense can be converted into a debt (from what it was before editing, not from the form): a plain one that is not a
 * refund, has no parts of others, does not pay a debt already and is in pesos (a debt is in pesos). The API refuses the rest.
 */
export function canConvert(original, source) {
  return !!original?.id && +original.amount > 0 && !original.debt_id && !(original.shares?.length > 0)
    && (original.instalments === null || original.instalments === undefined)
    && (original.recurs_every === null || original.recurs_every === undefined)
    && (source?.currency ?? "MXN") === "MXN"
}

/** What goes to the API to convert the expense of the form into a debt, with what the form says (the person is the one new field). */
export function convertPayload(expense) {
  return { from_expense_id: expense.id, ...debtPayload(expense) }
}

/** The debts an expense can pay: the ones with something left, and the one it already pays, newest first. */
export function payableDebts(allDebts, currentId = null) {
  return (allDebts ?? [])
    .filter(debt => debt.pending >= 0.005 || debt.id === currentId)
    .sort((a, b) => `${b.date}`.localeCompare(`${a.date}`) || b.id - a.id)
}

/** How a debt reads in the selector of an expense: `Larry · rx 9070 xt · $13,076.12 left`. */
export function debtOptionLabel(debt) {
  return [debt.person, debt.description || formatDate(debt.date), `${numberFormat(debt.pending, 2, "$")} left`].join(" · ")
}

/**
 * The expense that `Pay` opens: new, linked to the debt, with the description `PAGO` and the person. A debt in parts suggests the next one
 * (`next_part`) with its number (`PAGO Larry 3/6`); without parts the amount is left empty.
 */
export function paymentFor(debt) {
  const part = debt.next_part

  return { debt_id: debt.id, description: part ? `PAGO ${debt.person} ${part.number}/${debt.parts}` : `PAGO ${debt.person}`, amount: part?.amount ?? null }
}

/**
 * What the form of an expense says about the debt it pays: how much is left of it before and after this payment, or `null` when it pays none,
 * has no amount yet or changes nothing. A payment that was already this debt's (an expense being edited) is taken back first, because what is
 * left of the debt already has it paid.
 */
export function debtPreview(allDebts, record, original) {
  const debt = (allDebts ?? []).find(candidate => candidate.id === record?.debt_id)
  const amount = +record?.amount

  if (!debt || record?.amount === null || record?.amount === "" || !Number.isFinite(amount) || amount === 0) {
    return null
  }

  const was = original?.debt_id === debt.id && Number.isFinite(+original.amount) ? +original.amount : 0
  const before = debt.pending
  const after = Math.max(0, Math.round((before + was - amount) * 100) / 100)

  return Math.abs(after - before) < 0.005 ? null : { person: debt.person, before, after }
}

/** What the column of the debts adds up: what was made, what has been paid and what is left. */
export function debtTotals(debts) {
  const sum = key => debts.reduce((total, debt) => total + debt[key], 0)

  return { amount: sum("amount"), paid: sum("paid"), pending: sum("pending") }
}

let last = null

/**
 * The debts of the month to show in their column: sorted like the rows of a group and after the filters of the month (the type `debts`, the text,
 * the category and the amount). The table and every row ask for it, so the last answer is kept while nothing it depends on changes.
 */
export function visibleDebts(state) {
  if (last && last.debts === state.debts && last.filters === state.filters && last.sort === state.sort && last.categories === state.categories) {
    return last.result
  }

  const names = Object.fromEntries((state.categories ?? []).map(category => [category.id, category.name]))
  const result = filterDebts(sortItems(state.debts ?? [], state.sort, "debts", names), state.filters, { categories: state.categories })

  last = { debts: state.debts, filters: state.filters, sort: state.sort, categories: state.categories, result }

  return result
}

/**
 * The title of the form of an expense says what saving will do: `original` is the saved expense (`null` for a new one), and an
 * expense that pays a debt is a payment.
 */
export function expenseTitle(expense, original) {
  // Instalments and a repetition cannot pay a debt: the link is not sent (`expensePayload`), so it is no payment any more.
  const pays = !!expense?.debt_id && billingOf(expense) === "one"

  if (!expense?.id) {
    return pays ? "Add Payment" : "Add Expense"
  }

  if (!!original?.debt_id === pays) {
    return pays ? "Edit Payment" : "Edit Expense"
  }

  return pays ? "Convert to Payment" : "Convert to Expense"
}

/**
 * What is owed between the user and a person, for the forms: `owe` (the debts) and `owed` (the loans and the parts of expenses), each
 * `{ key, before, after }`, counting every payment. `side` is what the form writes: `change` is its record, `{ id, amount, paid,
 * forgiven }`, and only that side moves. The two are never netted: each is paid on its own. A side with nothing to say is left out.
 */
export function personBalances(person, side, change, debts, lent) {
  const name = `${person ?? ""}`.trim().toLowerCase()

  if (!name) {
    return []
  }

  const cents = value => Math.round(value * 100) / 100
  const amount = +change.amount

  return [["owe", debts], ["owed", lent]].map(([key, records]) => {
    const theirs = (records ?? []).filter(record => `${record.person ?? ""}`.trim().toLowerCase() === name)
    const before = cents(theirs.reduce((total, record) => total + (record.total_pending ?? 0), 0))
    let after = before

    if (key === side && Number.isFinite(amount) && amount > 0) {
      const was = change.id ? theirs.find(record => record.id === change.id)?.total_pending ?? 0 : 0
      const is = change.forgiven ? 0 : Math.max(0, amount - (change.paid ?? 0))

      after = cents(before - was + is)
    }

    return { key, before, after }
  }).filter(line => line.before >= 0.005 || Math.abs(line.after - line.before) >= 0.005)
}
