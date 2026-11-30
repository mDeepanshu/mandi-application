import axiosHttp from "../interceptors/error-handling-interceptor";

export const addPartyGlobal = async (data) => {
    try {
        const response = await axiosHttp.post('/party', data);
        return response.data;
    } catch (error) {
        console.error('Error posting data:', error);
        console.error('Not Throwing Error');

    }
};

export const editPartyGlobal = async (data) => {
    try {
        const response = await axiosHttp.patch('/party', data);
        return response.data;
    } catch (error) {
        console.error('Error posting data:', error);
        console.error('Not Throwing Error');

    }
};

// PUT /party/photo — image is base64 JPEG (no "data:" prefix), already compressed by compressImage()
export const uploadPartyPhoto = async (partyId, image) => {
    try {
        const response = await axiosHttp.put('/party/photo', { partyId, image });
        return response.data;
    } catch (error) {
        console.error('Error uploading party photo:', error);
    }
};

// DELETE /party/photo — removing a photo that isn't there still succeeds
export const deletePartyPhoto = async (partyId) => {
    try {
        const response = await axiosHttp.delete('/party/photo', { params: { partyId } });
        return response.data;
    } catch (error) {
        console.error('Error deleting party photo:', error);
    }
};

export const getPartyGlobal = async () => {
    try {
        const response = await axiosHttp.get('party/listAllParties');
        return response.data;
    } catch (error) {
        console.error('Error posting data:', error);
    }
};