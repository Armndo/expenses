import { monthLabel } from "@/utils/functions"
import { ArrowDropDown, CalendarMonth, Close } from "@mui/icons-material"
import { Box, ButtonBase, ListSubheader, Menu, MenuItem } from "@mui/material"
import { useState } from "react"

/**
 * Where the charts start: a compact field with the months (`YYYY-MM`, oldest first) listed newest first, by year. Without
 * a choice (`value` null) it says `All periods`; with one, `✕` takes it away. The first month is the same as no choice.
 */
export function FromSelect({ months, value, onChange }) {
  const [anchor, setAnchor] = useState(null)
  // With no months yet (the history is on its way) the choice is already said.
  const chosen = value && (!months.length || value > months[0]) ? value : null
  const years = [...new Set(months.map(month => month.slice(0, 4)))].reverse()

  function pick(month) {
    onChange(month === months[0] ? null : month)
    setAnchor(null)
  }

  return <>
    <Box sx={{ display: "flex", alignItems: "center", width: 152, height: 30, border: "1px solid #c4c4c4", borderRadius: "4px", fontSize: ".8rem", "&:hover": { borderColor: "#212121" } }}>
      <ButtonBase aria-label="From" onClick={event => setAnchor(event.currentTarget.parentElement)} sx={{ flex: 1, height: "100%", justifyContent: "flex-start", gap: "6px", pl: "8px", fontFamily: "inherit", fontSize: "inherit" }}>
        <CalendarMonth sx={{ fontSize: 16, color: "#757575" }} />
        <span>{chosen ? <><Box component="span" sx={{ color: "#757575" }}>From </Box>{monthLabel(`${chosen}-01`)}</> : "All periods"}</span>
      </ButtonBase>
      {chosen && <ButtonBase aria-label="Clear From" onClick={() => onChange(null)} sx={{ borderRadius: "50%", p: "2px" }}><Close sx={{ fontSize: 14, color: "#757575" }} /></ButtonBase>}
      {/* Outside the button because the `✕` goes between them: it opens the list too. */}
      <ArrowDropDown onClick={event => setAnchor(event.currentTarget.parentElement)} sx={{ color: "#757575", cursor: "pointer", alignSelf: "stretch", height: "auto" }} />
    </Box>
    <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { maxHeight: 280, width: 152, overscrollBehavior: "contain" } } }}>
      {years.flatMap(year => [
        <ListSubheader key={year} sx={{ lineHeight: "26px", fontSize: ".7rem" }}>{year}</ListSubheader>,
        ...months.filter(month => month.startsWith(year)).reverse().map(month => <MenuItem key={month} dense selected={month === chosen} onClick={() => pick(month)}>{monthLabel(`${month}-01`)}</MenuItem>),
      ])}
    </Menu>
  </>
}
