import React, { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useReactToPrint } from "react-to-print";
import { getCrateMasterData } from "../../../gateway/crateModule/master-api";
import EditDialog from "./dialog/crate-first-edit-dialog";
import styles from "./crate-first-entry.module.css";
import { Edit, Print } from "@mui/icons-material";
import { getCrateSummaryByDate } from "../../../gateway/crateModule/first-entry-api";
import { getAllPartyList } from "../../../gateway/comman-apis";
import { dateTimeFormat, internalVyapariIds } from "../../../constants/config";

const getTodayDate = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60 * 1000).toISOString().split("T")[0];
};

const isInternal = (vyapariId) => internalVyapariIds.has(String(vyapariId));

// The vyapari a lot is billed to, when someone else has its crates.
const billedElsewhere = (row, entry) =>
  !!entry.billed_vyapari_id && String(entry.billed_vyapari_id) !== String(row.vyapari_id);

// Who has the day's crates, entry by entry. An edit can also move an entry's
// crates to another vyapari: cash sales are billed to internal vyaparis, whose
// crates belong to the vyapari who took them. The bill stays where it is.
export default function CrateManagement() {
  const { syncComplete } = useOutletContext();
  const [data, setData] = useState();
  const [selected, setSelected] = useState(null);
  const [summaryDate, setSummaryDate] = useState(getTodayDate);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  // Show only the entries still under an internal vyapari.
  const [internalOnly, setInternalOnly] = useState(false);
  const [sortOrder, setSortOrder] = useState("asc");
  const [crateTypes, setCrateTypes] = useState([]);
  const [vyaparis, setVyaparis] = useState([]);
  // Date the loaded data belongs to (the picker can change after Fetch).
  const [fetchedDate, setFetchedDate] = useState(null);
  // Row highlighted with the arrow keys, by entry id so it stays on the same
  // entry across a re-fetch or re-sort.
  const [activeId, setActiveId] = useState(null);
  const printRef = useRef(null);
  const searchRef = useRef(null);
  const activeRowRef = useRef(null);

  // party_id -> display idNo. The summary API sends only the party_id, so the
  // ID the user knows comes from the cached party list.
  const idNoByPartyId = useMemo(
    () => new Map(vyaparis.map((p) => [String(p.partyId), p.idNo])),
    [vyaparis]
  );
  const idNoOf = (vyapariId) => String(idNoByPartyId.get(String(vyapariId)) ?? "");

  const entries = data?.flatMap((row) =>
    (row.crates || []).flatMap((crate) =>
      (crate.entries || []).map((entry) => ({ row, crate, entry }))
    )
  );
  const internalCount = entries?.filter(({ row }) => isInternal(row.vyapari_id)).length;

  // Found by the vyapari who has the crates, or by the one on the bill.
  const term = search.trim().toLowerCase();
  const matchesTerm = (name, vyapariId) =>
    name?.toLowerCase().includes(term) || idNoOf(vyapariId).includes(term);
  const visibleData = entries
    ?.filter(
      ({ row, entry }) =>
        (!internalOnly || isInternal(row.vyapari_id)) &&
        (!term ||
          matchesTerm(row.vyapari_name, row.vyapari_id) ||
          matchesTerm(entry.billed_vyapari_name, entry.billed_vyapari_id))
    )
    .sort((a, b) =>
      sortOrder === "asc"
        ? new Date(a.entry.created_at) - new Date(b.entry.created_at)
        : new Date(b.entry.created_at) - new Date(a.entry.created_at)
    );

  // Like a dropdown: while searching or filtering, the first match is
  // highlighted until the arrow keys move it.
  const activeIndex = (() => {
    if (!visibleData?.length) return -1;
    const index =
      activeId == null ? -1 : visibleData.findIndex((v) => v.entry.id === activeId);
    if (index >= 0) return index;
    return term || internalOnly ? 0 : -1;
  })();

  // Print rows: one line per vyapari + crate type with counts summed,
  // sorted by vyapari name so the paper copy is easy to look up.
  const printRows = Object.values(
    (visibleData || []).reduce((acc, { row, crate, entry }) => {
      const key = `${row.vyapari_name}|${crate.crate_name}`;
      if (!acc[key]) {
        acc[key] = { name: row.vyapari_name, crate: crate.crate_name, count: 0 };
      }
      acc[key].count += Number(entry.count) || 0;
      return acc;
    }, {})
  ).sort(
    (a, b) =>
      (a.name || "").localeCompare(b.name || "", "en", { sensitivity: "base" }) ||
      (a.crate || "").localeCompare(b.crate || "")
  );

  const printTotal = printRows.reduce((sum, r) => sum + r.count, 0);

  const handlePrint = useReactToPrint({
    content: () => printRef.current,
    documentTitle: `Crate Summary ${fetchedDate || ""}`,
    pageStyle: "@page { size: A4 portrait; margin: 10mm; }",
  });

  const formatDisplayDate = (iso) => (iso ? iso.split("-").reverse().join("-") : "");

  // All crate types from the master, for the edit dialog's type dropdown.
  useEffect(() => {
    getCrateMasterData().then((res) => setCrateTypes(res?.responseBody || []));
  }, []);

  // Cached until SYNC is pressed, which also brings in new vyaparis.
  useEffect(() => {
    getAllPartyList("VYAPARI").then((res) => {
      if (res?.responseBody) setVyaparis(res.responseBody);
    });
  }, [syncComplete]);

  const fetchData = () => {
    if (!summaryDate) return;

    setLoading(true);
    getCrateSummaryByDate(summaryDate)
      .then((summary) => {
        setData(summary?.responseBody || []);
        setFetchedDate(summaryDate);
      })
      .catch((error) => {
        console.error("Error fetching crate summary:", error);
      })
      .finally(() => setLoading(false));
  };

  // Load today's summary on open, so the search can be used straight away.
  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // On open and whenever the edit dialog closes: back to the top of the page
  // and the search box, its text selected so the next vyapari can be typed
  // straight over it.
  useEffect(() => {
    if (selected) return;
    window.scrollTo({ top: 0 });
    searchRef.current?.focus({ preventScroll: true });
    searchRef.current?.select();
  }, [selected]);

  // Only a move made with the arrow keys scrolls the highlighted row into
  // view; a re-fetch after saving must not pull the page back down.
  const scrollToActiveRef = useRef(false);
  useEffect(() => {
    if (!scrollToActiveRef.current) return;
    scrollToActiveRef.current = false;
    activeRowRef.current?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const openEdit = (item) => {
    setActiveId(item.entry.id);
    setSelected(item);
  };

  // vyapariId: who the entry's crates were moved to, if they were.
  const handleSaved = (vyapariId) => {
    // Moved out of the internal entries on show: on to the one after it.
    if (internalOnly && vyapariId && !isInternal(vyapariId)) {
      const index = visibleData.findIndex((v) => v.entry.id === selected.entry.id);
      const next = visibleData[index + 1] || visibleData[index - 1];
      setActiveId(next?.entry.id ?? null);
    }
    setSelected(null);
    fetchData();
  };

  // ↑ / ↓ move the highlight through the table, Enter edits that entry.
  const handleSearchKeyDown = (e) => {
    const count = visibleData?.length || 0;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!count) return;
      e.preventDefault();
      const next =
        e.key === "ArrowDown"
          ? Math.min(activeIndex + 1, count - 1)
          : Math.max(activeIndex - 1, 0);
      if (next === activeIndex) {
        // already at the end: just bring it back into view
        activeRowRef.current?.scrollIntoView({ block: "nearest" });
        return;
      }
      scrollToActiveRef.current = true;
      setActiveId(visibleData[next].entry.id);
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      openEdit(visibleData[activeIndex]);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Summary After Mandi Completion</h2>
          <p className={styles.subtitle}>
            Crates counted per vyapari for the selected day
          </p>
        </div>

        <div className={styles.toolbar}>
          <input
            ref={searchRef}
            type="text"
            className={styles.searchInput}
            placeholder="Search vyapari name or ID…"
            title="↑ ↓ to pick a row, Enter to edit it"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setActiveId(null);
            }}
            onKeyDown={handleSearchKeyDown}
          />
          {internalVyapariIds.size > 0 && (
            <button
              type="button"
              className={`${styles.filterBtn} ${internalOnly ? styles.filterOn : ""}`}
              aria-pressed={internalOnly}
              title="Show only crates that are still under SHAHID N, PAPPU N and the other internal vyaparis"
              onClick={() => {
                setInternalOnly(!internalOnly);
                setActiveId(null);
                searchRef.current?.focus();
              }}
            >
              Internal vyapari <b>{internalCount}</b>
            </button>
          )}
          <select
            className={styles.sortSelect}
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            aria-label="Sort by entry time"
          >
            <option value="asc">Oldest first</option>
            <option value="desc">Newest first</option>
          </select>
          <input
            type="date"
            id="summaryDate"
            className={styles.dateInput}
            value={summaryDate}
            onChange={(e) => setSummaryDate(e.target.value)}
          />
          <button
            className={styles.fetchBtn}
            onClick={() => {
              fetchData();
              searchRef.current?.focus();
            }}
            disabled={loading || !summaryDate}
          >
            {loading ? "Fetching…" : "Fetch"}
          </button>
          <button
            className={styles.printBtn}
            onClick={handlePrint}
            disabled={loading || printRows.length === 0}
          >
            <Print fontSize="small" />
            Print
          </button>
        </div>
      </div>

      <div className={styles.card}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Vyapari ID</th>
              <th>Vyapari</th>
              <th>Kisan</th>
              <th>Item</th>
              <th>Crate Type</th>
              <th>Count</th>
              <th>Time</th>
              <th className={styles.actionHead} />
            </tr>
          </thead>

          <tbody>
            {visibleData?.map(({ row, crate, entry }, index) => (
              <tr
                key={entry.id}
                ref={index === activeIndex ? activeRowRef : undefined}
                className={index === activeIndex ? styles.activeRow : undefined}
                aria-selected={index === activeIndex}
                onClick={() => {
                  // highlight it, and keep the keys working from the search box
                  setActiveId(entry.id);
                  searchRef.current?.focus();
                }}
              >
                <td className={styles.idCell}>
                  {idNoOf(row.vyapari_id) || <span className={styles.muted}>—</span>}
                </td>
                <td className={styles.nameCell}>
                  {row.vyapari_name}
                  {billedElsewhere(row, entry) && (
                    <span className={styles.billedTo}>Bill: {entry.billed_vyapari_name}</span>
                  )}
                </td>
                <td>{entry.kisan_name || <span className={styles.muted}>—</span>}</td>
                <td>{entry.item_name || <span className={styles.muted}>—</span>}</td>
                <td>{crate.crate_name}</td>
                <td>{entry.count}</td>
                <td>
                  {new Date(entry.created_at).toLocaleString("en-IN", dateTimeFormat)}
                </td>
                <td className={styles.actionCell}>
                  <button
                    className={styles.editBtn}
                    onClick={() => openEdit({ row, crate, entry })}
                    aria-label={`Edit crates for ${row.vyapari_name}`}
                  >
                    <Edit fontSize="small" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {!data && !loading && (
          <p className={styles.emptyState}>
            Pick a date and press Fetch to load the day's summary.
          </p>
        )}

        {data?.length === 0 && !loading && (
          <p className={styles.emptyState}>
            No crate entries found for {summaryDate}.
          </p>
        )}

        {data?.length > 0 && visibleData?.length === 0 && !loading && (
          <p className={styles.emptyState}>
            {term
              ? `No ${internalOnly ? "internal " : ""}vyapari matches "${search}".`
              : "No crates are under an internal vyapari on this day."}
          </p>
        )}
      </div>

      {/* Print-only layout: hidden on screen, rendered by react-to-print. */}
      <div className={styles.printHidden}>
        <div ref={printRef} className={styles.printPage}>
          <div className={styles.printHeader}>
            <h2>Summary After Mandi Completion</h2>
            <div className={styles.printMeta}>
              <span>Date: {formatDisplayDate(fetchedDate)}</span>
              <span>
                Total crates: <b>{printTotal}</b>
              </span>
            </div>
          </div>

          <div className={styles.printColHeads}>
            {[0, 1, 2].map((i) => (
              <div key={i} className={styles.printRow}>
                <span>Vyapari</span>
                <span>Crate</span>
                <span className={styles.printCount}>Count</span>
              </div>
            ))}
          </div>

          <div className={styles.printColumns}>
            {printRows.map((r) => (
              <div key={`${r.name}|${r.crate}`} className={styles.printRow}>
                <span className={styles.printName}>{r.name}</span>
                <span>{r.crate}</span>
                <span className={styles.printCount}>{r.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {selected && (
        <EditDialog
          data={selected.row}
          crate={selected.crate}
          entry={selected.entry}
          crateTypes={crateTypes}
          date={summaryDate}
          quickEntry
          vyaparis={vyaparis}
          startOnVyapari={isInternal(selected.row.vyapari_id)}
          onClose={() => setSelected(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}
