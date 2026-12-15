import axiosHttp from "../../interceptors/lambda-interceptor";

export const getCrateSummaryByDate = async (date) => {
    try {
        const response = await axiosHttp.get(`/crate/summary?p_date=${date}`, {
            snackbar: { showOnError: true, errorMsg: "Failed to fetch crate summary" },
        });
        return response.data;
    } catch (error) {
        console.error("Error fetching crate summary:", error);
        throw error;
    }
};

/**
 * PUT /crate/entry  { id, vyapariId?, crates: [ { crate_id, count }, ... ] }
 * Replaces ONE entry (entries[].id from GET /crate/summary) with the lines
 * given: the first keeps the entry's id, each further line becomes a new entry
 * at the same time. No other entry is touched.
 * vyapariId: who has these crates from now on (left out: no change). Only the
 * crates move; the lot's bill stays with its vyapari.
 */
export const updateCrateEntry = async (payload) => {
    try {
        const response = await axiosHttp.put(`/crate/entry`, payload, {
            snackbar: { showOnSuccess: true, successMsg: "Crate entry updated", showOnError: true, errorMsg: "Failed to update crate entry" },
        });
        return response.data;
    } catch (error) {
        console.error("Error updating crate entry:", error);
        throw error;
    }
};

// Sets the vyapari's manual day total per crate type: replaces ALL manual
// entries of each type sent with one row. Not for editing a single entry.
export const updateCrateSummary = async (payload) => {
    try {
        const response = await axiosHttp.put(`/crate/summary`, payload, {
            snackbar: { showOnSuccess: true, successMsg: "Crate summary updated", showOnError: true, errorMsg: "Failed to update crate summary" },
        });
        return response.data;
    } catch (error) {
        console.error("Error updating crate summary:", error);
        throw error;
    }
};