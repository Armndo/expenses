/*
 * The debts (phase 3.10b): what the user owes to a person for something that person paid for them. `GET /data` sends the ones made in the
 * month on screen (`debts`, each with `paid` and `pending` as of that month) and `GET /debts` all of them, which the form of an expense
 * needs to say which debt it pays. An API that does not know about debts sends neither, and then everything about them stays hidden.
 */

/**
 * The list of debts in an answer of the API, or `fallback` when it is not there (an API without debts, or an answer that is not a list):
 * `[]` for the month, where nothing to show is an empty column, and `null` for all of them, where it means they are not available.
 */
export function debtsOf(data, fallback = []) {
  return Array.isArray(data?.debts) ? data.debts : fallback
}

/** Whether the API knows about debts: it answered `GET /debts` with a list (maybe an empty one). */
export function debtsAvailable(allDebts) {
  return Array.isArray(allDebts)
}
