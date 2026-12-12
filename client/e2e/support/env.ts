export const API_PORT = 5080;
export const API_URL = `http://localhost:${API_PORT}`;
export const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 5199);
export const WEB_ORIGIN = `http://localhost:${WEB_PORT}`;
export const POLL_INTERVAL_MS = 1000;
export const MONGO_URI = process.env.E2E_MONGO_URI ?? 'mongodb://localhost:27017';
export const E2E_DATABASE: string = 'mapapp_e2e';
