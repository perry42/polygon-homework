import { parsePollInterval } from './pollInterval';

const DEFAULT_API_BASE_URL = 'http://localhost:5080';

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE_URL).replace(/\/+$/, '');

export const POLL_INTERVAL_MS = parsePollInterval(import.meta.env.VITE_POLL_INTERVAL_MS);
