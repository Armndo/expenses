/* eslint-disable react/prop-types -- the project has no PropTypes */
import { formShares, numberFormat, ownShare } from "@/utils/functions"
import { AttachMoneyTwoTone, PersonTwoTone } from "@mui/icons-material"
import { Autocomplete, Box, Button, Checkbox, FormControlLabel, InputAdornment, TextField, Typography } from "@mui/material"

/** The parts of others in the form of an expense: whose and how much, or split equally among them and the user. */
export function SharesFields({ expense, people, onChange }) {
  const rows = expense.shares ?? []
  const names = people.map(person => person.name)

  function edit(index, field, value) {
    onChange({ shares: rows.map((row, i) => i === index ? { ...row, [field]: value } : row) })
  }

  return <Box sx={{ mb: "1rem" }}>
    <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>Others&apos; share</Typography>
    {formShares(expense).map((row, index) => <Box key={index} sx={{ display: "flex", gap: ".5rem", mt: ".5rem", alignItems: "center" }}>
      <Autocomplete
        freeSolo
        forcePopupIcon
        size="small"
        sx={{ flex: 2 }}
        options={names}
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
      <Button size="small" color="error" aria-label="Remove this part" sx={{ minWidth: 0 }} onClick={() => onChange({ shares: rows.filter((_, i) => i !== index) })}>✕</Button>
    </Box>)}
    <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: ".75rem", mt: ".5rem" }}>
      <Button size="small" variant="outlined" color="secondary" onClick={() => onChange({ shares: [...rows, { person: "", amount: null }] })}>Add person</Button>
      {rows.length > 0 && <>
        <FormControlLabel
          control={<Checkbox size="small" checked={!!expense.split} onChange={e => onChange({ split: e.target.checked, shares: e.target.checked ? rows : formShares(expense) })} />}
          label={<Typography variant="body2">Split equally</Typography>}
        />
        <Typography variant="body2" color="text.secondary">Your part {numberFormat(ownShare(expense), 2, "$")}</Typography>
      </>}
    </Box>
  </Box>
}
