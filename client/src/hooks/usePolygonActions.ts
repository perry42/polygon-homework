import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, type Dispatch } from 'react';
import { NAME_MAX_LENGTH } from '../config/limits';
import { describeError } from '../api/describeError';
import { createPolygons, deleteAllPolygons, deletePolygon } from '../api/mapApi';
import type { InteractionAction, InteractionState } from '../state/interactionReducer';
import { useToast } from '../toast/toastContext';
import { appendById, updateMapCache } from './mapCache';
import { MAP_QUERY_KEY } from './mapQuery';

interface UsePolygonActionsArgs {
  state: InteractionState;
  dispatch: Dispatch<InteractionAction>;
  selectedPolygonId: string | null;
}

export function usePolygonActions({ state, dispatch, selectedPolygonId }: UsePolygonActionsArgs) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const inFlight = useRef({ save: false, remove: false, removeAll: false });

  const resync = () => queryClient.invalidateQueries({ queryKey: MAP_QUERY_KEY });

  const saveMutation = useMutation({
    mutationFn: createPolygons,
    onSuccess: (created) => {
      updateMapCache(queryClient, (map) => ({
        version: created.version,
        polygons: appendById(map.polygons, created.items),
      }));
    },
    onSettled: resync,
  });

  const deleteMutation = useMutation({
    mutationFn: deletePolygon,
    onSuccess: (_, id) => {
      updateMapCache(queryClient, (map) => ({
        polygons: map.polygons.filter((polygon) => polygon.id !== id),
      }));
    },
    onSettled: resync,
  });

  const deleteAllMutation = useMutation({
    mutationFn: deleteAllPolygons,
    onSuccess: () => {
      updateMapCache(queryClient, () => ({ polygons: [] }));
    },
    onSettled: resync,
  });

  const save = () => {
    const vertices = state.draftPolygon?.vertices;
    if (!vertices || inFlight.current.save) {
      return;
    }
    const name = state.draftName.trim();
    if (name.length > NAME_MAX_LENGTH) {
      toast.error(`The name can have at most ${NAME_MAX_LENGTH} characters.`);
      return;
    }
    inFlight.current.save = true;
    saveMutation.mutate([{ name: name === '' ? null : name, vertices }], {
      onSuccess: () => {
        dispatch({ type: 'clearDraftPolygon' });
        toast.success('Polygon saved.');
      },
      onError: (error) => {
        toast.error(describeError(error));
      },
      onSettled: () => {
        inFlight.current.save = false;
      },
    });
  };

  const removeSelected = () => {
    if (!selectedPolygonId || inFlight.current.remove) {
      return;
    }
    inFlight.current.remove = true;
    deleteMutation.mutate(selectedPolygonId, {
      onSuccess: () => {
        dispatch({ type: 'deselect' });
        toast.success('Polygon deleted.');
      },
      onError: (error) => {
        toast.error(describeError(error));
      },
      onSettled: () => {
        inFlight.current.remove = false;
      },
    });
  };

  const removeAll = () => {
    if (inFlight.current.removeAll) {
      return;
    }
    inFlight.current.removeAll = true;
    deleteAllMutation.mutate(undefined, {
      onSuccess: () => {
        dispatch({ type: 'deselect' });
        toast.success('All polygons deleted.');
      },
      onError: (error) => {
        toast.error(describeError(error));
      },
      onSettled: () => {
        inFlight.current.removeAll = false;
      },
    });
  };

  return {
    save,
    removeSelected,
    removeAll,
    isSaving: saveMutation.isPending,
    isDeleting: deleteMutation.isPending || deleteAllMutation.isPending,
  };
}
