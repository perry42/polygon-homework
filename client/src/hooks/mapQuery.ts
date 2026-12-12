import { useQuery } from '@tanstack/react-query';
import { getMap } from '../api/mapApi';

export const MAP_QUERY_KEY = ['map'] as const;

export function useMapQuery() {
  return useQuery({ queryKey: MAP_QUERY_KEY, queryFn: getMap, retry: 1 });
}
