import type { QueryClient } from '@tanstack/react-query';
import type { MapDto } from '../types';
import { MAP_QUERY_KEY } from './mapQuery';

export function updateMapCache(
  queryClient: QueryClient,
  update: (map: MapDto) => Partial<MapDto>,
): void {
  queryClient.setQueryData<MapDto>(MAP_QUERY_KEY, (current) => current && { ...current, ...update(current) });
}

/**
 * Appends saved items to a cached list without duplicating ids. A poll can land between the POST
 * being committed and its response arriving, in which case the cache already holds the new items.
 */
export function appendById<T extends { id: string }>(existing: T[], added: T[]): T[] {
  const addedIds = new Set(added.map((item) => item.id));
  return [...existing.filter((item) => !addedIds.has(item.id)), ...added];
}
