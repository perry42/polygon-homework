import type { QueryClient } from '@tanstack/react-query';
import type { MapDto } from '../types';
import { MAP_QUERY_KEY } from './mapQuery';

export function updateMapCache(
  queryClient: QueryClient,
  update: (map: MapDto) => Partial<MapDto>,
): void {
  queryClient.setQueryData<MapDto>(MAP_QUERY_KEY, (current) => current && { ...current, ...update(current) });
}
