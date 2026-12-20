import React, { useEffect, useState, useRef } from "react";
import { Grid } from "@mui/material";
import { useForm, Controller } from "react-hook-form";
import {
  TextField,
  Button,
  InputAdornment,
  Checkbox,
  FormControlLabel,
} from "@mui/material";
import ReactToPrint from "react-to-print";
import SearchIcon from "@mui/icons-material/Search";
import { getVyapariVasuliSheet } from "../../gateway/vyapari-vasuli-sheet-apis";
import MasterTable from "../../shared/ui/master-table/master-table";
import VyapariVasuliPrint from "../../dialogs/vyapari-vasuli-print/vyapari-vasuli-print";

import styles from "./vyapari-vasuli-sheet.module.css";

function VyapariVasuliSheet() {
  const componentRef = useRef();
  const triggerRef = useRef();
  const currentDate = new Date().toISOString().split("T")[0]; // Get current date in 'YYYY-MM-DD' format

  const [tableData, setTableData] = useState([]);
  const [idQuery, setIdQuery] = useState("");
  const [nameQuery, setNameQuery] = useState("");
  // Show (and print) only vyaparis with a bill or a payment on the fetched day.
  const [onlyWithTxn, setOnlyWithTxn] = useState(false);
  const [ledgerColumns, setledgerColumns] = useState([
    "ID",
    "PARTY NAME",
    "OPENING AMOUNT",
    "DAY BILL",
    "TTL",
    "CLOSING AMOUNT",
  ]);
  const [keyArray, setKeyArray] = useState([
    "vyapariIdNo",
    "partyName",
    "openingAmount",
    "dayBill",
    "ttl",
    "closingAmount",
  ]);
  const [totals, setTotals] = useState({
    openingAmountSum: 0,
    closingAmountSum: 0,
    daybill: 0,
  });

  const {
    register,
    formState: { errors },
    getValues,
  } = useForm();

  const fetch_vasuli_sheet = async (data) => {
    const { fromDate, toDate } = data;
    getLedgerData(fromDate, toDate);
  };

  const getLedgerData = async (fromDate, toDate = null) => {
    let data;
    if (toDate) {
      data = {
        startDate: fromDate,
        endDate: toDate,
      };
    } else data = { startDate: fromDate };

    const ledger = await getVyapariVasuliSheet(data);
    let dayBillTotal = 0;
    ledger?.responseBody?.vasuliList?.forEach((element) => {
      const rawDayBill = Array.isArray(element.dayBill)
        ? element.dayBill
        : (element.dayBill ?? "").split(",");
      const dayBillArr = rawDayBill
        .filter((v) => v !== "" && v !== null && v !== undefined)
        .map(Number);
      let total = dayBillArr.reduce((sum, num) => sum + num, 0);
      element.ttl = total;
      element.dayBill = dayBillArr.length ? dayBillArr.join(",") : "0";
      // a bill on the day, or a payment (closing moves without a bill)
      element.hasDayTxn =
        dayBillArr.length > 0 ||
        Number(element.openingAmount || 0) !==
          Number(element.closingAmount || 0);
      dayBillTotal += total;
    });
    setTotals({
      openingAmountSum: ledger?.responseBody?.openingAmountSum,
      daybill: dayBillTotal,
      closingAmountSum: ledger?.responseBody?.closingAmountSum,
    });
    if (ledger) {
      setTableData(ledger?.responseBody?.vasuliList ?? []);
    }
  };

  useEffect(() => {
    const init = async () => {
      const date = new Date();
      const formattedDate = date.toISOString().slice(0, 10);
      getLedgerData(formattedDate);
    };

    init();
  }, []);

  const printLedger = () => {
    triggerRef.current.click();
  };

  const txnRows = onlyWithTxn
    ? tableData.filter((elem) => elem?.hasDayTxn)
    : tableData;

  const tableDataFiltered = txnRows.filter((elem) => {
    const matchesId =
      !idQuery || elem?.vyapariIdNo?.toString().includes(idQuery);
    const matchesName =
      !nameQuery ||
      elem?.partyName?.toLowerCase().includes(nameQuery.toLowerCase());
    return matchesId && matchesName;
  });

  // Print follows the toggle (not the searches); its totals follow its rows.
  const printTotals = txnRows.reduce(
    (acc, r) => ({
      openingAmountSum: acc.openingAmountSum + (Number(r.openingAmount) || 0),
      daybill: acc.daybill + (Number(r.ttl) || 0),
      closingAmountSum: acc.closingAmountSum + (Number(r.closingAmount) || 0),
    }),
    { openingAmountSum: 0, daybill: 0, closingAmountSum: 0 }
  );

  return (
    <>
      <h1 className={styles.heading}>VASULI SHEET</h1>
      <div className={styles.container}>
        <form
          className={styles.dateFields}
          onSubmit={(e) => e.preventDefault()}
        >
          <div className={styles.date}>
            <TextField
              defaultValue={currentDate}
              size="small"
              type="date"
              {...register("fromDate", { required: "Date is required" })}
            />
            <br />
            {errors.fromDate && (
              <span className="error">{errors.fromDate.message}</span>
            )}
          </div>
          <div>
            <Button
              variant="contained"
              color="success"
              type="button"
              onClick={() => fetch_vasuli_sheet(getValues())}
            >
              Fetch
            </Button>
            &nbsp;
            <Button
              variant="contained"
              color="success"
              type="button"
              onClick={() => printLedger()}
              className={styles.print_btn}
            >
              PRINT
            </Button>
            <ReactToPrint
              trigger={() => (
                <button style={{ display: "none" }} ref={triggerRef}></button>
              )}
              content={() => componentRef.current}
            />
          </div>
        </form>
        <div className={styles.totals}>
          <div>
            <span className={styles.fulllabel}>OPENING TOTAL: </span>
            <span className={styles.shortlabel}>OPN: </span>
            <span>{totals.openingAmountSum}</span>
          </div>
          <div>
            <span className={styles.fulllabel}>DAY TOTAL: </span>
            <span className={styles.shortlabel}>DAY: </span>
            <span>{totals.daybill}</span>
          </div>
          <div>
            <span className={styles.fulllabel}>CLOSING TOTAL: </span>
            <span className={styles.shortlabel}>CLS: </span>
            <span>{totals.closingAmountSum}</span>
          </div>
        </div>
        <div style={{display:"flex"}}>
          <div className={styles.search}>
            <TextField
              fullWidth
              type="number"
              size="small"
              label="SEARCH BY ID"
              variant="outlined"
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              }}
              value={idQuery}
              onChange={(e) => setIdQuery(e.target.value)}
            />
          </div>
          <div className={styles.search}>
            <TextField
              fullWidth
              type="text"
              size="small"
              label="SEARCH"
              variant="outlined"
              inputProps={{
                style: {
                  textTransform: "uppercase", // Ensure the input content is transformed
                },
              }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              }}
              value={nameQuery}
              onChange={(e) => setNameQuery(e.target.value)}
            />
          </div>
          <FormControlLabel
            control={
              <Checkbox
                size="small"
                checked={onlyWithTxn}
                onChange={(e) => setOnlyWithTxn(e.target.checked)}
              />
            }
            label="Only with day's transactions"
          />
        </div>
        <MasterTable
          columns={ledgerColumns}
          tableData={tableDataFiltered}
          keyArray={keyArray}
        />
      </div>
      <div style={{ display: "none" }}>
        <VyapariVasuliPrint
          ref={componentRef}
          tableData={txnRows}
          formData={{ ...getValues(), ...(onlyWithTxn ? printTotals : totals) }}
        />
      </div>
    </>
  );
}

export default VyapariVasuliSheet;
