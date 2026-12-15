import { useEffect, useRef, useState } from "react";
import { Checkbox, TextField } from "@mui/material";
import { Controller } from "react-hook-form";
import { crateCountField, crateCountLabel, canEditCrates } from "../../constants/config";
import crateImage from "../../assets/crate.jpg";
import CrateSplitDialog from "../../features/crate_Module/crate-first-entry/dialog/crate-first-edit-dialog";
import { getCrateMasterData } from "../../gateway/crateModule/master-api";
import { getCratesByLots } from "../../gateway/crateModule/auction-crate-list-api";
import styles from "./lot-crate-field.module.css";

// EDIT CRATES in an auction lot's edit dialog (Auction Entry's EDIT DATA,
// Vyapari Bill's EDIT DATA): the lot's crate count (NAG on HIS, BAG on HMB)
// with the option to change the lot's crates along with it.
//
// crateEdit = { crateTypes, defaultCrateId, cratesOf(row), loadError }, where
// cratesOf(row) is the lot's linked crates, or undefined while loading.

// e.g. "A 3, B 2", naming who has crates that were moved away from the vyapari
// the lot is billed to (in Crate First Entry): "A 3, B 2 with RAMESH".
export const crateSummary = (crates) =>
  crates
    .map((c) => {
      const moved = c.billed_vyapari_id && c.vyapari_id !== c.billed_vyapari_id;
      return `${c.crate_name || `CRATE ${c.crate_id}`} ${c.crate_count}${moved ? ` with ${c.vyapari_name}` : ""}`;
    })
    .join(", ");

// Crate types and the crates linked to lots, loaded on demand (lot id -> crate
// rows; null while loading). Gives the crateEdit the hook below takes.
export function useLotCrates(enabled) {
  const [crateTypes, setCrateTypes] = useState([]);
  const [lotCrates, setLotCrates] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const requestRef = useRef(0);

  useEffect(() => {
    if (enabled) getCrateMasterData().then((res) => setCrateTypes(res?.responseBody || []));
  }, [enabled]);

  const load = async (lotIds) => {
    const request = ++requestRef.current;
    setLotCrates(null);
    setLoadError(false);
    try {
      const rows = await getCratesByLots(lotIds.filter(Boolean));
      if (request !== requestRef.current) return; // reopened meanwhile
      const byLot = {};
      rows.forEach((r) => {
        byLot[r.auction_transaction_id] = [...(byLot[r.auction_transaction_id] || []), r];
      });
      setLotCrates(byLot);
    } catch {
      if (request === requestRef.current) setLoadError(true);
    }
  };

  const crateEdit = enabled
    ? {
        crateTypes,
        defaultCrateId: crateTypes.find((t) => t.is_default)?.id,
        cratesOf: (row) => (lotCrates ? lotCrates[row?.auctionTransactionId] || [] : undefined),
        loadError,
      }
    : null;
  return { crateEdit, load };
}

// State and checks of EDIT CRATES for the row being edited. `rows` is the new
// split, sent on save only while `on` is ticked. The split is made in the
// Crate First Entry "Edit Crates" dialog, open while `dialogRows` holds its
// starting rows.
export function useLotCrateEdit({ crateEdit, editingRow, getValues, watch }) {
  const [on, setOn] = useState(false);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [dialogRows, setDialogRows] = useState(null);
  const editable = !!crateEdit && !!editingRow && canEditCrates(editingRow);
  const typed = crateEdit ? watch(crateCountField) : undefined;

  // one crate row follows NAG/BAG as it is typed; a split is left to the admin
  useEffect(() => {
    if (!on) return;
    const target = Number(typed);
    if (!Number.isInteger(target) || target < 0) return;
    setRows((r) => (r.length === 1 && r[0].count !== target ? [{ ...r[0], count: target }] : r));
  }, [typed, on]);

  const typeName = (id) => crateEdit?.crateTypes?.find((t) => String(t.id) === String(id))?.crate_name || `CRATE ${id}`;
  const target = () => {
    const value = Number(getValues(crateCountField));
    return Number.isInteger(value) && value >= 0 ? value : null;
  };

  // Open the Edit Crates dialog with the split made so far, else the lot's
  // linked crates, else the default crate for the whole count.
  const openDialog = () => {
    const count = target();
    if (count == null) {
      setError(`Enter ${crateCountLabel} as a whole number first`);
      return;
    }
    setError("");
    const linked = crateEdit.cratesOf(editingRow) || [];
    setDialogRows(
      rows.length
        ? rows.map((r) => ({ crate_id: r.crate_id, crate_name: typeName(r.crate_id), crate_count: Number(r.count) || 0 }))
        : linked.length
        ? linked.map((c) => ({
            crate_id: c.crate_id,
            crate_name: c.crate_name,
            crate_count: linked.length === 1 ? count : Number(c.crate_count) || 0,
          }))
        : [{ crate_id: crateEdit.defaultCrateId ?? "", crate_name: "", crate_count: count }]
    );
  };

  // Checks a split against the lot's count: an error message, or the crates
  // the edit sends (one per type, zero counts dropped).
  const check = (split) => {
    const count = target();
    if (count == null) return { error: `${crateCountLabel} must be a whole number to change crates` };
    const filled = split.filter((r) => r.count !== "" && Number(r.count) !== 0);
    if (filled.some((r) => !r.crate_id)) return { error: "Select a crate type for every row" };
    if (filled.some((r) => !Number.isInteger(Number(r.count)) || Number(r.count) < 0))
      return { error: "Crate counts must be whole numbers" };
    const total = filled.reduce((sum, r) => sum + Number(r.count), 0);
    if (total !== count) return { error: `Crate total (${total}) must equal ${crateCountLabel} (${count})` };
    const byType = {};
    filled.forEach((r) => {
      const id = Number(r.crate_id);
      byType[id] = { crate_id: id, count: (byType[id]?.count || 0) + Number(r.count) };
    });
    return { crates: Object.values(byType) };
  };

  // The dialog's SAVE: keep the split for the edit's save and tick the box.
  const takeSplit = (dialogSplit) => {
    const result = check(dialogSplit.map((r) => ({ crate_id: r.crate_id, count: r.crate_count })));
    if (result.error) return result.error;
    setRows(result.crates);
    setOn(true);
    setError("");
    setDialogRows(null);
  };

  const toggle = (checked) => {
    if (checked) {
      openDialog();
      return;
    }
    setOn(false);
    setError("");
  };

  // A row opened for editing: its split if it was edited earlier in this
  // dialog (row.editCrates), else nothing ticked.
  const reset = (row) => {
    setOn(!!row?.editCrates);
    setRows(row?.editCrates ? (row.crates || []).map((c) => ({ ...c })) : []);
    setError("");
    setDialogRows(null);
  };

  // The checked split as the edit sends it, or an error.
  const result = () => {
    if (!editable) return {};
    if (!on) return { edit: { editCrates: false, crates: undefined } };
    const { error: splitError, crates } = check(rows);
    return splitError ? { error: splitError } : { edit: { editCrates: true, crates } };
  };

  return {
    crateEdit,
    editingRow,
    editable,
    on,
    rows,
    error,
    setError,
    dialogRows,
    setDialogRows,
    dialogOpen: !!dialogRows,
    typeName,
    target,
    openDialog,
    takeSplit,
    toggle,
    reset,
    result,
  };
}

// The count box with EDIT CRATES beside it. `crate` is useLotCrateEdit's
// result; `saveLabel` names the button that saves the edit; `vyapariName`
// heads the split dialog (default: the row's vyapari).
export default function LotCrateField({
  crate,
  fieldDef,
  control,
  label,
  saveLabel = "SAVE",
  vyapariName,
  textFieldProps = {},
}) {
  const { crateEdit, editingRow, on, rows, error, dialogRows } = crate;
  const name = vyapariName ?? editingRow?.vyapariName ?? "";
  const linked = crateEdit.cratesOf(editingRow);
  const linkedTotal = (linked || []).reduce((sum, c) => sum + Number(c.crate_count || 0), 0);
  // Crates with several vyaparis can't be changed here: nothing says whose the
  // new ones would be, and the backend refuses such an edit.
  const holders = [...new Map((linked || []).map((c) => [c.vyapari_id, c.vyapari_name])).values()];
  const shared = holders.length > 1;
  return (
    <div className={styles.crateField}>
      <div className={styles.crateFieldRow}>
        <Controller
          name={fieldDef.name}
          control={control}
          defaultValue={fieldDef.defaultValue}
          rules={fieldDef.validation}
          render={({ field }) => (
            <TextField
              {...field}
              label={label ?? fieldDef.label}
              variant="outlined"
              InputLabelProps={{ shrink: true }}
              size="small"
              {...textFieldProps}
              className={styles.crateCountInput}
            />
          )}
        />
        <Checkbox
          size="small"
          className={styles.crateToggle}
          disabled={!linked || shared}
          checked={on}
          onChange={(event) => crate.toggle(event.target.checked)}
          inputProps={{ "aria-label": "EDIT CRATES", "aria-describedby": "crate-edit-helper" }}
        />
        <button
          type="button"
          className={styles.crateImageBtn}
          disabled={!linked || shared}
          onClick={crate.openDialog}
          aria-label="Change crates"
          title="Change crates"
        >
          <img src={crateImage} alt="" className={styles.crateImage} />
        </button>
      </div>
      <p id="crate-edit-helper" className={styles.crateHelper}>
        {!linked
          ? crateEdit.loadError
            ? "Couldn't load this lot's crates. Close the edit and open it again to retry."
            : "Loading this lot's crates…"
          : shared
          ? `This lot's crates are shared by ${holders.join(" and ")}, so change them in Crate First Entry. Now: ${crateSummary(
              linked
            )} = ${linkedTotal}.`
          : `When ticked, this lot's crates will also be changed on ${saveLabel} (total must equal ${crateCountLabel}). ${
              linked.length ? `Now: ${crateSummary(linked)} = ${linkedTotal}.` : "No crates are linked to this lot."
            }`}
        {on && (
          <span className={styles.crateNew}>
            {" "}On {saveLabel}:{" "}
            {rows.length
              ? `${rows.map((r) => `${crate.typeName(r.crate_id)} ${r.count}`).join(", ")} = ${rows.reduce(
                  (sum, r) => sum + Number(r.count),
                  0
                )}.`
              : "no crates."}{" "}
            <button type="button" className={styles.crateChangeBtn} onClick={crate.openDialog}>
              CHANGE
            </button>
          </span>
        )}
      </p>
      {error && <p className={styles.crateError}>{error}</p>}
      {dialogRows && (
        <CrateSplitDialog
          initialRows={dialogRows}
          crateTypes={crateEdit.crateTypes}
          target={crate.target() ?? 0}
          targetLabel={crateCountLabel}
          subtitle={`${name}${name ? " · " : ""}${crateCountLabel} ${crate.target() ?? ""}`}
          note={linked && !linked.length ? "No crates are linked to this lot yet; saving will issue these." : ""}
          onSubmit={crate.takeSplit}
          onClose={() => crate.setDialogRows(null)}
        />
      )}
    </div>
  );
}
