/* eslint-disable react/prop-types -- the project has no PropTypes */
import { sharesSummary } from "@/utils/functions"
import { PeopleAlt } from "@mui/icons-material"
import { Box, Tooltip } from "@mui/material"

/** The mark of an expense shared with others: who owes what is in its tooltip; grey once every part is settled. */
export function SharedMark({ expense }) {
  const summary = sharesSummary(expense)

  return summary && <Tooltip title={<Box>{summary.lines.map(line => <div key={line}>{line}</div>)}</Box>} enterTouchDelay={0}>
    <PeopleAlt aria-label="Shared" sx={{ fontSize: "1rem", verticalAlign: "text-bottom", color: summary.settled ? "#9e9e9e" : "#3d93b8" }} />
  </Tooltip>
}
