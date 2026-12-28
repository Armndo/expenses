import { TABLE_GROUPS } from "./groups"
import { sortEntries } from "./sorting"

/**
 * The blocks of rows of the table, top to bottom. Each one has its `height` (the most rows a source has in it) and `rows[i]`, the
 * `{ item, group }` of the source `i`. Grouped, a block is a group of `TABLE_GROUPS`; not grouped, there is only one, with every record of
 * the source in one list sorted by `sort`.
 */
export function tableBlocks(sources, { grouped = true, sort, categories = [] } = {}) {
  const names = Object.fromEntries(categories.map(category => [category.id, category.name]))
  const entries = (source, key) => (source[key] ?? []).map(item => ({ item, group: key }))
  const block = (key, rows) => ({ key, height: Math.max(0, ...rows.map(list => list.length)), rows })

  if (!grouped) {
    return [block("mixed", sources.map(source => sortEntries(TABLE_GROUPS.flatMap(group => entries(source, group.key)), sort, names)))]
  }

  return TABLE_GROUPS.map(group => block(group.key, sources.map(source => entries(source, group.key))))
}
