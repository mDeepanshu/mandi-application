import React, { useEffect, useMemo, useRef, useState } from "react";
import { updateCrateEntry } from "../../../../gateway/crateModule/first-entry-api";
import CrateField from "../../../../shared/elements/CrateField";
import { withCrateNumbers } from "../../crate-numbers";
import VyapariPicker from "./vyapari-picker";
import styles from "../../crate-dialog.module.css";

let nextRowKey = 1;
const blankRow = () => ({
  key: nextRowKey++,
  crate_id: "",
  crate_name: "",
  crate_count: "",
  crate_input: "",
});
// A row left empty for typing: no crate type and no count.
const isBlank = (r) => !r.crate_id && !(Number(r.crate_count) > 0);

// Edits a single entry: its count can be re-split across crate types, but the
// total must stay equal to that entry's count. Other entries are untouched.
//
// Also reused by the auction EDIT DATA dialog to split a lot's crates. It then
// passes initialRows ([{crate_id, crate_name, crate_count}]), target (the total
// to match), targetLabel, subtitle, note and onSubmit. onSubmit(rows) gets the
// rows instead of the entry being saved here; it returns an error message to
// show, or nothing once it has taken the rows.
//
// quickEntry (Crate First Entry only) is for the keyboard: crate types are
// typed by number or name, an empty row is ready and focused on open, Enter on
// a count goes to the next row (adding one at the end), and Enter on an empty
// crate box saves. The entry's own row keeps whatever the other rows don't
// take, so the total stays matched while new rows are typed. The vyapari who has
// the crates can be changed too (from `vyaparis`), which moves the crates and no
// money; startOnVyapari puts the cursor there on open.
export default function EditDialog({
  data,
  crate,
  entry,
  crateTypes = [],
  date,
  onClose,
  onSaved,
  initialRows,
  target,
  targetLabel,
  subtitle,
  note,
  onSubmit,
  quickEntry = false,
  vyaparis = [],
  startOnVyapari = false,
}) {
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showRowErrors, setShowRowErrors] = useState(false);

  const originalTotal = target != null ? Number(target) || 0 : Number(entry?.count) || 0;

  // quickEntry: crate types carry a number to type (see withCrateNumbers).
  const crateOptions = useMemo(() => withCrateNumbers(crateTypes), [crateTypes]);
  const crateRefs = useRef([]);
  const countRefs = useRef([]);
  const vyapariRef = useRef(null);
  // { field: "vyapari" } or { index, field: "crate" | "count" }: focused once
  // the rows have rendered, so a row added in the same step can be focused too.
  // listClosed: without opening the crate list.
  const [focusTarget, setFocusTarget] = useState(null);

  useEffect(() => {
    if (!focusTarget) return;
    const { field, index } = focusTarget;
    const el =
      field === "vyapari"
        ? vyapariRef.current
        : (field === "count" ? countRefs : crateRefs).current[index];
    el?.focus();
    if (field !== "crate") el?.select();
  }, [focusTarget]);

  // quickEntry: who has the crates; null while another vyapari is being typed.
  const [vyapari, setVyapari] = useState(() =>
    quickEntry
      ? vyaparis.find((p) => String(p.partyId) === String(data.vyapari_id)) || {
          partyId: data.vyapari_id,
          name: data.vyapari_name,
        }
      : null
  );
  // The lot is billed to another vyapari than the one shown.
  const billedElsewhere =
    !!vyapari &&
    !!entry?.billed_vyapari_id &&
    String(entry.billed_vyapari_id) !== String(vyapari.partyId);

  // initialize with the given rows, or with the selected entry only
  useEffect(() => {
    if (initialRows) {
      setRows(initialRows.map((r) => ({ ...r })));
    } else if (crate && entry) {
      const own = {
        crate_id: crate.crate_id,
        crate_name: crate.crate_name,
        crate_count: Number(entry.count) || 0,
      };
      if (quickEntry) {
        setRows([
          { ...own, key: nextRowKey++, crate_input: crate.crate_name || "", remainder: true },
          blankRow(),
        ]);
        setFocusTarget(startOnVyapari ? { field: "vyapari" } : { index: 1, field: "crate" });
      } else {
        setRows([own]);
      }
    }
  }, [crate, entry, initialRows, quickEntry, startOnVyapari]);

  // quickEntry: the entry's own row holds what the other rows leave of its count.
  const fillRemainder = (list) => {
    const taken = list.reduce(
      (sum, r) => sum + (r.remainder ? 0 : Number(r.crate_count) || 0),
      0
    );
    return list.map((r) =>
      r.remainder ? { ...r, crate_count: Math.max(0, originalTotal - taken) } : r
    );
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleChange = (index, field, value) => {
    const updated = [...rows];
    updated[index] = {
      ...updated[index],
      [field]:
        field === "crate_name"
          ? value
          : field === "crate_count" && value === ""
          ? ""
          : Number(value),
    };
    const otherCountChanged =
      quickEntry && field === "crate_count" && !updated[index].remainder;
    setRows(otherCountChanged ? fillRemainder(updated) : updated);
    setError("");
  };

  const addRow = () => {
    if (quickEntry) {
      setRows([...rows, blankRow()]);
      setFocusTarget({ index: rows.length, field: "crate" });
    } else {
      setRows([...rows, { crate_id: "", crate_count: 0 }]);
    }
    setError("");
  };

  const removeRow = (index) => {
    const updated = rows.filter((_, i) => i !== index);
    setRows(quickEntry && !rows[index].remainder ? fillRemainder(updated) : updated);
    setError("");
  };

  // quickEntry: a picked vyapari → on to the empty crate row, where Enter saves.
  // Its list stays closed: it would cover the vyapari just picked.
  const handleVyapariPick = (picked) => {
    setVyapari(picked);
    setError("");
    if (!picked) return;
    const blank = rows.findIndex(isBlank);
    if (blank < 0) setRows([...rows, blankRow()]);
    setFocusTarget({ index: blank < 0 ? rows.length : blank, field: "crate", listClosed: true });
  };

  // quickEntry: CrateField reports the typed text and the picked crate in one
  // go, so both update from the latest rows.
  const handleCrateInput = (index, text) =>
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, crate_input: text } : r)));

  // A crate is picked once its number or full name is typed (or chosen from
  // the list); then on to that row's count.
  const handleCratePick = (index, picked) => {
    setRows((prev) =>
      prev.map((r, i) =>
        i === index
          ? { ...r, crate_id: picked ? picked.id : "", crate_name: picked ? picked.crate_name : "" }
          : r
      )
    );
    setError("");
    if (picked) setFocusTarget({ index, field: "count" });
  };

  // Enter on a count → the next row's crate box, adding an empty row at the end.
  const handleCountKeyDown = (index, e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const row = rows[index];
    if (!row.crate_id) {
      setFocusTarget({ index, field: "crate" });
      return;
    }
    if (!row.remainder && !(Number(row.crate_count) > 0)) {
      setError("Enter a count above 0.");
      return;
    }
    if (index === rows.length - 1) setRows([...rows, blankRow()]);
    setFocusTarget({ index: index + 1, field: "crate" });
  };

  const total = rows.reduce((sum, r) => sum + (Number(r.crate_count) || 0), 0);

  const totalMatches = total === originalTotal;

  const handleSave = async () => {
    if (saving) return;

    if (quickEntry && !vyapari) {
      setError("Select a vyapari from the list.");
      setFocusTarget({ field: "vyapari" });
      return;
    }

    // quickEntry leaves an empty row to type into; it isn't part of the entry.
    const lines = quickEntry ? rows.filter((r) => !isBlank(r)) : rows;

    if (lines.some((r) => !r.crate_id)) {
      setShowRowErrors(true);
      setError("Select a crate type for every row.");
      return;
    }

    if (
      lines.some(
        (r) => !Number.isInteger(Number(r.crate_count)) || Number(r.crate_count) < 0
      )
    ) {
      setError("Counts must be whole numbers, 0 or more.");
      return;
    }

    if (!totalMatches) {
      setError(`Total must equal ${originalTotal}.`);
      return;
    }

    if (onSubmit) {
      const submitError = onSubmit(rows);
      if (submitError) setError(submitError);
      return;
    }

    // quickEntry: a row whose crates all moved to other rows (count 0) goes.
    const kept =
      quickEntry && lines.some((r) => Number(r.crate_count) > 0)
        ? lines.filter((r) => Number(r.crate_count) > 0)
        : lines;

    const moved = quickEntry && String(vyapari.partyId) !== String(data.vyapari_id);

    // Nothing changed: no need to rewrite the entry.
    if (
      quickEntry &&
      !moved &&
      kept.length === 1 &&
      String(kept[0].crate_id) === String(crate.crate_id) &&
      Number(kept[0].crate_count) === originalTotal
    ) {
      onClose();
      return;
    }

    // Replace just this entry with the edited rows. (Sending day totals to
    // PUT /crate/summary merged every other entry of the same crate type.)
    const payload = {
      id: entry.id,
      ...(moved ? { vyapariId: String(vyapari.partyId) } : {}),
      crates: kept.map((r) => ({
        crate_id: Number(r.crate_id),
        count: r.crate_count || 0,
      })),
    };

    setSaving(true);
    try {
      await updateCrateEntry(payload);
      onSaved(payload.vyapariId);
    } catch (err) {
      console.error("Error updating crate entry:", err);
      setError("Something went wrong while saving. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={styles.backdrop}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.dialog} role="dialog" aria-modal="true">
        <div className={styles.header}>
          <div>
            <h3 className={styles.title}>Edit Crates</h3>
            <p className={styles.subtitle}>
              {subtitle ??
                [data?.vyapari_name, entry?.kisan_name, entry?.item_name, date]
                  .filter(Boolean)
                  .join(" · ")}
            </p>
          </div>
          <button
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path
                d="M4 4l8 8M12 4l-8 8"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <div className={styles.body}>
          {note && <p className={styles.emptyHint}>{note}</p>}
          {quickEntry && (
            <>
              <div className={styles.vyapariField}>
                <VyapariPicker
                  vyaparis={vyaparis}
                  value={vyapari}
                  onChange={handleVyapariPick}
                  inputRef={vyapariRef}
                  error={!!error && !vyapari}
                />
                {billedElsewhere && (
                  <p className={styles.vyapariHint}>
                    Only the crates are with {vyapari.name}. The bill stays with{" "}
                    {entry.billed_vyapari_name}.
                  </p>
                )}
              </div>
              <p className={styles.emptyHint}>
                Row 1 keeps the crates left over · Enter on an empty crate box saves
              </p>
            </>
          )}

          <div className={styles.rowsHeader}>
            <span>Crate type</span>
            <span>Count</span>
            <span />
          </div>

          {rows.length === 0 && (
            <p className={styles.emptyHint}>
              No crates yet — add a row to get started.
            </p>
          )}

          {rows.map((row, index) => (
            <div className={styles.row} key={row.key ?? index}>
              {quickEntry ? (
                <CrateField
                  crates={crateOptions}
                  value={
                    crateOptions.find((c) => String(c.id) === String(row.crate_id)) || null
                  }
                  inputValue={row.crate_input ?? ""}
                  onInputChange={(text) => handleCrateInput(index, text)}
                  onChange={(picked) => handleCratePick(index, picked)}
                  onEmptyEnter={handleSave}
                  inputRef={(el) => {
                    crateRefs.current[index] = el;
                  }}
                  label=""
                  placeholder="Crate no. or name"
                  error={showRowErrors && !row.crate_id && !isBlank(row)}
                  disablePortal={false}
                  openOnFocus={!focusTarget?.listClosed}
                  listMaxHeight="30vh"
                />
              ) : (
                <select
                  className={`${styles.select} ${
                    showRowErrors && !row.crate_id ? styles.fieldError : ""
                  }`}
                  value={row.crate_id ?? ""}
                  onChange={(e) => handleChange(index, "crate_id", e.target.value)}
                >
                  <option value="">Select type…</option>
                  {/* keep the row's own type selectable even if it isn't in the list */}
                  {row.crate_id &&
                    !crateTypes.some((t) => String(t.id) === String(row.crate_id)) && (
                      <option value={row.crate_id}>{row.crate_name}</option>
                    )}
                  {crateTypes.map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.crate_name}
                    </option>
                  ))}
                </select>
              )}

              <input
                ref={(el) => {
                  countRefs.current[index] = el;
                }}
                type="number"
                min="0"
                className={styles.countInput}
                value={row.crate_count}
                onChange={(e) =>
                  handleChange(index, "crate_count", e.target.value)
                }
                onKeyDown={quickEntry ? (e) => handleCountKeyDown(index, e) : undefined}
              />

              <button
                className={styles.removeBtn}
                onClick={() => removeRow(index)}
                aria-label="Remove row"
              >
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                  <path
                    d="M2.5 4h11M6.5 4V2.8a.8.8 0 0 1 .8-.8h1.4a.8.8 0 0 1 .8.8V4m2.7 0-.5 9.2a1 1 0 0 1-1 .95H5.3a1 1 0 0 1-1-.95L3.8 4M6.5 7v4M9.5 7v4"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          ))}

          <button className={styles.addBtn} onClick={addRow}>
            + Add row
          </button>
        </div>

        <div className={styles.footer}>
          {error && <p className={styles.errorText}>{error}</p>}

          <div className={styles.footerBar}>
            <span
              className={`${styles.totalPill} ${
                totalMatches ? styles.totalOk : styles.totalBad
              }`}
            >
              Total {total} / {targetLabel ? `${targetLabel} ` : ""}{originalTotal}
            </span>

            <div className={styles.actions}>
              <button className={styles.cancelBtn} onClick={onClose}>
                Cancel
              </button>
              <button
                className={styles.saveBtn}
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
