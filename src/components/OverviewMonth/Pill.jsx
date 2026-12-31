import { Box, ButtonBase } from "@mui/material"

/** Two options in one piece, one of them chosen: touching either of them changes to the other. `value` is whether the first one is on. */
export function Pill({ options, value, onChange, sx }) {
  return <Box sx={{ display: "inline-flex", background: "#eceff1", borderRadius: "20px", p: "3px", ...sx }}>
    {options.map((label, index) => {
      const on = value === (index === 0)

      return <ButtonBase key={label} aria-pressed={on} onClick={() => onChange(!value)} sx={{
        px: "12px", height: 26, borderRadius: "17px", fontSize: ".8rem", fontWeight: 500, textTransform: "uppercase", fontFamily: "inherit",
        color: on ? "#2e7d32" : "#555", background: on ? "#fff" : "transparent", boxShadow: on ? "0 1px 3px #0003" : "none",
        "&.Mui-focusVisible": { outline: "2px solid #1976d2" },
      }}>{label}</ButtonBase>
    })}
  </Box>
}
