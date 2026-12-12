import { spawn, spawnSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { API_URL, E2E_DATABASE, MONGO_URI, WEB_ORIGIN } from './env';

const RUNTIME_DIR = path.resolve(import.meta.dirname, '..', '.runtime');
const PID_FILE = path.join(RUNTIME_DIR, 'api.pid');
const LOG_FILE = path.join(RUNTIME_DIR, 'api.log');
const API_PROJECT = path.resolve(import.meta.dirname, '..', '..', '..', 'server', 'src', 'MapApp.Api');
const START_TIMEOUT_MS = 120_000;

export async function isApiResponding(): Promise<boolean> {
  try {
    const response = await fetch(`${API_URL}/api/map`, { signal: AbortSignal.timeout(2_000) });
    return response.status < 500;
  } catch {
    return false;
  }
}

async function waitFor(predicate: () => Promise<boolean>, timeoutMs: number, what: string): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Timed out waiting for ${what}. See ${LOG_FILE}`);
}

export async function startApi(): Promise<void> {
  if (await isApiResponding()) {
    throw new Error(`Something already answers on ${API_URL}; the e2e suite needs the port to itself.`);
  }
  mkdirSync(RUNTIME_DIR, { recursive: true });
  const log = openSync(LOG_FILE, 'a');
  const child = spawn('dotnet', ['run', '--project', API_PROJECT, '--no-launch-profile'], {
    detached: process.platform !== 'win32',
    stdio: ['ignore', log, log],
    windowsHide: true,
    env: {
      ...process.env,
      ASPNETCORE_ENVIRONMENT: 'Development',
      Cors__AllowedOrigins__0: WEB_ORIGIN,
      MongoDb__ConnectionString: MONGO_URI,
      MongoDb__Database: E2E_DATABASE,
    },
  });
  closeSync(log);
  child.unref();
  if (child.pid === undefined) {
    throw new Error('Could not spawn the API process.');
  }
  writeFileSync(PID_FILE, String(child.pid));
  await waitFor(isApiResponding, START_TIMEOUT_MS, 'the API to start');
}

export async function stopApi(): Promise<void> {
  if (existsSync(PID_FILE)) {
    const pid = readFileSync(PID_FILE, 'utf8').trim();
    rmSync(PID_FILE);
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', pid, '/T', '/F'], { stdio: 'ignore' });
    } else {
      try {
        process.kill(-Number(pid), 'SIGTERM');
      } catch {
        process.kill(Number(pid), 'SIGTERM');
      }
    }
  }
  await waitFor(async () => !(await isApiResponding()), 30_000, 'the API to stop');
}
