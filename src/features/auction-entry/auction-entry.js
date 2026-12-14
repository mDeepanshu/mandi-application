import React, { useEffect, useState, useRef } from "react";
import { useForm, Controller } from "react-hook-form";
import { TextField, Button, InputAdornment } from "@mui/material";
import { getAuctionEntriesList, getActiveDevices } from "../../gateway/auction-entries-api";
import MasterTable from "../../shared/ui/master-table/master-table";
import ReactToPrint from "react-to-print";
import styles from "./auction-entries.module.css";
import Autocomplete from "@mui/material/Autocomplete";
import AuctionEdit from "../../dialogs/auction-edit/auction-edit";
import AuctionPrint from "../../dialogs/auction-print/auction-print";
import SearchIcon from "@mui/icons-material/Search";
import { useOutletContext } from "react-router-dom";

// The rows a search shows. by "idx": the entry with that index in the day's
// list; by "text": vyapari, kisan or item name containing the text.
const filterRows = (rows, { by, value }) => {
  if (!value) return rows;
  if (by === "idx") return rows[value - 1] ? [rows[value - 1]] : [];
  const search = value.toLowerCase();
  return rows.filter(
    (elem) =>
      elem?.vyapariName?.toLowerCase().includes(search) ||
      elem?.kisanName?.toLowerCase().includes(search) ||
      elem?.itemName?.toLowerCase().includes(search)
  );
};

function AuctionEntries() {
  const triggerRef = useRef();
  const componentRef = useRef();
  const [tableData, setTableData] = useState([]);
  const { changeLoading } = useOutletContext();
  const [tableDataFiltered, setTableDataFiltered] = useState([]);
  // The search typed last (either box), re-applied when the list is fetched
  // again, e.g. after an edit is saved, so the rows match the search shown.
  const searchRef = useRef({ by: "text", value: "" });
  const [auctionEntriesColumns, setAuctionEntriesColumns] = useState([
    "",
    "IDX",
    "ID",
    "KISANNAME",
    "ITEMNAME",
    "VYAPARINAME",
    "RATE",
    "QUANTITY",
    "BAGS W.",
    "CHUNGI",
    "AMOUNT",
    "BAG",
    "DATE",
  ]);
  const [keyArray, setKeyArray] = useState([
    "checkbox",
    "entryIdx",
    "vyapariIdNo",
    "kisanName",
    "itemName",
    "vyapariName",
    "rate",
    "quantity",
    "bagWiseQuantity",
    "chungi",
    "amount",
    "bag",
    "auctionDate",
  ]);
  const [tabletList, setTabletList] = useState([]);
  const currentDate = new Date().toISOString().split("T")[0]; // Get current date in 'YYYY-MM-DD' format
  const [selectedTablet, setSelectedTablet] = useState(null);
  const [showAuctionEdit, setShowAuctionEdit] = useState(false);
  const [auctionToEdit, setAuctionToEdit] = useState([]);
  const [total, setTotal] = useState([]);
  const [checkedEntries, setCheckedEntries] = useState([]);
  const [auctionEntriesColumnsPrint, setAuctionEntriesColumnsPrint] = useState([
    "KISAN",
    "ITEM",
    "VYAPARI",
    "RATE",
    "Q",
    "B.W.",
    "C",
    "T",
    "BAG",
    "DATE",
  ]);
  const [keyArrayPrint, setKeyArrayPrint] = useState([
    "kisanName",
    "itemName",
    "vyapariName",
    "rate",
    "quantity",
    "bagWiseQuantity",
    "chungi",
    "amount",
    "bag",
    "auctionDate",
  ]);

  const [itemTotals, setItemTotals] = useState([]);

  const {
    control,
    formState: { errors },
    getValues,
    trigger,
  } = useForm({
    defaultValues: {
      fromDate: currentDate,
    },
  });

  const fetch_auctionEntriesList = async () => {
    const isValid = await trigger(); // Validates all fields
    if (isValid) {
      getAuctionEntries();
    } else {
      console.log("Validation failed");
    }
  };

  const getAuctionEntries = async () => {
    const { fromDate } = getValues();
    let deviceId = selectedTablet ? selectedTablet.id : ``;

    const vasuliList = await getAuctionEntriesList(fromDate, fromDate, deviceId);
    if (vasuliList) {
      const responseBody = vasuliList.responseBody;
      const isNewFormat = !Array.isArray(responseBody) && responseBody?.auctionTransactions;

      const transactions = isNewFormat ? responseBody.auctionTransactions : responseBody;

      transactions.forEach((obj, index) => {
        obj.entryIdx = index + 1;
      });

      const itemWiseTotals = isNewFormat
        ? responseBody.itemTotals.map((item) => ({ name: item.name, quantity: item.quantity, bag: item.bags ?? 0 }))
        : getItemWiseQuantity(transactions);
      setItemTotals(itemWiseTotals);

      const filtered = filterRows(transactions, searchRef.current);
      setTableData(transactions);
      setTableDataFiltered(filtered);
      setCheckedEntries(Array(filtered.length).fill(false));
      let total = 0;
      transactions.forEach((element) => {
        total += element.amount;
      });
      setTotal(total);
    }
  };

  const printLedger = () => {
    triggerRef.current.click();
  };

  const getDevicelist = async () => {
    const decivelist = await getActiveDevices();
    setTabletList(decivelist?.responseBody);
  };

  useEffect(() => {
    getDevicelist();
  }, []);

  useEffect(() => {
    if (tableDataFiltered && tableDataFiltered.length > 0) setCheckedEntries(Array(tableDataFiltered?.length).fill(false));
  }, [tableDataFiltered]);

  const edit = () => {
    let arr = [];
    for (let i = 0; i < checkedEntries.length; i++) if (checkedEntries[i]) arr.push(tableDataFiltered[i]);

    setAuctionToEdit(arr);
    setShowAuctionEdit(true);
  };

  const onSelectEntry = (e, i) => {
    // if (e.target.checked) auctionToEditIndex.push(i);
    // else auctionToEditIndex = auctionToEditIndex.filter(item => item !== i);

    setCheckedEntries((prevArray) => {
      const updatedArray = [...prevArray];
      updatedArray[i] = e.target.checked;
      return updatedArray;
    });
  };

  const handleToClose = (refreshTable) => {
    if (refreshTable) getAuctionEntries();
    setShowAuctionEdit(false);
  };

  const find = (event) => {
    searchRef.current = { by: "text", value: event.target.value };
    setTableDataFiltered(filterRows(tableData || [], searchRef.current));
  };

  const findById = (event) => {
    searchRef.current = { by: "idx", value: event.target.value };
    setTableDataFiltered(filterRows(tableData || [], searchRef.current));
  };

  const getItemWiseQuantity = (data) => {
    const resultMap = {};

    data.forEach((item) => {
      const name = item.itemName;

      if (!resultMap[name]) {
        resultMap[name] = { quantity: 0, bag: 0 };
      }

      resultMap[name].quantity += item.quantity;
      resultMap[name].bag += item.bag || 0;
    });

    return Object.keys(resultMap).map((key) => ({
      name: key,
      quantity: resultMap[key].quantity,
      bag: resultMap[key].bag,
    }));
  };

  return (
    <>
      <div className={styles.container}>
        <div className={styles.headerComponent}>
          <div className={styles.left}>
            <h1>AUCTION ENTRIES</h1>
            <form onSubmit={(e) => e.preventDefault()}>
              {/* <div className={styles.row_two}> */}
              <div className={styles.dateFields}>
                <div className={styles.date}>
                  <Controller
                    name="fromDate"
                    control={control}
                    rules={{ required: "Enter From Date" }}
                    defaultValue=""
                    render={({ field }) => <TextField {...field} label="FROM DATE" variant="outlined" type="date" />}
                  />
                  <p className="error">{errors.fromDate?.message}</p>
                </div>
                <Autocomplete
                  disablePortal
                  options={tabletList}
                  getOptionLabel={(option) => option.name} // Display the "name" property
                  sx={{ width: 300 }}
                  value={selectedTablet}
                  onChange={(event, newValue) => setSelectedTablet(newValue)}
                  renderInput={(params) => <TextField {...params} label="TABLET" />}
                />
                <h2 className={styles.auctionTotal}>
                  <b>TOTAL:{Number(total).toFixed(0)}</b>
                </h2>
              </div>
              {/* </div> */}
              <div className={styles.btns}>
                <Button variant="contained" color="success" type="button" onClick={() => fetch_auctionEntriesList()}>
                  FETCH
                </Button>
                &nbsp;
                <Button variant="contained" color="secondary" type="button" onClick={() => edit()}>
                  EDIT
                </Button>
                &nbsp;
                <Button variant="contained" color="success" type="button" onClick={printLedger} className={styles.print_btn}>
                  PRINT
                </Button>
                <ReactToPrint
                  trigger={() => <button style={{ display: "none" }} ref={triggerRef}></button>}
                  content={() => componentRef.current}
                />
              </div>
            </form>
            <div style={{ display: "flex" }}>
              <div className={styles.search}>
                <TextField
                  fullWidth
                  type="number"
                  size="small"
                  label="SEARCH BY IDX"
                  variant="outlined"
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon />
                      </InputAdornment>
                    ),
                  }}
                  onChange={findById}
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
                  onChange={find}
                />
              </div>
            </div>
          </div>
          <div className={styles.right}>
            <div className={styles.summaryCard}>
              {itemTotals && itemTotals.length > 0 ? (
                <table className={styles.summaryTable}>
                  <thead>
                    <tr>
                      <th>ITEM</th>
                      <th>QUANTITY</th>
                      <th>BAG</th>
                    </tr>
                  </thead>
                  <tbody>
                    {itemTotals.map((item, index) => (
                      <tr key={index}>
                        <td>{item.name}</td>
                        <td>{item.quantity}</td>
                        <td>{item.bag}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className={styles.noData}>No item totals available</p>
              )}
            </div>
          </div>
        </div>
        <div>
          <MasterTable
            columns={auctionEntriesColumns}
            tableData={tableDataFiltered}
            keyArray={keyArray}
            onSelectEntry={(e, i) => onSelectEntry(e, i)}
            checkedEntries={checkedEntries}
          />
        </div>
      </div>
      <div style={{ display: "none" }}>
        <AuctionPrint ref={componentRef} tableData={tableDataFiltered} keyArray={keyArrayPrint} columns={auctionEntriesColumnsPrint} />
      </div>
      <div>
        {/* {showAuctionEdit && <AuctionEdit/>} */}
        <AuctionEdit open={showAuctionEdit} onClose={(refreshTable) => handleToClose(refreshTable)} auctionToEdit={auctionToEdit} toggleLoading={changeLoading} />
      </div>
    </>
  );
}

export default AuctionEntries;
