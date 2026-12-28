/**
 * The props that give a `Select` the grey hint a text field has: it shows while nothing is chosen. The label stays up (`InputLabel shrink`),
 * so that the hint has its place.
 */
export function selectHint(value, hint) {
  const empty = value === null || value === undefined || value === ""

  return { displayEmpty: true, notched: true, ...(empty ? { renderValue: () => <span style={{ opacity: 0.42 }}>{hint}</span> } : {}) }
}
