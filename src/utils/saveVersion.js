// The save-blob schema version, in its own dependency-free module so BOTH sides
// can import it: the client save layer (src/utils/saveLoad.js, which pulls in the
// client Firebase SDK and vocab data) and the serverless clear-progress endpoint
// (api/account.js, which must NOT pull those in — it runs on firebase-admin).
// Bump alongside a new migration step in normalizeLoadedSaveData.
export const SAVE_VERSION = 13;
