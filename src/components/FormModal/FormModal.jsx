/* eslint-disable react/prop-types -- the project has no PropTypes */
import { Button, Card, CardActions, CardContent, CardHeader } from "@mui/material"

/**
 * The shell of every record form: the title and the buttons stay in view and only the fields scroll (`.form-modal`).
 * `save` is the label of the green button, which calls `onSave`; with no `save` there is only `Close`.
 */
export function FormModal({ title, subheader, save, onSave, onClose, children }) {
  return (
    <div className="expenses-modal show" onClick={onClose}>
      <Card className="form-modal" elevation={5} sx={{ borderRadius: "1rem" }} onClick={e => e.stopPropagation()}>
        <CardHeader title={title} subheader={subheader} />
        <CardContent>{children}</CardContent>
        <CardActions sx={{ p: "1rem" }}>
          {save && <Button color="success" type="button" variant="contained" onClick={onSave}>{save}</Button>}
          <Button color="error" type="button" variant="contained" onClick={onClose}>Close</Button>
        </CardActions>
      </Card>
    </div>
  )
}
