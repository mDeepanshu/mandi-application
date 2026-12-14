import { useEffect, useState } from "react";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TableSortLabel, Paper } from "@mui/material";
import { Delete, Edit, ArrowForwardIos, ArrowBackIos } from "@mui/icons-material";
import { Button } from "@mui/material";
import PhotoAvatar from "../photo-avatar/photo-avatar";
import { Dialog, DialogActions, DialogContent, DialogTitle, TextField, FormControl, InputLabel, Select, MenuItem, FormControlLabel, Switch } from "@mui/material";
import styles from "./masterTable.module.css";
import Pagination from "@mui/material/Pagination";
import { useForm, Controller } from "react-hook-form";
import { getAllPartyList } from "../../../gateway/comman-apis";
import { dateFormat, dateTimeFormat, crateCountField } from "../../../constants/config";
import { useMediaQuery } from "@mui/material";
import VyapariField from "../../elements/VyapariField";
import LotCrateField, { useLotCrateEdit } from "../../elements/LotCrateField";

function MasterTable(props) {
  const [open, setOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState(-1);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [vyapariList, setVyapariList] = useState([]);
  const [auctionEntryTransactionId, setAuctionEntryTransactionId] = useState({
    auctionId: null,
    count: 0,
  });
  const [columns, setColumns] = useState([]);
  const [tableData, setTableData] = useState([]);
  const [allTableData, setAllTableData] = useState([]);
  const [keyArray, setKeyArray] = useState([]);
  const [fieldDefinitions, setFieldDefinitions] = useState([]);
  const [paginationLength, setPaginationLength] = useState(100);
  const [qty, setQty] = useState([]);
  const [qtyTotal, setQtyTotal] = useState(0);
  const excludeArr = [
    "edit",
    "delete",
    "index",
    "navigation",
    "date",
    "auctionDate",
    "deviceName",
    "bagWiseQuantity",
    "bagWiseQuantityArray",
    "lastVasuliDate",
    "idNo",
    "daysExceded",
    "owedAmount",
    "partyType",
  ];
  const [adjustHeight, setAdjustHeight] = useState("370px");
  const isSmallScreen = useMediaQuery("(max-width:495px)");

  const {
    control,
    formState: { errors },
    setValue,
    trigger,
    getValues,
    watch,
  } = useForm();

  // Auction edit only (props.crateEdit): change the lot's crates with the lot.
  const editingRow = editingIndex >= 0 ? allTableData?.[editingIndex] : null;
  const crate = useLotCrateEdit({ crateEdit: props.crateEdit, editingRow, getValues, watch });
  // A lot with bags is edited bag by bag (the ADD list) only when it has a
  // bag-wise list; otherwise its quantity is one plain value.
  const bagWiseMode = !!editingRow && editingRow.bag != null && editingRow.bagWiseQuantityArray?.length > 0;

  const handleClose = () => setOpen(false);

  const [checkedItems, setCheckedItems] = useState({});
  const [chungiTxn, setChungiTxn] = useState();

  // Reset checked checkboxes when table data changes
  useEffect(() => {
    if (props.customHeight) setAdjustHeight(props.customHeight);
    if (isSmallScreen) setAdjustHeight(`370px`);
    setCheckedItems({});
  }, [props.tableData]);

  const handleCheckboxChange = (id) => {
    setCheckedItems((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  useEffect(() => {
    const sum = qty?.reduce((accumulator, currentValue) => {
      return accumulator + Number(currentValue);
    }, 0);
    setQtyTotal(sum);
  }, [qty]);

  const editFromTable = (index) => {
    // Optional: let the parent open its own edit UI with the clicked row
    if (props.onEditRow) {
      props.onEditRow(allTableData[index], index);
      return;
    }
    if (props.editKisanTable) {
      props.editKisanTable(index);
      return;
    }
    setEditingIndex(index);
    // reopening a row edited earlier in this dialog keeps its crate split
    if (props.crateEdit) crate.reset(allTableData?.[index]);
    if (index != -1) {
      let fields = [];
      for (let int = 0; int < props.keyArray?.length; int++) {
        if (!excludeArr.includes(props.keyArray[int])) {
          if (
            (props.keyArray[int] == "bag" && allTableData?.[index]?.bag == null) ||
            (props.keyArray[int] == "chungi" && allTableData?.[index]?.bag != null)
          ) {
            if (props.keyArray[int] == "chungi" && allTableData?.[index]?.bag != null) setChungiTxn(false);
            else setChungiTxn(true);
            continue;
          }
          else {
            if (props.keyArray[int] == "quantity" && allTableData?.[index]?.bag == null) {
              fields.push({
                name: props.keyArray[int],
                label: "NAG",
                defaultValue: "",
                validation: { required: `${columns[int]} is required` },
              });
            } else if (props.keyArray[int] == "chungi" && props.editParty) {
              // Party-level chungi is a boolean toggle, not a required amount
              fields.push({
                name: props.keyArray[int],
                label: columns[int],
                defaultValue: false,
                validation: {},
              });
            } else {
              fields.push({
                name: props.keyArray[int],
                label: columns[int],
                defaultValue: "",
                validation: { required: `${columns[int]} is required` },
              });
            }
          }
        }
      }
      if (!chungiTxn) setQtyTotal();
      setFieldDefinitions(fields);
    }
  };

  const deleteFromTable = (index) => {
    if (props.deleteEntry) props.deleteEntry(index);
  };

  const getVyapariNames = async () => {
    const allVyapari = await getAllPartyList("VYAPARI");
    if (allVyapari?.responseBody) setVyapariList(allVyapari?.responseBody);
  };

  useEffect(() => {
    if (keyArray.includes("vyapariName")) getVyapariNames();
  }, [keyArray]);

  useEffect(() => {
    setTableData(props.tableData?.slice(0, paginationLength));
    setAllTableData(props.tableData);
    setTotalPages(Math.ceil(props.tableData?.length / paginationLength));
    if (props.keyArray.includes("checkbox")) unCheckAllBoxes();
    setPage(1);
  }, [props.tableData]);

  useEffect(() => {
    setColumns(props.columns);
    setKeyArray(props.keyArray);
  }, [props]);

  useEffect(() => {
    if (editingIndex == -1) return;
    for (let int = 0; int < props.keyArray?.length; int++) {
      if (!excludeArr.includes(props.keyArray[int])) {
        if (keyArray[int] == "vyapariName") {
          const defaultOption = vyapariList.find((option) => option.name == allTableData[editingIndex]?.vyapariName);
          setValue("vyapariName", defaultOption || null);
        } else if (keyArray[int] == "chungi" && props.editParty) {
          setValue("chungi", !!allTableData?.[editingIndex]?.chungi);
        } else if (keyArray[int] == "quantity" && !chungiTxn) {
          const row = allTableData?.[editingIndex];
          if (row?.bag == null) {
            setQty([row?.[keyArray[int]]]);
          } else if (row?.bagWiseQuantityArray?.length) {
            setQty(row.bagWiseQuantityArray);
          } else {
            // Bags but no bag-wise list (HMB never has one): the quantity is a
            // plain value, edited in the box. Leaving the box empty used to
            // save the empty list's total, i.e. quantity 0.
            setQty([]);
            setValue("quantity", row?.quantity);
          }
        } else setValue(keyArray[int], allTableData?.[editingIndex]?.[keyArray[int]]);
      }
    }
    setOpen(true);
  }, [fieldDefinitions]);

  const handleChange = (event, value) => {
    setPage(value);
    setTableData(allTableData.slice((value - 1) * paginationLength, (value - 1) * paginationLength + paginationLength));
    setCheckedItems({});
  };

  const handleSelectChange = (event) => {
    const selectedValue = parseInt(event.target.value, 10);
    setPaginationLength(selectedValue);
    setTotalPages(Math.ceil(props.tableData?.length / selectedValue));
    setPage(1);
    setTableData(props.tableData?.slice(0, selectedValue));
  };

  const updateRecord = async () => {
    if (props.editParty) {
      const editedData = {
        ...allTableData[editingIndex],
        ...getValues(),
      };
      editedData.id = editedData.partyId;

      delete editedData.lastVasuliDate;
      delete editedData.daysExceded;
      delete editedData.idNo;
      delete editedData.partyId;
      delete editedData.owedAmount;

      props.editParty(editedData);
      handleClose();
      return;
    }
    const isValid = await trigger(["partyName", "rate"]);
    if (!isValid) return;
    const crates = crate.result();
    if (crates.error) {
      crate.setError(crates.error);
      return;
    }
    let editedData = getValues();
    let finalEdit;
    if (editedData.vyapariName) {
      editedData.vyapariId = editedData.vyapariName.partyId;
      editedData.vyapariName = editedData.vyapariName.name;
      if (bagWiseMode) {
        editedData.bagWiseQuantityArray = qty;
        editedData.quantity = qtyTotal;
      } else if (editingRow?.bag != null) {
        // no bag-wise list: keep it as it was and take the quantity as typed
        editedData.bagWiseQuantityArray = editingRow.bagWiseQuantityArray || [];
        editedData.quantity = Number(editedData.quantity);
      }
    }
    // delete editedData.vyapariName;
    if (editedData.itemTotal) {
      finalEdit = {
        ...editedData,
        itemTotal: Number(editedData.rate) * Number(editedData.quantity),
      };
    } else {
      finalEdit = {
        ...editedData,
        total: Number(editedData.rate) * Number(editedData.quantity),
      };
    }
    if (crates.edit) finalEdit = { ...finalEdit, ...crates.edit };
    if (props.editEntry) {
      props.editEntry(editingIndex, finalEdit);
    }

    handleClose();
  };

  const auctionEntryChecked = (e, index, auctionId) => {
    props.onSelectEntry(e, index);
    if (!e.target.checked) {
      setAuctionEntryTransactionId((prevState) => ({
        auctionId: auctionId,
        count: prevState.count - 1,
      }));
    } else {
      setAuctionEntryTransactionId((prevState) => ({
        auctionId: auctionId,
        count: prevState.count + 1,
      }));
    }
  };

  const unCheckAllBoxes = () => {
    setAuctionEntryTransactionId({ auctionId: null, count: 0 });
    const checkboxes = document.querySelectorAll('.table_cell input[type="checkbox"]');
    checkboxes?.forEach((checkbox) => {
      checkbox.checked = false;
    });
  };

  const newQty = (event) => {
    event.preventDefault();
    const value = getValues("quantity");
    const rateValue = getValues("rate");
    setQty([...qty, Number(value)]);
    const currentVal = getValues("bag");
    setValue("bag", Number(currentVal) + 1, {
      shouldValidate: true,
      shouldDirty: true,
    });
    setValue("quantity", "", { shouldValidate: false, shouldDirty: true });
  };

  const removeQty = (event, index) => {
    event.preventDefault();
    const newQty = [...qty];
    newQty.splice(index, 1);
    setQty(newQty);
    const currentVal = getValues("bag");
    setValue("bag", Number(currentVal) - 1, {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  return (
    <div>
      <TableContainer component={Paper} className={styles.table}>
        <div className={styles.tableBody} style={{ height: `calc(100vh - ${adjustHeight})` }}>
          <Table stickyHeader aria-label="simple table">
            <TableHead>
              <TableRow>
                {columns.map((row, index) => {
                  // Optional header sorting: parent passes sortableKeys, sortBy ({ key, direction }) and onSort(key),
                  // and is responsible for sorting the tableData it passes in.
                  const colKey = keyArray[index];
                  const sortable = props.onSort && props.sortableKeys?.includes(colKey);
                  const active = sortable && props.sortBy?.key === colKey;
                  return (
                    <TableCell align="left" key={index} sortDirection={active ? props.sortBy.direction : false}>
                      {sortable ? (
                        <TableSortLabel active={active} direction={active ? props.sortBy.direction : "asc"} onClick={() => props.onSort(colKey)}>
                          <b>{row}</b>
                        </TableSortLabel>
                      ) : (
                        <b>{row}</b>
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            </TableHead>
            <TableBody>
              {tableData?.map((rowData, index) => (
                <TableRow key={index} className="table_cell">
                  {keyArray?.map((key, i) => (
                    <TableCell key={i} align="left" sx={{ padding: "4px 8px", lineHeight: "1.2rem" }}>
                      {(() => {
                        switch (key) {
                          case "edit":
                            return (
                              <Button onClick={() => editFromTable((page - 1) * paginationLength + index)}>
                                <Edit />
                              </Button>
                            );
                          case "delete":
                            return (
                              <Button onClick={() => deleteFromTable((page - 1) * paginationLength + index)}>
                                <Delete />
                              </Button>
                            );
                          case "grant":
                            return (
                              <Button
                                disabled={rowData?.status === `APPROVED`}
                                sx={{ borderRadius: "15px" }}
                                onClick={() => props.changeStatus(`APPROVED`, rowData?.id)}
                                className={styles.deviceControlBtn}
                                variant="contained"
                                color="success"
                              >
                                GRANT
                              </Button>
                            );
                          case "revoke":
                            return (
                              <Button
                                disabled={rowData?.status === `REJECTED`}
                                sx={{ borderRadius: "15px" }}
                                onClick={() => props.changeStatus(`REJECTED`, rowData?.id)}
                                className={styles.deviceControlBtn}
                                variant="contained"
                                color="error"
                              >
                                REJECT
                              </Button>
                            );
                          case "photo":
                            // Party avatar, click to enlarge; lazy so only rows on screen download a photo, initials when there's none
                            return <PhotoAvatar src={rowData.photoUrl} name={rowData.name} lazy />;
                          case "index":
                            return (page - 1) * paginationLength + index + 1;
                          case "checkbox":
                            return (
                              <input
                                type="checkbox"
                                checked={props.checkedEntries[(page - 1) * paginationLength + index]}
                                key={(page - 1) * paginationLength + index}
                                onChange={(e) => auctionEntryChecked(e, (page - 1) * paginationLength + index, rowData?.auctionId)}
                                disabled={rowData?.auctionId != auctionEntryTransactionId.auctionId && auctionEntryTransactionId.count > 0}
                              />
                            );
                          case "date":
                            if (rowData[key] === "TOTAL") {
                              return <b>TOTAL</b>;
                            } else if (!rowData[key]) {
                              return ""; // or return null; if you want nothing to render
                            } else {
                              return new Date(rowData[key] + "Z").toLocaleString("en-IN", dateFormat);
                            }
                          case "auctionDate":
                            return rowData[key] === "TOTAL" ? (
                              <b>TOTAL</b>
                            ) : (
                              new Date(rowData[key] + "Z").toLocaleString("en-IN", dateTimeFormat)
                            );
                          case "navigation":
                            return (
                              <>
                                <Button>
                                  <ArrowBackIos />
                                </Button>
                                <Button>
                                  <ArrowForwardIos />
                                </Button>
                              </>
                            );
                          case "chungi":
                            // Party Master (party-level chungi is a boolean); it edits via onEditRow now
                            return props.editParty || props.onEditRow ? (rowData[key] ? "YES" : "NO") : rowData[key];
                          case "daysExceded":
                            return (
                              <div className={`${styles.myClass} ${rowData[key] > 0 ? styles.daysExceded : styles.daysNotExceded}`}>
                                {rowData[key]}
                              </div>
                            );
                          case "itemNameWithCheckbox":
                            return rowData.itemName ? (
                              <>
                                <input type="checkbox" checked={!!checkedItems[index]} onChange={() => handleCheckboxChange(index)} />{" "}
                                {rowData.itemName}
                              </>
                            ) : (
                              ""
                            );
                          default:
                            return rowData.date === "TOTAL" ? <b>{rowData[key]}</b> : rowData[key];
                        }
                      })()}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className={styles.paninator}>
          <select value={paginationLength} onChange={handleSelectChange} id="paginationLengthSelect" className={styles.selectLength}>
            <option value="10">10</option>
            <option value="20">20</option>
            <option value="50">50</option>
            <option value="100">100</option>
          </select>
          <Pagination count={totalPages} page={page} onChange={handleChange} />
        </div>
      </TableContainer>
      <div>
        <Dialog open={open} onClose={handleClose} disableEscapeKeyDown={crate.dialogOpen}>
          <DialogTitle>EDIT DATA</DialogTitle>
          <DialogContent>
            <div className={styles.editForm}>
              {fieldDefinitions.map((fieldDef) => {
                if (fieldDef.name === "vyapariName")
                  return <VyapariField name="vyapariName" control={control} errors={errors} size="small" />;
                else if (fieldDef.name === "kisanType") {
                  return (
                    <Controller
                      name="kisanType"
                      control={control}
                      rules={{ required: "TYPE" }}
                      render={({ field }) => (
                        <FormControl
                          fullWidth
                          variant="outlined"
                          error={!!errors.kisanType}
                          sx={{ mb: 2.5 }}
                        >
                          <InputLabel id="party-type-label">TYPE</InputLabel>
                          <Select
                            {...field}
                            label="TYPE"
                            size="small"
                            value={field.value || ""}
                          >
                            <MenuItem value="A">BPL</MenuItem>
                            <MenuItem value="B">Kisan Bill</MenuItem>
                            <MenuItem value="C">Aalo</MenuItem>
                            <MenuItem value="D">Local Bill</MenuItem>
                          </Select>
                        </FormControl>
                      )}
                    />
                  );
                }
                else if (fieldDef.name === "chungi" && props.editParty) {
                  return (
                    <Controller
                      key={fieldDef.name}
                      name="chungi"
                      control={control}
                      render={({ field }) => (
                        <FormControlLabel
                          sx={{ mb: 2.5, display: "block" }}
                          label="CHUNGI"
                          control={
                            <Switch
                              checked={!!field.value}
                              onChange={(event) => field.onChange(event.target.checked)}
                            />
                          }
                        />
                      )}
                    />
                  );
                }
                else if (crate.editable && fieldDef.name === crateCountField) {
                  return <LotCrateField key={fieldDef.name} crate={crate} fieldDef={fieldDef} control={control} />;
                }
                else {
                  return (
                    <>
                      <Controller
                        key={fieldDef.name}
                        name={fieldDef.name}
                        control={control}
                        defaultValue={fieldDef.defaultValue}
                        rules={fieldDef.validation}
                        render={({ field }) => (
                          <TextField
                            {...field}
                            label={fieldDef.label}
                            // type="number"
                            variant="outlined"
                            sx={{ mb: 3 }}
                            InputLabelProps={{
                              shrink: true,
                            }}
                            fullWidth
                            // error={!!errors[fieldDef.name]}
                            // helperText={
                            //   errors[fieldDef.name]
                            //     ? errors[fieldDef.name].message
                            //     : ""
                            // }
                            size="small"
                          />
                        )}
                      />
                      {fieldDef.name === "quantity" && !chungiTxn && bagWiseMode && (
                        <div
                          style={{
                            display: "flex",
                            width: "100%",
                            // marginTop: -20,
                          }}
                        >
                          <div className={styles.quantitylist}>
                            <ul className={styles.horizontallist}>
                              {qty?.map((item, index) => (
                                <li key={index}>
                                  {item}
                                  <button className={styles.qtybtn} onClick={(event) => removeQty(event, index)}>
                                    x
                                  </button>
                                </li>
                              ))}
                            </ul>
                            <div className={styles.qtytotal}>{qtyTotal}</div>
                          </div>
                          <button className={styles.addqtybtn} onClick={newQty}>
                            ADD{" "}
                          </button>
                        </div>
                      )}
                    </>
                  );
                }
              })}
            </div>
          </DialogContent>
          <DialogActions>
            <Button onClick={updateRecord} color="success" variant="contained">
              Save
            </Button>
            <Button onClick={handleClose} variant="contained">
              Cancel
            </Button>
          </DialogActions>
        </Dialog>
      </div>
    </div>
  );
}

export default MasterTable;
