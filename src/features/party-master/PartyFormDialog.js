import React, { useEffect, useRef, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import {
  Avatar,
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
  Stack,
  TextField,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { AddCircleOutline, Close, DeleteOutline, PhotoCamera, Save } from "@mui/icons-material";
import { addPartyGlobal, deletePartyPhoto, editPartyGlobal, uploadPartyPhoto } from "../../gateway/party-master-apis";
import { compressImage, initialsOf } from "../../shared/utils/compress-image";

// Photo edits are tracked separately from the form: "unchanged" makes no photo call,
// "changed" uploads after the party is saved, "removed" deletes it.
const PHOTO_UNCHANGED = { status: "unchanged", base64: null, previewUrl: null };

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
  const fileInputRef = useRef(null);
  const [photo, setPhoto] = useState(PHOTO_UNCHANGED);
  const [photoBusy, setPhotoBusy] = useState(false);

  const {
    handleSubmit,
    control,
    watch,
    formState: { errors, isSubmitting, isDirty },
    reset,
  } = useForm({ defaultValues: EMPTY_PARTY });

  const isKisan = watch("partyType") === "KISAN";
  const nameValue = watch("name");

  // Load the party being edited, or a clean form for a new one, every time the dialog opens
  useEffect(() => {
    if (open) {
      reset(party ? toFormValues(party) : EMPTY_PARTY);
      setPhoto(PHOTO_UNCHANGED);
    }
  }, [open, party, reset]);

  const shownPhoto = photo.status === "changed" ? photo.previewUrl : photo.status === "removed" ? null : party?.photoUrl || null;

  const handleClose = () => {
    if (isSubmitting) return;
    onClose();
  };

  const onPhotoPicked = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // let the same file be picked again later
    if (!file) return;
    setPhotoBusy(true);
    try {
      const { base64, previewUrl } = await compressImage(file);
      setPhoto({ status: "changed", base64, previewUrl });
    } catch (error) {
      snackbarChange({ open: true, alertType: "error", alertMsg: "COULD NOT READ THIS PHOTO, TRY ANOTHER" });
    } finally {
      setPhotoBusy(false);
    }
  };

  const removePhoto = () => setPhoto(party?.photoUrl ? { status: "removed", base64: null, previewUrl: null } : PHOTO_UNCHANGED);

  // Runs after the party itself is saved; a failure here never undoes the party save. Returns true if it worked.
  const savePhoto = async (partyId) => {
    if (photo.status === "changed") return String((await uploadPartyPhoto(partyId, photo.base64))?.responseCode) === "200";
    if (photo.status === "removed") return String((await deletePartyPhoto(partyId))?.responseCode) === "200";
    return true;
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
      // 1. Save the party itself (skipped on edit when only the photo changed)
      let partyId;
      if (isEdit) {
        partyId = party.partyId;
        if (isDirty || photo.status === "unchanged") {
          const result = await editPartyGlobal(buildEditPayload(party, values));
          if (String(result?.responseCode) !== "200") {
            snackbarChange({ open: true, alertType: "error", alertMsg: result?.responseBody || failMsg });
            return;
          }
        }
      } else {
        const payload = buildAddPayload(values);
        partyId = payload[0].partyId; // the app creates the id, so the photo can use it straight away
        const result = await addPartyGlobal(payload);
        if (String(result?.responseCode) !== "201") {
          snackbarChange({ open: true, alertType: "error", alertMsg: result?.responseBody || failMsg });
          return;
        }
      }

      // 2. Then the photo; the party is already saved, so a photo failure is only a warning
      const photoSaved = await savePhoto(partyId);

      onClose();
      onSaved?.();
      const savedMsg = isEdit ? "EDIT SUCCESS" : "PARTY ADDED";
      snackbarChange(
        photoSaved
          ? { open: true, alertType: "success", alertMsg: savedMsg }
          : { open: true, alertType: "warning", alertMsg: `${savedMsg}, BUT PHOTO NOT SAVED. EDIT THE PARTY TO TRY AGAIN` }
      );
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
            {/* Profile photo (optional) */}
            <Grid item xs={12}>
              <Stack direction="row" alignItems="center" gap={2}>
                <Avatar src={shownPhoto || undefined} alt={nameValue || "Party photo"} sx={{ width: 72, height: 72, fontSize: 26 }}>
                  {initialsOf(nameValue)}
                </Avatar>
                <Stack gap={0.5} alignItems="flex-start">
                  <Stack direction="row" gap={1} flexWrap="wrap">
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<PhotoCamera />}
                      onClick={() => fileInputRef.current?.click()}
                      disabled={photoBusy || isSubmitting}
                    >
                      {photoBusy ? "Processing..." : shownPhoto ? "Change Photo" : "Add Photo"}
                    </Button>
                    {shownPhoto && (
                      <Button size="small" color="error" startIcon={<DeleteOutline />} onClick={removePhoto} disabled={photoBusy || isSubmitting}>
                        Remove
                      </Button>
                    )}
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    Optional · camera or gallery
                  </Typography>
                </Stack>
                {/* No `capture` attribute: on phones that would open only the camera; without it the user can choose camera or gallery */}
                <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={onPhotoPicked} />
              </Stack>
            </Grid>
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
          <Button type="submit" variant="contained" startIcon={isEdit ? <Save /> : <AddCircleOutline />} disabled={isSubmitting || photoBusy}>
            {isSubmitting ? "Saving..." : isEdit ? "Save Changes" : "Add Party"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};

export default PartyFormDialog;
