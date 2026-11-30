import React, { useEffect, useState, useRef } from 'react';
import Snackbar from '@mui/material/Snackbar';
import Alert from '@mui/material/Alert';


function SnackbarGlobal({snackbarData}) {

    const [alertData, setAlertData] = useState({
        open: false,
        alertType: "",
        alertMsg: ""
    });

    // Bumped per message so the Snackbar remounts and restarts its 4s timer; otherwise a message
    // that arrives while an older one is showing gets hidden by the older message's timer.
    const [messageKey, setMessageKey] = useState(0);

    useEffect(()=>{
        if (snackbarData) {
            setAlertData(snackbarData);
            setMessageKey((key) => key + 1);
        }
    },[snackbarData])

    const handleClose = (event, reason) => {
        if (reason === 'clickaway') {
          return;
        }
        setAlertData({
          open: false,
          alertType: "",
          alertMsg: ""
        });
      };

    return (
        <div>
            <Snackbar
                key={messageKey}
                open={alertData.open}
                autoHideDuration={4000}
                anchorOrigin={{ vertical: "top", horizontal: "right" }} // Change position
                onClose={handleClose}
            >
                <Alert
                    onClose={handleClose}
                    severity={alertData.alertType}
                    variant="filled"
                    sx={{ width: '100%' }}
                >
                    {alertData.alertMsg}
                </Alert>
            </Snackbar>
        </div>
    );

}

export default SnackbarGlobal;