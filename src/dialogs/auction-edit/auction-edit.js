import React, { useEffect, useState, useRef } from "react";
import { Dialog, DialogActions, DialogContent } from "@mui/material";
import { useForm, Controller } from "react-hook-form";
import { InputAdornment, Button } from "@mui/material";
import TextField from "@mui/material/TextField";
import SearchIcon from "@mui/icons-material/Search";
import Autocomplete from "@mui/material/Autocomplete";
import { getAllPartyList } from "../../gateway/comman-apis";
import { getItem } from "../../gateway/item-master-apis";
import MasterTable from "../../shared/ui/master-table/master-table";
import { editAuction } from "../../gateway/auction-entries-api";
import { getCrateMasterData } from "../../gateway/crateModule/master-api";
import { getCratesByLots } from "../../gateway/crateModule/auction-crate-list-api";
import AlertDialog from "../corformation/conformation";
import { useOutletContext } from "react-router-dom";

import styles from "./auction-edit.module.css";

const newUuid = () =>
  crypto.randomUUID?.() ??
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)
  );

const crateSummary = (crates) => crates.map((c) => `${c.crate_name || `CRATE ${c.crate_id}`} ${c.crate_count}`).join(", ");

// The API returns auction dates as IST wall-clock text with no zone
// ("2026-11-06T00:00:00"). Going through new Date(...).toISOString() turned
// that into UTC (18:30 the day before) and glued that time onto the picked
// date, so every lot stamped before 05:30 IST moved one day forward on each
// edit. Keep it as text: picked date + the original IST time, no zone.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const istTimeOf = (value) => {
  const text = String(value ?? "");
  if (!text.includes("T")) return "00:00:00";
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(text)) {
    const ms = new Date(text).getTime();
    if (!Number.isNaN(ms)) return new Date(ms + IST_OFFSET_MS).toISOString().slice(11, 19);
  }
  return text.split("T")[1] || "00:00:00";
};
const onPickedDate = (pickedDate, original) => `${String(pickedDate).split("T")[0]}T${istTimeOf(original)}`;

const AuctionEdit = (props) => {
  const {
    control,
    getValues,
    formState: { errors },
    reset,
    setValue,
  } = useForm();

  const { snackbarChange, syncComplete } = useOutletContext();

  const [itemsList, setItemsList] = useState([]);
  const [kisanList, setKisanList] = useState([]);
  const [buyItemsArr, setTableData] = useState([]);
  const kisanRef = useRef(null);
  const itemRef = useRef(null);
  const [columns, setColumns] = useState([
    "INDEX",
    "VYAPARINAME",
    "RATE",
    "QUANTITY",
    "BAGS W.",
    "AMOUNT",
    "BAG",
    "CHUNGI",
    "EDIT",
    "DELETE",
  ]);
  const [keyArray, setKeyArray] = useState([
    "index",
    "vyapariName",
    "rate",
    "quantity",
    "bagWiseQuantity",
    "amount",
    "bag",
    "chungi",
    "edit",
    "delete",
  ]);
  const [entriesToDelete, setEntriesToDelete] = useState([]);

  // Crates issued with these lots (lot id -> crate rows); null while loading.
  const [crateTypes, setCrateTypes] = useState([]);
  const [lotCrates, setLotCrates] = useState(null);
  const [crateLoadError, setCrateLoadError] = useState(false);
  // lots removed in this dialog whose crates the admin chose to delete too
  const [deleteCratesOf, setDeleteCratesOf] = useState([]);
  const [pendingDelete, setPendingDelete] = useState(null);
  const crateRequestRef = useRef(0);
  // new lot ids, reused while the edit sent is unchanged so a repeated SAVE is
  // a no-op on the server instead of a second edit
  const lotIdsRef = useRef({ signature: null, ids: {} });

  useEffect(() => {
    initKisanList();
    initItemList();
    getCrateMasterData().then((res) => setCrateTypes(res?.responseBody || []));
  }, []);

  useEffect(() => {
    const selectedItem = itemsList.find((option) => option.name == props.auctionToEdit?.[0]?.itemName);
    setValue("itemName", selectedItem || null);
    const selectedKisan = kisanList.find((option) => option.partyId == props.auctionToEdit?.[0]?.kisanId);
    setValue("kisaan", selectedKisan || null);
    if (props.auctionToEdit?.[0]?.auctionSubmitDate)
      setValue("auctionSubmitDate", props.auctionToEdit?.[0]?.auctionSubmitDate.split("T")[0] || null);
    setTableData([...props.auctionToEdit]);
    let entriesToDeleteTemp = [];
    props.auctionToEdit.forEach((element) => entriesToDeleteTemp.push(element.auctionTransactionId));
    setEntriesToDelete(entriesToDeleteTemp);
    setDeleteCratesOf([]);
    setPendingDelete(null);
    lotIdsRef.current = { signature: null, ids: {} };
    loadLotCrates(entriesToDeleteTemp.filter(Boolean));
  }, [props.auctionToEdit]);

  const loadLotCrates = async (lotIds) => {
    const request = ++crateRequestRef.current;
    setLotCrates(null);
    setCrateLoadError(false);
    if (!lotIds.length) return;
    try {
      const rows = await getCratesByLots(lotIds);
      if (request !== crateRequestRef.current) return; // dialog reopened meanwhile
      const byLot = {};
      rows.forEach((row) => (byLot[row.auction_transaction_id] ||= []).push(row));
      setLotCrates(byLot);
    } catch (error) {
      if (request === crateRequestRef.current) setCrateLoadError(true);
    }
  };

  const cratesOfLot = (lotId) => (lotCrates ? lotCrates[lotId] || [] : undefined);

  const crateEdit = {
    crateTypes,
    defaultCrateId: crateTypes.find((t) => t.is_default)?.id,
    cratesOf: (row) => cratesOfLot(row?.auctionTransactionId),
    loadError: crateLoadError,
  };

  const initKisanList = async () => {
    let kisan_list = await getAllPartyList("KISAN");
    if (kisan_list?.responseBody) setKisanList(kisan_list?.responseBody);
  };

  const initItemList = async () => {
    let item_list = await getItem();
    if (item_list?.responseBody) setItemsList(item_list?.responseBody);
  };

  const editEntry = (index, newObject) => {
    setTableData((prevItems) => {
      const updatedItems = [...prevItems];
      updatedItems[index] = { ...updatedItems[index], ...newObject };
      updatedItems[index].quantity = newObject.quantity;
      updatedItems[index].bagWiseQuantity = newObject?.bagWiseQuantityArray?.join(",");
      updatedItems[index].bagWiseQuantityArray = newObject.bagWiseQuantityArray;
      return updatedItems;
    });
  };

  let throttleUpdateRecord = true;
  const save = async () => {
    throttleUpdateRecord = false;
    setTimeout(() => {
      throttleUpdateRecord = true;
    }, 3000);
    if (props.toggleLoading) props.toggleLoading(true, "UPDATING RECORD...");
    let editObj = {
      deleteAuctionTransactionDto: {
        auctionTransactionIds: entriesToDelete,
      },
      addAuctionDtos: [
        {
          kisanId: getValues()?.kisaan?.partyId,
          itemId: getValues()?.itemName?.itemId,
          bag: null,
          buyItems: [],
          deviceId: buyItemsArr?.[0]?.deviceId,
          auctionDate: onPickedDate(getValues()?.auctionSubmitDate, props.auctionToEdit?.[0]?.auctionSubmitDate),
        },
      ],
    };

    if (buyItemsArr.length == 0) {
      editObj.addAuctionDtos = [];
    } else
      buyItemsArr.forEach((element) => {
        // editObj.deleteAuctionTransactionDto.auctionTransactionIds.push(element.auctionTransactionId);
        editObj.addAuctionDtos[0].buyItems.push({
          // the lot this line re-creates: its crates move to the new lot, or
          // are replaced by `crates` when the admin ticked EDIT CRATES
          replacesAuctionTransactionId: element.auctionTransactionId || undefined,
          vyapariId: element.vyapariId,
          rate: element.rate,
          bags: element.bag,
          chungi: element.chungi,
          quantity: element.quantity,
          bagWiseQuantity: element.bagWiseQuantityArray,
          auctionDate: onPickedDate(getValues().auctionSubmitDate, element.auctionDate),
          ...(element.editCrates ? { crates: element.crates } : {}),
        });
      });
    const remaining = new Set(buyItemsArr.map((element) => element.auctionTransactionId));
    const dropCrates = deleteCratesOf.filter((id) => !remaining.has(id));
    if (dropCrates.length) editObj.deleteCratesOfAuctionTransactionIds = dropCrates;

    // Name each new lot. Same edit as last SAVE -> same ids, so a repeat
    // (double click, retry after a lost response) changes nothing.
    const signature = JSON.stringify(editObj);
    if (lotIdsRef.current.signature !== signature) lotIdsRef.current = { signature, ids: {} };
    const ids = lotIdsRef.current.ids;
    editObj.addAuctionDtos.forEach((auction) =>
      auction.buyItems.forEach((item, index) => {
        const key = item.replacesAuctionTransactionId || `line-${index}`;
        item.auctionTransactionId = ids[key] ||= newUuid();
      })
    );
    const device_id = buyItemsArr[0]?.deviceId == null ? 1 : buyItemsArr[0].deviceId;
    const editRes = await editAuction(editObj, device_id);
    if (editRes) {
      snackbarChange({
        open: true,
        alertType: "success",
        alertMsg: "EDIT SUCCESS",
      });
      props.onClose(true);
    }
    if (props.toggleLoading) props.toggleLoading(false, "");
  };

  const removeEntry = (index) => {
    setTableData((prevItems) => {
      const updatedItems = [...prevItems];
      updatedItems.splice(index, 1);
      return updatedItems;
    });
  };

  // A lot with crates asks whether its crates go too; one without is removed.
  const deleteEntry = (index) => {
    const lotId = buyItemsArr[index]?.auctionTransactionId;
    if (!lotCrates && !crateLoadError && lotId) {
      snackbarChange({ open: true, alertType: "info", alertMsg: "STILL LOADING THIS AUCTION'S CRATES, TRY AGAIN IN A MOMENT" });
      return;
    }
    const crates = cratesOfLot(lotId) || [];
    if (crates.length) setPendingDelete({ index, lotId, crates });
    else removeEntry(index);
  };

  const closeDeletePrompt = (choice) => {
    const pending = pendingDelete;
    setPendingDelete(null);
    if (!pending || choice === false) return;
    if (choice === true) setDeleteCratesOf((ids) => (ids.includes(pending.lotId) ? ids : [...ids, pending.lotId]));
    removeEntry(pending.index);
  };

  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      sx={{
        "& .MuiDialog-paper": {
          width: "90%",
          height: "80%",
          maxWidth: "none", // Prevents the default maxWidth
          borderWidth: "10px",
          borderColor: "black",
        },
      }}
    >
      <DialogContent dividers>
        <div className={styles.row_one}>
          <div>
            <Controller
              name="kisaan"
              control={control}
              rules={{ required: "Enter Kisaan Name" }}
              render={({ field }) => (
                <Autocomplete
                  {...field}
                  value={field.value || null}
                  options={kisanList}
                  // disabled={getValues()?.kisaan?.name && buyItemsArr.length > 0}
                  getOptionLabel={(option) => `${option.idNo} | ${option.name}`}
                  isOptionEqualToValue={(option, value) => option.partyId === value.partyId}
                  renderOption={(props, option) => (
                    <li {...props}>
                      <div style={{ display: "flex", alignItems: "center" }}>
                        <span>
                          <strong>ID:</strong> {option.idNo} | <strong>Name:</strong> {option.name}
                        </span>
                      </div>
                    </li>
                  )}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="KISAAN"
                      // disabled={getValues()?.kisaan?.name && buyItemsArr.length > 0}
                      InputProps={{
                        ...params.InputProps,
                        inputRef: kisanRef, // Attach the ref here
                        startAdornment: (
                          <InputAdornment position="start">
                            <SearchIcon />
                          </InputAdornment>
                        ),
                      }}
                      inputProps={{
                        ...params.inputProps,
                        style: {
                          textTransform: "uppercase", // Ensure uppercase transformation here
                        },
                      }}
                    />
                  )}
                  onChange={(event, value) => {
                    field.onChange(value);
                    // fieldValueChange(event, "kisaan");
                  }}
                  disablePortal
                  id="combo-box-demo"
                />
              )}
            />
            <p className="err-msg">{errors.kisaan?.message}</p>
          </div>
          <div>
            <Controller
              name="itemName"
              control={control}
              rules={{ required: "Enter Item" }}
              render={({ field }) => (
                <Autocomplete
                  {...field}
                  value={field.value || null}
                  options={itemsList}
                  getOptionLabel={(option) => option.name}
                  isOptionEqualToValue={(option, value) => option.itemId === value.itemId}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="ITEM"
                      InputProps={{
                        ...params.InputProps,
                        inputRef: itemRef,
                        style: {
                          textTransform: "uppercase",
                        },
                        startAdornment: (
                          <InputAdornment position="start">
                            <SearchIcon />
                          </InputAdornment>
                        ),
                      }}
                    />
                  )}
                  onChange={(event, value) => {
                    field.onChange(value); // update form state
                  }}
                  disablePortal
                  id="combo-box-demo"
                />
              )}
            />
            <p className="err-msg">{errors.itemName?.message}</p>
          </div>
          <div>
            <Controller
              name="auctionSubmitDate"
              control={control}
              defaultValue=""
              rules={{ required: "Enter Date" }}
              render={({ field, fieldState: { error } }) => (
                <TextField
                  {...field}
                  fullWidth
                  label="DATE"
                  placeholder="DATE"
                  type="date"
                  InputLabelProps={{
                    shrink: true,
                  }}
                  variant="outlined"
                  error={!!error}
                />
              )}
            />
            <p className="err-msg">{errors.auctionSubmitDate?.message}</p>
          </div>
        </div>
        <div className={styles.table}>
          <MasterTable
            columns={columns}
            tableData={buyItemsArr}
            keyArray={keyArray}
            editEntry={editEntry}
            deleteEntry={deleteEntry}
            crateEdit={crateEdit}
          />
        </div>
        <AlertDialog
          open={!!pendingDelete}
          handleClose={closeDeletePrompt}
          confirmMessage={
            pendingDelete
              ? `This lot has ${pendingDelete.crates.reduce((sum, c) => sum + Number(c.crate_count || 0), 0)} crates (${crateSummary(
                  pendingDelete.crates
                )}). Delete its crates too?`
              : ""
          }
          btnText="DELETE LOT + CRATES"
          btnColor="error"
          secondaryBtnText="DELETE LOT ONLY"
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={save} color="success" variant="contained">
          SAVE
        </Button>
        <Button onClick={props.onClose} variant="contained">
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AuctionEdit;
