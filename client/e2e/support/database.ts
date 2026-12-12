import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { E2E_DATABASE, MONGO_URI } from './env';

const TOOL = path.resolve(import.meta.dirname, 'mongoTool.mjs');

function runTool(command: 'drop' | 'dump'): string {
  return execFileSync(process.execPath, [TOOL, command, MONGO_URI, E2E_DATABASE], { encoding: 'utf8' });
}

export function dropE2eDatabase(): void {
  runTool('drop');
}

export interface StoredFeature {
  featureType: string;
  name: string | null;
  geometry: { type: string; coordinates: unknown };
  bbox: number[];
  altitude: number | null;
  properties: { symbolType?: string };
}

export interface StoredCollection {
  features: StoredFeature[];
  indexes: { key: Record<string, unknown> }[];
  options: { validator?: unknown };
}

export function dumpFeatures(): StoredCollection {
  return JSON.parse(runTool('dump')) as StoredCollection;
}
