/* eslint-disable react/prop-types -- the project has no PropTypes */
import { CHIP_COLORS, formShares, freeNames, numberFormat, ownShare } from "@/utils/functions"
import { AttachMoneyTwoTone, PersonTwoTone } from "@mui/icons-material"
import { Autocomplete, Box, Chip, InputAdornment, TextField, Typography } from "@mui/material"

/** A chip with the border of the loans and, when on, their colour in the background. */
const chip = on => ({
  fontSize: "13px",
  border: `1px solid ${CHIP_COLORS.lent}`,
  backgroundColor: on ? CHIP_COLORS.lent : "transparent",
  "&.MuiChip-clickable:hover": { backgroundColor: on ? CHIP_COLORS.lent : `${CHIP_COLORS.lent}40` },
})

/** The parts of others in the form of an expense: whose and how much, or split equally among them and the user. */
export function SharesFields({ expense, people, onChange }) {
  const rows = expense.shares ?? []
  const names = people.map(person => person.name)

  function edit(index, field, value) {
    onChange({ shares: rows.map((row, i) => i === index ? { ...row, [field]: value } : row) })
  }

  function split() {
    onChange({ split: !expense.split, shares: expense.split ? formShares(expense) : rows })
  }

  // Closer to the category, above, than the fields are to each other: half of the margin of that one is taken back.
  // Under it, 16px after a row of a person and 12px after the chips alone.
  return <Box className="chip-row" sx={{ mb: rows.length > 0 ? "1rem" : ".75rem" }}>
    {/* A row of chips, like how it bills: in the colour of the loans, since these parts are owed to the user. */}
    <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: ".5rem .75rem" }}>
      <Typography color="text.secondary" sx={{ fontSize: "13px" }}>Others&apos; share</Typography>
      <Box sx={{ display: "flex", gap: ".5rem" }}>
        <Chip label="+ Person" size="small" variant="outlined" sx={chip(false)} onClick={() => onChange({ shares: [...rows, { person: "", amount: null }] })} />
        {rows.length > 0 && <Chip label="Split equally" size="small" variant="outlined" aria-pressed={!!expense.split} sx={chip(!!expense.split)} onClick={split} />}
      </Box>
      {rows.length > 0 && <Typography color="text.secondary" sx={{ fontSize: "13px", ml: "auto" }}>Your part {numberFormat(ownShare(expense), 2, "$")}</Typography>}
    </Box>
    {formShares(expense).map((row, index) => <Box key={index} sx={{ display: "flex", gap: ".5rem", mt: index ? "1rem" : ".75rem", alignItems: "center" }}>
      <Autocomplete
        freeSolo
        forcePopupIcon
        size="small"
        sx={{ flex: 2 }}
        options={freeNames(names, rows, index)}
        inputValue={rows[index].person ?? ""}
        onInputChange={(_, value) => edit(index, "person", value)}
        renderInput={params => <TextField
          {...params}
          required
          label="Person"
          placeholder="Who owes you"
          slotProps={{ input: { ...params.InputProps, startAdornment: <InputAdornment sx={{ mr: 1 }}><PersonTwoTone /></InputAdornment> } }}
        />}
      />
      <TextField
        size="small"
        sx={{ flex: 1 }}
        required
        label="Amount"
        placeholder={"0.01"}
        type="number"
        disabled={!!expense.split}
        value={row.amount ?? ""}
        onChange={e => edit(index, "amount", e.target.value)}
        slotProps={{ input: { startAdornment: <InputAdornment sx={{ mr: 1 }}><AttachMoneyTwoTone /></InputAdornment> }, htmlInput: { step: 0.01, min: 0 } }}
      />
      <Chip label="✕" size="small" color="error" aria-label="Remove this part" sx={{ fontSize: "13px", fontWeight: 700 }} onClick={() => onChange({ shares: rows.filter((_, i) => i !== index) })} />
    </Box>)}
  </Box>
}
