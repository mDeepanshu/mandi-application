const config = {
  // apiBaseUrl: 'http://52.66.145.64:8080/mandi-dev/',
  apiBaseUrl: process.env.REACT_APP_API_URL,
  lambdaApiBaseUrl: process.env.REACT_APP_LAMBDA_API_URL,
  // Push-notification server (mandi-vyapari-lambda). Must be the same deployment the Vyapari app
  // subscribes to, because each deployment has its own subscriptions database.
  pushNotificationApiUrl: "https://5txvte0v46.execute-api.ap-southeast-1.amazonaws.com/dev",
};

// Which client this build is for: the HMB crate app sets REACT_APP_MANDI_CLIENT=hmb
// (branch crate-hmb); unset means HIS.
export const isHmbBuild = (process.env.REACT_APP_MANDI_CLIENT || "").toLowerCase() === "hmb";

// The auction field that is also the lot's crate count, as the device app
// issues crates: HMB issues every line's BAGS; HIS issues a TYPE line's NAG
// (stored as quantity; TYPE lines have no bag).
export const crateCountField = isHmbBuild ? "bag" : "quantity";
export const crateCountLabel = isHmbBuild ? "BAG" : "NAG";

// Internal vyaparis: accounts that cash sales are billed to ("N" = nagdi, cash),
// and HIS. The bill stays with them, but their crates are with the vyapari who
// took them, so Crate First Entry moves the crates to that vyapari. Listed by id:
// a name ending in N is not enough, real vyaparis have those too.
export const internalVyapariIds = new Set(
  isHmbBuild
    ? []
    : [
        "194ab93ce0a", // KARTIK N
        "194ab950e75", // HASU N
        "194ab963bb7", // RAJA N
        "194ab97db42", // PAPPU N
        "194ab9915d7", // SHAHID N
        "194ab99a6e7", // AMIT N
        "194ab9a6c55", // HIS
        "194ab9b29f2", // ASIF N
      ]
);

// Whether an auction line issues crates, so its crates can be edited with it.
export const canEditCrates = (row) => (isHmbBuild ? true : row?.bag == null);

export const dateTimeFormat = {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'Asia/Kolkata', 
};

export const dateFormat = {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Kolkata', 
};


export default config;
