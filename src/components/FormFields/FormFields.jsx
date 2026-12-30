/* eslint-disable react/prop-types -- the project has no PropTypes */
import { selectHint } from "@/components/selectHint"
import { filterCategories, sourceOptionLabel } from "@/utils/functions"
import { AttachMoneyTwoTone, CalendarMonthTwoTone, CategoryTwoTone, ClearTwoTone, CreditCardTwoTone, EventRepeatTwoTone, PersonTwoTone, TextSnippetTwoTone } from "@mui/icons-material"
import { Autocomplete, Box, FormControl, IconButton, InputAdornment, InputLabel, MenuItem, Select, TextField } from "@mui/material"

// The fields the record forms share, so that they look and space the same in all of them: each leaves 1rem under it,
// but the description, which is always the last one.

/** The icon at the start of a field. */
const start = icon => <InputAdornment sx={{ mr: 1 }}>{icon}</InputAdornment>

/** An account or card. `children` are options that go before the sources (`Already lent`). */
export function SourceSelect({ labelId, label = "Source", value, sources, onChange, hint = "Choose a source", children }) {
  return <FormControl fullWidth required sx={{ mb: "1rem" }}>
    <InputLabel id={labelId} shrink>{label}</InputLabel>
    <Select
      labelId={labelId}
      label={label}
      value={value ?? ""}
      {...selectHint(value, hint)}
      onChange={e => onChange(e.target.value)}
      startAdornment={start(<CreditCardTwoTone />)}
    >
      {children}
      {sources.map(source => <MenuItem key={source.id} value={source.id}>{sourceOptionLabel(source)}</MenuItem>)}
    </Select>
  </FormControl>
}

export function DateField({ id, label = "Date", value, onChange, required = true, min, sx }) {
  return <TextField
    required={required}
    type="date"
    id={id}
    label={label}
    value={value?.slice(0, 10) ?? ""}
    onChange={e => onChange(e.target.value)}
    sx={{ width: "100%", mb: "1rem", ...sx }}
    slotProps={{
      // An empty date shows `dd/mm/yyyy`, so its label cannot sit inside the field.
      inputLabel: { shrink: true },
      htmlInput: { min },
      input: { endAdornment: <InputAdornment position="end" sx={{ gap: ".25rem" }}>
        {/* A date that is not required can be taken out. */}
        {!required && value && <IconButton size="small" aria-label={`Clear ${label}`} onClick={() => onChange("")}><ClearTwoTone fontSize="small" /></IconButton>}
        <Box component="span" sx={{ display: "flex", cursor: "pointer" }} onClick={() => document.getElementById(id).showPicker()}><CalendarMonthTwoTone /></Box>
      </InputAdornment> },
    }}
  />
}

/** An amount of money. `min` is for the forms that take no negative ones. */
export function AmountField({ label = "Amount", value, onChange, min, helperText, sx }) {
  return <TextField
    required
    type="number"
    label={label}
    placeholder={"0.01"}
    value={value ?? ""}
    onChange={e => onChange(e.target.value)}
    helperText={helperText}
    sx={{ width: "100%", mb: "1rem", ...sx }}
    slotProps={{ input: { startAdornment: start(<AttachMoneyTwoTone />) }, htmlInput: { step: 0.01, min } }}
  />
}

/** The `✕` of a field with something in it is always in view, not only on hover, as in the Android app. */
const clearInView = { "& .MuiAutocomplete-clearIndicator": { visibility: "visible" } }

/** Who owes or is owed: one of `people`, or a new name. */
export function PersonField({ label, placeholder, people, value, onChange }) {
  return <Autocomplete
    freeSolo
    forcePopupIcon
    fullWidth
    sx={{ mb: "1rem", ...clearInView }}
    options={people}
    // The name is the value too: with only the text, the field counts as empty and shows no `✕`.
    value={value || null}
    inputValue={value ?? ""}
    onInputChange={(_, name) => onChange(name)}
    renderInput={params => <TextField
      {...params}
      required
      label={label}
      placeholder={placeholder}
      slotProps={{ input: { ...params.InputProps, startAdornment: start(<PersonTwoTone />) } }}
    />}
  />
}

/** A category of `categories`, searched by name or alias; `onChange` gets the category, or `null`. */
export function CategoryField({ categories, value, onChange, sx }) {
  return <Autocomplete
    fullWidth
    autoHighlight
    sx={{ mb: "1rem", ...clearInView, ...sx }}
    options={categories}
    value={categories.find(category => category.id === value) ?? null}
    onChange={(_, category) => onChange(category)}
    getOptionLabel={category => `${category.alias ?? ""} ${category.name}`.trim()}
    isOptionEqualToValue={(option, chosen) => option.id === chosen.id}
    filterOptions={(options, { inputValue }) => filterCategories(options, inputValue)}
    noOptionsText="No categories"
    renderInput={params => <TextField
      {...params}
      label="Category"
      placeholder="Search a category"
      slotProps={{ input: { ...params.InputProps, startAdornment: <>{start(<CategoryTwoTone />)}{params.InputProps.startAdornment}</> } }}
    />}
  />
}

/** In how many parts a debt or a loan is meant to be paid. */
export function PartsField({ value, onChange }) {
  return <TextField
    type="number"
    label="Parts"
    placeholder={"2"}
    value={value ?? ""}
    onChange={e => onChange(e.target.value)}
    sx={{ width: "100%", mb: "1rem" }}
    slotProps={{ input: { startAdornment: start(<EventRepeatTwoTone />) }, htmlInput: { step: 1, min: 1, max: 600 } }}
  />
}

export function DescriptionField({ value, onChange, placeholder }) {
  return <TextField
    multiline
    rows={4}
    label="Description"
    placeholder={placeholder}
    value={value ?? ""}
    onChange={e => onChange(e.target.value)}
    sx={{ width: "100%" }}
    slotProps={{ input: { startAdornment: start(<TextSnippetTwoTone />), sx: { alignItems: "flex-start" } } }}
  />
}
