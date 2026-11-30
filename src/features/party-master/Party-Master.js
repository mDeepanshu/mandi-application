import React, { useEffect, useMemo, useState, useRef } from "react";
import { Box, Button, IconButton, InputAdornment, Paper, Stack, TextField, ToggleButton, Typography } from "@mui/material";
import { AddCircleOutline, Close, FilterList, Print, Search } from "@mui/icons-material";
import { getPartyGlobal } from "../../gateway/party-master-apis";
import MasterTable from "../../shared/ui/master-table/master-table";
import styles from "./party-master.module.css";
import PartyFormDialog from "./PartyFormDialog";
import PartyPrint from "../../dialogs/party-print/party-print-dialog";
import ReactToPrint from "react-to-print";
import { useOutletContext } from "react-router-dom";

const PARTY_COLUMNS = ["INDEX", "PHOTO", "CONTACT", "ID NO", "PARTY NAME", "OWED AMOUNT", "MAX LOAN DAYS", "Last Vasuli Date", "Ledger Order", "Auto Ledger", "Days Exceded", "PARTY TYPE", "PARTY CODE", "EDIT"];
const PARTY_KEYS = ["index", "photo", "contact", "idNo", "name", "owedAmount", "maxLoanDays", "lastVasuliDate", "ledgerOrder", "autoLedger", "daysExceded", "partyType", "partyCode", "edit"];

// Columns that get a clickable sort arrow in the header
const SORTABLE_KEYS = ["contact", "idNo", "name", "owedAmount", "maxLoanDays", "lastVasuliDate", "ledgerOrder", "autoLedger", "daysExceded", "partyType", "partyCode"];
// Columns where the first click should show the biggest values first
const DESC_FIRST_KEYS = ["owedAmount", "daysExceded"];

const isBlank = (value) => value === null || value === undefined || value === "" || value === "NA";
const isNumeric = (value) => typeof value === "number" || (typeof value === "string" && value.trim() !== "" && isFinite(Number(value)));

// Numbers compare numerically, everything else as text; blanks always go to the bottom
const compareValues = (a, b, direction) => {
  if (isBlank(a) && isBlank(b)) return 0;
  if (isBlank(a)) return 1;
  if (isBlank(b)) return -1;
  const result = isNumeric(a) && isNumeric(b) ? Number(a) - Number(b) : String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
  return direction === "asc" ? result : -result;
};

const PartyMaster = () => {
  const triggerRef = useRef();
  const componentRef = useRef();

  const { snackbarChange } = useOutletContext();
  const [tableData, setTableData] = useState([]);
  const [printTableData, setPrintTableData] = useState([]);
  const [searchText, setSearchText] = useState("");
  const [vyapariOnly, setVyapariOnly] = useState(false);
  const [minDaysExceeded, setMinDaysExceeded] = useState("");
  const [sortBy, setSortBy] = useState(null); // null | { key, direction: "asc" | "desc" }
  const [partyDialog, setPartyDialog] = useState({ open: false, party: null });

  const tableDataFiltered = useMemo(() => {
    const search = searchText.trim().toLowerCase();
    const minDays = minDaysExceeded === "" ? null : Number(minDaysExceeded);
    let rows = tableData.filter((elem) => {
      if ((vyapariOnly || minDays !== null) && elem.partyType !== "1") return false;
      if (minDays !== null && !(typeof elem.daysExceded === "number" && elem.daysExceded >= minDays)) return false;
      if (search && !String(elem.name ?? "").toLowerCase().includes(search)) return false;
      return true;
    });
    if (sortBy) rows = [...rows].sort((a, b) => compareValues(a[sortBy.key], b[sortBy.key], sortBy.direction));
    return rows;
  }, [tableData, searchText, vyapariOnly, minDaysExceeded, sortBy]);

  const fetchItems = async () => {
    try {
      const partiesList = await getPartyGlobal();
      // Compute days exceeded up front so filtering, sorting and printing all see the same value
      const parties = partiesList.responseBody.map((elem) => {
        if (!elem.lastVasuliDate) return { ...elem, daysExceded: "NA" };
        const diffInMs = Math.abs(new Date() - new Date(elem.lastVasuliDate));
        return { ...elem, daysExceded: Math.ceil(diffInMs / (1000 * 60 * 60 * 24)) - elem.maxLoanDays };
      });
      setTableData(parties);
    } catch (error) {
      console.error("Fetch items error:", error);
    }
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const print = () => {
    const dataToPrint = tableData
      .filter((elem) => elem.partyType === "1" && typeof elem.daysExceded === "number" && elem.daysExceded > 0)
      .map((elem) => ({
        name: elem.name,
        contact: elem.contact,
        owedAmount: elem.owedAmount ?? 0,
        daysExceded: elem.daysExceded,
      }))
      .sort((a, b) => b.daysExceded - a.daysExceded);

    setPrintTableData(dataToPrint);
  };

  useEffect(() => {
    if (printTableData.length) triggerRef.current.click();
  }, [printTableData]);

  // Same dialog for add (party = null) and edit (party = the row)
  const openAddDialog = () => setPartyDialog({ open: true, party: null });
  const openEditDialog = (party) => setPartyDialog({ open: true, party });
  // Keep `party` while closing so the title/fields don't flip to "add" during the close animation
  const closePartyDialog = () => setPartyDialog((prev) => ({ ...prev, open: false }));

  // Header click: new column starts in its default direction, same column flips direction
  const handleSort = (key) =>
    setSortBy((prev) => {
      if (prev?.key === key) return { key, direction: prev.direction === "asc" ? "desc" : "asc" };
      return { key, direction: DESC_FIRST_KEYS.includes(key) ? "desc" : "asc" };
    });

  return (
    <>
      <Box p={{ xs: 2, md: 3 }}>
        {/* Header */}
        <Stack direction="row" alignItems="center" justifyContent="space-between" mb={2} gap={2} flexWrap="wrap">
          <Box>
            <Typography variant="h4" component="h1">
              PARTY MASTER
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {tableDataFiltered.length === tableData.length
                ? `${tableData.length} parties`
                : `Showing ${tableDataFiltered.length} of ${tableData.length} parties`}
            </Typography>
          </Box>
          <Button variant="contained" size="large" startIcon={<AddCircleOutline />} onClick={openAddDialog}>
            Add Party
          </Button>
        </Stack>

        {/* Toolbar */}
        <Paper variant="outlined" sx={{ p: 1.5, mb: 2 }}>
          <Stack direction={{ xs: "column", md: "row" }} gap={1.5} alignItems={{ md: "center" }}>
            <TextField
              size="small"
              placeholder="Search party by name"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              sx={{ flex: 1, minWidth: 220 }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Search fontSize="small" />
                  </InputAdornment>
                ),
                endAdornment: searchText ? (
                  <InputAdornment position="end">
                    <IconButton size="small" aria-label="clear search" onClick={() => setSearchText("")}>
                      <Close fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              }}
            />
            <TextField
              size="small"
              type="number"
              label="Days exceeded ≥"
              placeholder="e.g. 30"
              value={minDaysExceeded}
              onChange={(e) => setMinDaysExceeded(e.target.value)}
              sx={{ width: { xs: "100%", md: 170 } }}
              inputProps={{ min: 0 }}
              helperText={minDaysExceeded !== "" ? "Vyapari only" : null}
              FormHelperTextProps={{ sx: { position: "absolute", bottom: -20, m: 0 } }}
              InputProps={{
                endAdornment: minDaysExceeded !== "" ? (
                  <InputAdornment position="end">
                    <IconButton size="small" aria-label="clear days filter" onClick={() => setMinDaysExceeded("")}>
                      <Close fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              }}
            />
            <Stack direction="row" gap={1} flexWrap="wrap">
              <ToggleButton value="vyapari" size="small" color="primary" selected={vyapariOnly} onChange={() => setVyapariOnly((prev) => !prev)}>
                <FilterList fontSize="small" sx={{ mr: 0.5 }} /> Vyapari Only
              </ToggleButton>
              <Button variant="outlined" size="small" startIcon={<Print />} onClick={print}>
                Print Vyapari
              </Button>
              <ReactToPrint trigger={() => <button style={{ display: "none" }} ref={triggerRef}></button>} content={() => componentRef.current} />
            </Stack>
          </Stack>
        </Paper>

        <MasterTable
          columns={PARTY_COLUMNS}
          tableData={tableDataFiltered}
          keyArray={PARTY_KEYS}
          className={styles.sharedTable}
          onEditRow={openEditDialog}
          sortableKeys={SORTABLE_KEYS}
          sortBy={sortBy}
          onSort={handleSort}
        />
      </Box>

      <PartyFormDialog
        open={partyDialog.open}
        party={partyDialog.party}
        onClose={closePartyDialog}
        existingParties={tableData}
        onSaved={fetchItems}
        snackbarChange={snackbarChange}
      />

      <div style={{ display: "none" }}>
        <PartyPrint ref={componentRef} columns={["PARTY NAME", "CONTACT", "OWED AMOUNT", "DAYS EXCEEDED"]} tableData={printTableData} keyArray={["name", "contact", "owedAmount", "daysExceded"]} />
      </div>
    </>
  );
};

export default PartyMaster;
