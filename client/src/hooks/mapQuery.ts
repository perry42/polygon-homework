import { useQuery } from '@tanstack/react-query';
import { getMap } from '../api/mapApi';
import { POLL_INTERVAL_MS } from '../config/env';

export const MAP_QUERY_KEY = ['map'] as const;

export function useMapQuery() {
  return useQuery({
    queryKey: MAP_QUERY_KEY,
    queryFn: ({ signal }) => getMap(signal),
    retry: 1,
    refetchInterval: POLL_INTERVAL_MS,
    refetchIntervalInBackground: false,
  });
}
