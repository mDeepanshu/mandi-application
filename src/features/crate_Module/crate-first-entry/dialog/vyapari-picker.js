import React, { useState } from "react";
import { Autocomplete, TextField, InputAdornment } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";

const MAX_MATCHES = 10;

const labelOf = (party) =>
  [party.idNo, party.name].filter((part) => part != null && part !== "").join(" | ");

// Vyaparis matching the typed ID or name, best match first: that exact ID, then
// IDs and then names starting with it. Enter takes the first one.
const findVyaparis = (vyaparis, typed) => {
  const query = typed.toLowerCase();
  if (!query) return [];
  const rank = (party) => {
    const idNo = String(party.idNo ?? "");
    const name = String(party.name ?? "").toLowerCase();
    if (idNo === query) return 0;
    if (idNo.startsWith(query)) return 1;
    if (name.startsWith(query)) return 2;
    return idNo.includes(query) || name.includes(query) ? 3 : 4;
  };
  return vyaparis
    .map((party) => ({ party, rank: rank(party) }))
    .filter((match) => match.rank < 4)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, MAX_MATCHES)
    .map((match) => match.party);
};

/**
 * Who has an entry's crates (Crate First Entry's edit dialog). Only Enter or a
 * click on a match picks a vyapari; typing over the picked one un-picks it, so
 * a half-typed name never counts as the old vyapari. Enter on a picked vyapari
 * reports it again, for the parent to move on.
 */
const VyapariPicker = ({ vyaparis, value, onChange, inputRef, error = false }) => {
  // What is being typed; "" while the box shows the picked vyapari. Matches are
  // offered only for typed text: a click on the box lists nothing, so Enter
  // can't pick a vyapari nobody asked for.
  const [typed, setTyped] = useState("");

  return (
    <Autocomplete
      options={vyaparis}
      value={value}
      onChange={(event, party) => onChange(party)}
      onInputChange={(event, text, reason) => {
        setTyped(reason === "input" ? text.trim() : "");
        if (reason === "input" && value) onChange(null);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || !value) return;
        event.preventDefault();
        event.defaultMuiPrevented = true;
        onChange(value);
      }}
      getOptionLabel={labelOf}
      getOptionKey={(party) => party.partyId}
      filterOptions={(options) => findVyaparis(options, typed)}
      isOptionEqualToValue={(option, val) => option.partyId === val.partyId}
      noOptionsText={typed ? "No vyapari found" : "Type a vyapari name or ID"}
      autoHighlight
      forcePopupIcon={false}
      // Otherwise un-picking mid-typing would also wipe the typed text.
      clearOnBlur={false}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Vyapari"
          placeholder="Vyapari name or ID"
          error={error}
          size="small"
          inputRef={inputRef}
          InputLabelProps={{ shrink: true }}
          InputProps={{
            ...params.InputProps,
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon />
              </InputAdornment>
            ),
          }}
        />
      )}
    />
  );
};

export default VyapariPicker;
