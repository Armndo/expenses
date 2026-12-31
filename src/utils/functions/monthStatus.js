import { standardDate } from "./standardDate"

/**
 * What can still happen to a month (`YYYY-MM`) as of `today` (`YYYY-MM-DD`): `projected` before it starts, `in progress` while
 * some source can still take an expense of it and `closed` after that. A card with a cutoff takes them until that day of the
 * next month, so the month closes with the latest cutoff of the enabled sources (with its last day when none goes past it).
 * The billing rule is the API's (`Summary::periodOf()`); mirrored in the app (`MonthStatus.kt`).
 */
export function monthStatus(month, sources, today) {
  if (today < `${month}-01`) {
    return "projected"
  }

  const [year, number] = month.split("-").map(Number)
  const cutoff = Math.max(0, ...sources.filter(source => !source.disabled).map(source => source.cutoff ?? 0))
  // `Date` takes the month from 0: `number` is the next one, and its day 0 the last of this one.
  const closes = cutoff ? new Date(year, number, cutoff) : new Date(year, number, 0)

  return today <= standardDate(closes) ? "in progress" : "closed"
}
