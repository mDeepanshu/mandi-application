import React, { useEffect } from "react";
import { useForm, Controller } from "react-hook-form";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  FormHelperText,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Switch,
  TextField,
  useMediaQuery,
} from "@mui/material";
import { AddCircleOutline, Close, Save } from "@mui/icons-material";
import { addPartyGlobal, editPartyGlobal } from "../../gateway/party-master-apis";

// The party list stores partyType as "0" (kisan) / "1" (vyapari); the form uses the names
const PARTY_TYPE_CODES = { KISAN: "0", VYAPARI: "1" };
const toPartyTypeName = (code) => (String(code) === "0" || code === "KISAN" ? "KISAN" : "VYAPARI");

const KISAN_TYPES = [
  { value: "A", label: "BPL" },
  { value: "B", label: "Kisan Bill" },
  { value: "C", label: "Aalo" },
  { value: "D", label: "Local Bill" },
];

const EMPTY_PARTY = {
  name: "",
  partyType: "KISAN",
  contact: "",
  // vyapari only
  ledgerOrder: "",
  maxLoanDays: "",
  // kisan only
  kisanType: "",
  commission: "",
  // edit only
  autoLedger: "",
  chungi: false,
};

const toFormValues = (party) => ({
  name: party.name ?? "",
  partyType: toPartyTypeName(party.partyType),
  contact: party.contact ?? "",
  ledgerOrder: party.ledgerOrder ?? "",
  maxLoanDays: party.maxLoanDays ?? "",
  kisanType: party.kisanType ?? "",
  commission: party.commission ?? "",
  autoLedger: party.autoLedger ?? "",
  chungi: !!party.chungi,
});

// Only the fields that belong to the selected party type
const typeFields = (values) =>
  values.partyType === "KISAN"
    ? { kisanType: values.kisanType, commission: values.commission }
    : { ledgerOrder: values.ledgerOrder, maxLoanDays: values.maxLoanDays };

// POST /party takes an array of new parties
const buildAddPayload = (values) => {
  const { name, partyType, contact } = values;
  return [{ partyId: Date.now().toString(16), name, partyType, contact, ...typeFields(values) }];
};

// PATCH /party takes one object keyed by `id`. Party type is not editable, so the row's own code is sent back.
// Owed amount is never sent: the edit API does not change it here, and the row's copy may be stale.
const buildEditPayload = (party, values) => {
  const payload = { ...party, name: values.name, contact: values.contact, ...typeFields(values), chungi: values.chungi, id: party.partyId };
  payload.autoLedger = values.autoLedger === "" ? party.autoLedger ?? null : values.autoLedger;
  ["partyId", "idNo", "lastVasuliDate", "daysExceded", "owedAmount"].forEach((key) => delete payload[key]);
  return payload;
};

/**
 * One dialog for adding and editing a party.
 * Props:
 *  - open, onClose: dialog visibility
 *  - party: the party row to edit; null/undefined opens the dialog in add mode
 *  - existingParties: current party list, used for the duplicate check
 *  - onSaved: called after a successful save (e.g. to refetch the list)
 *  - snackbarChange: shows success/error messages
 */
const PartyFormDialog = ({ open, onClose, party, existingParties = [], onSaved, snackbarChange }) => {
  const isSmallScreen = useMediaQuery("(max-width:600px)");
  const isEdit = !!party;

  const {
    handleSubmit,
    control,
    watch,
    formState: { errors, isSubmitting },
    reset,
  } = useForm({ defaultValues: EMPTY_PARTY });

  const isKisan = watch("partyType") === "KISAN";

  // Load the party being edited, or a clean form for a new one, every time the dialog opens
  useEffect(() => {
    if (open) reset(party ? toFormValues(party) : EMPTY_PARTY);
  }, [open, party, reset]);

  const handleClose = () => {
    if (isSubmitting) return;
    onClose();
  };

  const isDuplicate = (values) => {
    const name = values.name.trim().toUpperCase();
    const typeCode = PARTY_TYPE_CODES[values.partyType];
    return existingParties.some(
      (elem) => elem.partyId !== party?.partyId && String(elem.name ?? "").trim().toUpperCase() === name && String(elem.partyType) === typeCode
    );
  };

  const onSubmit = async (values) => {
    if (isDuplicate(values)) {
      snackbarChange({ open: true, alertType: "error", alertMsg: "PARTY ALREADY EXISTS" });
      return;
    }
    const failMsg = isEdit ? "FAILED TO SAVE PARTY" : "FAILED TO ADD PARTY";
    try {
      const result = isEdit ? await editPartyGlobal(buildEditPayload(party, values)) : await addPartyGlobal(buildAddPayload(values));
      const success = String(result?.responseCode) === (isEdit ? "200" : "201");
      if (success) {
        onClose();
        onSaved?.();
        snackbarChange({ open: true, alertType: "success", alertMsg: isEdit ? "EDIT SUCCESS" : "PARTY ADDED" });
      } else {
        snackbarChange({ open: true, alertType: "error", alertMsg: result?.responseBody || failMsg });
      }
    } catch (error) {
      snackbarChange({ open: true, alertType: "error", alertMsg: failMsg });
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} fullWidth maxWidth="sm" fullScreen={isSmallScreen}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <DialogTitle sx={{ pr: 6 }}>
          {isEdit ? `Edit Party${party.idNo ? ` #${party.idNo}` : ""}` : "Add New Party"}
          <IconButton aria-label="close" onClick={handleClose} sx={{ position: "absolute", right: 8, top: 8 }}>
            <Close />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <Controller
                name="name"
                control={control}
                rules={{ required: "Enter Party Name" }}
                render={({ field }) => (
                  <TextField
                    {...field}
                    autoFocus
                    fullWidth
                    label="Party Name"
                    error={!!errors.name}
                    helperText={errors.name?.message}
                    inputProps={{ style: { textTransform: "uppercase" } }}
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Controller
                name="partyType"
                control={control}
                rules={{ required: "Enter Party Type" }}
                render={({ field }) => (
                  <FormControl fullWidth error={!!errors.partyType} disabled={isEdit}>
                    <InputLabel>Party Type</InputLabel>
                    <Select {...field} label="Party Type">
                      <MenuItem value="KISAN">KISAAN</MenuItem>
                      <MenuItem value="VYAPARI">VYAPARI</MenuItem>
                    </Select>
                    {(errors.partyType || isEdit) && <FormHelperText>{errors.partyType?.message || "Cannot be changed"}</FormHelperText>}
                  </FormControl>
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Controller
                name="contact"
                control={control}
                rules={{ required: "Enter Contact" }}
                render={({ field }) => (
                  <TextField {...field} fullWidth label="Contact" type="tel" error={!!errors.contact} helperText={errors.contact?.message} />
                )}
              />
            </Grid>

            {isKisan ? (
              <>
                <Grid item xs={12} sm={6}>
                  <Controller
                    name="kisanType"
                    control={control}
                    rules={{ validate: (value, formValues) => formValues.partyType !== "KISAN" || !!value || "Select Kisan Type" }}
                    render={({ field }) => (
                      <FormControl fullWidth error={!!errors.kisanType}>
                        <InputLabel>Kisan Type</InputLabel>
                        <Select {...field} label="Kisan Type" value={field.value || ""}>
                          {KISAN_TYPES.map((type) => (
                            <MenuItem key={type.value} value={type.value}>
                              {type.label}
                            </MenuItem>
                          ))}
                        </Select>
                        {errors.kisanType && <FormHelperText>{errors.kisanType.message}</FormHelperText>}
                      </FormControl>
                    )}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Controller
                    name="commission"
                    control={control}
                    render={({ field }) => <TextField {...field} fullWidth label="Commission Rate" type="number" />}
                  />
                </Grid>
              </>
            ) : (
              <>
                <Grid item xs={12} sm={6}>
                  <Controller name="ledgerOrder" control={control} render={({ field }) => <TextField {...field} fullWidth label="Ledger Index" />} />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Controller
                    name="maxLoanDays"
                    control={control}
                    rules={{ validate: (value, formValues) => formValues.partyType !== "VYAPARI" || !!String(value ?? "").trim() || "Enter Vasuli Day Limit" }}
                    render={({ field }) => (
                      <TextField {...field} fullWidth label="Vasuli Day Limit" error={!!errors.maxLoanDays} helperText={errors.maxLoanDays?.message} />
                    )}
                  />
                </Grid>
              </>
            )}

            {/* Fields that only exist once a party has been created */}
            {isEdit && (
              <>
                <Grid item xs={12} sm={6}>
                  <Controller
                    name="autoLedger"
                    control={control}
                    render={({ field }) => (
                      <FormControl fullWidth>
                        <InputLabel>Auto Ledger</InputLabel>
                        <Select {...field} label="Auto Ledger">
                          <MenuItem value="Y">YES</MenuItem>
                          <MenuItem value="N">NO</MenuItem>
                        </Select>
                      </FormControl>
                    )}
                  />
                </Grid>
                <Grid item xs={12} sm={6} sx={{ display: "flex", alignItems: "center" }}>
                  <Controller
                    name="chungi"
                    control={control}
                    render={({ field }) => (
                      <FormControlLabel label="Chungi" control={<Switch checked={!!field.value} onChange={(event) => field.onChange(event.target.checked)} />} />
                    )}
                  />
                </Grid>
              </>
            )}
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={handleClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" startIcon={isEdit ? <Save /> : <AddCircleOutline />} disabled={isSubmitting}>
            {isSubmitting ? "Saving..." : isEdit ? "Save Changes" : "Add Party"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};

export default PartyFormDialog;
