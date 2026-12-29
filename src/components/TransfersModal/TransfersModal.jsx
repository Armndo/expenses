import { api_url } from "@/env"
import { AmountField, DateField, DescriptionField, SourceSelect } from "@/components/FormFields/FormFields"
import { FormModal } from "@/components/FormModal/FormModal"
import { RecordPreview } from "@/components/RecordPreview/RecordPreview"
import { activeSources, currencySymbol, lastMonthOwed, numberFormat, rememberPeriod } from "@/utils/functions"
import { Box, Button } from "@mui/material"
import axios from "axios"
import { useNavigate } from "react-router-dom"

export function TransfersModal({ state, setState }) {
  const navigate = useNavigate()
  const from = state.sources.find(source => source.id === state.transfer?.from_source_id)
  const to = state.sources.find(source => source.id === state.transfer?.to_source_id)
  // Between currencies the amount that arrives is asked for; within one it is the same as the amount sent.
  const crosses = !!from && !!to && from.currency !== to.currency
  // The currency that is not pesos, and what one unit of it is worth according to the two amounts.
  const foreign = crosses ? (from.currency === "MXN" ? to.currency : from.currency) : null
  // What a card still owes from earlier periods: a button fills the amount with it (the received one between currencies).
  const owed = to ? (lastMonthOwed(to) ?? 0) : 0
  const impliedRate = crosses && +state.transfer.amount > 0 && +state.transfer.received_amount > 0
    ? (from.currency === "MXN" ? +state.transfer.amount / +state.transfer.received_amount : +state.transfer.received_amount / +state.transfer.amount)
    : null

  function save() {
    const transfer = { ...state.transfer }

    if (!transfer.from_source_id || !transfer.to_source_id) {
      alert("Select the origin and the destination.")
      return
    }

    if (transfer.from_source_id === transfer.to_source_id) {
      alert("The origin and the destination must be different.")
      return
    }

    if (transfer.amount === null || isNaN(transfer.amount) || +transfer.amount <= 0) {
      alert("Incorrect 'Amount' format.")
      return
    }

    transfer.amount = +transfer.amount

    if (crosses) {
      if (transfer.received_amount === null || transfer.received_amount === undefined || isNaN(transfer.received_amount) || +transfer.received_amount <= 0) {
        alert("Incorrect 'Received' format.")
        return
      }

      transfer.received_amount = +transfer.received_amount
    } else {
      transfer.received_amount = null
    }

    setState(prev => ({
      ...prev,
      loading: true,
    }))

    const config = { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
    const request = transfer.id
      ? axios.put(`${api_url}/transfers/${transfer.id}`, transfer, config)
      : axios.post(`${api_url}/transfers`, transfer, config)

    request
    .then(res => {
      rememberPeriod(res?.data?.period)
      window.location.reload()
    })
    .catch(err => {
      setState(prev => ({ ...prev, loading: false }))

      if (err?.status === 401) {
        localStorage.removeItem("token")
        navigate("/login")
      }
    })
  }

  function closeModal() {
    setState(prev => ({
      ...prev,
      transferModal: false,
      transfer: null,
    }))
  }

  function editTransfer(field, value) {
    // The last origin chosen is the default of the next transfer: it is saved as soon as it is picked.
    if (field === "from_source_id" && value) {
      localStorage.setItem("lastTransferFrom", value)
    }

    setState(prev => ({
      ...prev,
      ...(field === "from_source_id" && value ? { lastTransferFrom: value } : {}),
      transfer: {
        ...prev.transfer,
        [field]: value !== "" ? value : null,
      },
    }))
  }

  /**
   * The origin of a transfer is a debit account (a card does not send money; paying one is a transfer from an
   * account to it), while the destination can be any source. An existing transfer keeps its current origin in
   * the list even when it is a card, so it can still be shown and edited.
   */
  function optionsFor(field) {
    // The origin and the destination cannot be the same source: each list leaves out what the other one has.
    // A disabled source takes no new movements: it is only offered where an existing transfer already has it.
    if (field !== "from_source_id") {
      return activeSources(state.sources, state.transfer?.to_source_id).filter(source => source.id !== state.transfer?.from_source_id)
    }

    return activeSources(state.sources, state.transfer?.from_source_id).filter(source =>
      source.id !== state.transfer?.to_source_id && (source.kind !== "card" || source.id === state.transfer?.from_source_id)
    )
  }

  function sourceSelect(field, label, labelId) {
    return <SourceSelect labelId={labelId} label={label} value={state.transfer?.[field]} sources={optionsFor(field)} onChange={value => editTransfer(field, +value)} />
  }

  return (
    state.transferModal && <FormModal
      title={state.transfer?.id ? "Edit Transfer" : "Add Transfer"}
      save={state.transfer?.id ? "update" : "save"}
      onSave={save}
      onClose={closeModal}
    >
          <form onSubmit={e => e.preventDefault()}>
            {sourceSelect("from_source_id", "From", "select-transfer-from")}
            {sourceSelect("to_source_id", "To", "select-transfer-to")}
            <DateField id="transfer-modal-date" value={state.transfer?.date} onChange={value => editTransfer("date", value)} />
            <AmountField
              label={from && from.currency !== "MXN" ? `Amount sent (${from.currency})` : "Amount"}
              value={state.transfer?.amount}
              onChange={value => editTransfer("amount", value)}
            />
            {crosses && <AmountField
              label={`Received (${to.currency})`}
              value={state.transfer?.received_amount}
              onChange={value => editTransfer("received_amount", value)}
              helperText={impliedRate
                ? `1 ${foreign} = ${numberFormat(impliedRate, 4, "$")}${state.rates?.[foreign] ? ` (rate ${numberFormat(state.rates[foreign], 4, "$")})` : ""}`
                : `What arrives in ${to.name}, in ${to.currency} (${currencySymbol(to.currency)}).`}
            />}
            {owed > 0.005 && <Box sx={{ display: "flex", justifyContent: "flex-end", mt: "-.5rem", mb: "1rem" }}><Button
              size="small"
              variant="outlined"
              onClick={() => editTransfer(crosses ? "received_amount" : "amount", owed.toFixed(2))}
            >Pay due {numberFormat(owed, 2, currencySymbol(to.currency))}</Button></Box>}
            <RecordPreview state={state} kind="transfer" />
            <DescriptionField placeholder="Describe your transfer..." value={state.transfer?.description} onChange={value => editTransfer("description", value)} />
          </form>
    </FormModal>
  )
}
