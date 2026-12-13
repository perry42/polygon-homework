import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, type Dispatch } from 'react';
import { describeError } from '../api/describeError';
import { createObjects, deleteObject } from '../api/mapApi';
import { NAME_MAX_LENGTH } from '../config/limits';
import type { InteractionAction, InteractionState } from '../state/interactionReducer';
import { useToast } from '../toast/toastContext';
import { appendById, updateMapCache } from './mapCache';
import { MAP_QUERY_KEY } from './mapQuery';

interface UseObjectActionsArgs {
  state: InteractionState;
  dispatch: Dispatch<InteractionAction>;
  selectedObjectId: string | null;
}

export function useObjectActions({ state, dispatch, selectedObjectId }: UseObjectActionsArgs) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const inFlight = useRef({ save: false, remove: false });

  const resync = () => queryClient.invalidateQueries({ queryKey: MAP_QUERY_KEY });

  const saveMutation = useMutation({
    mutationFn: createObjects,
    onSuccess: (created) => {
      updateMapCache(queryClient, (map) => ({
        version: created.version,
        objects: appendById(map.objects, created.items),
      }));
    },
    onSettled: resync,
  });

  const deleteMutation = useMutation({
    mutationFn: deleteObject,
    onSuccess: (_, id) => {
      updateMapCache(queryClient, (map) => ({
        objects: map.objects.filter((object) => object.id !== id),
      }));
    },
    onSettled: resync,
  });

  const save = () => {
    const drafts = state.draftObjects;
    if (drafts.length === 0 || inFlight.current.save) {
      return;
    }
    if (drafts.some((draft) => (draft.name?.length ?? 0) > NAME_MAX_LENGTH)) {
      toast.error(`Names can have at most ${NAME_MAX_LENGTH} characters.`);
      return;
    }
    inFlight.current.save = true;
    const payload = drafts.map(({ symbolType, name, position }) => ({ symbolType, name, position }));
    saveMutation.mutate(payload, {
      onSuccess: (created) => {
        dispatch({ type: 'clearDraftObjects' });
        toast.success(created.items.length === 1 ? 'Object saved.' : `${created.items.length} objects saved.`);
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
    if (!selectedObjectId || inFlight.current.remove) {
      return;
    }
    inFlight.current.remove = true;
    deleteMutation.mutate(selectedObjectId, {
      onSuccess: () => {
        dispatch({ type: 'deselect' });
        toast.success('Object deleted.');
      },
      onError: (error) => {
        toast.error(describeError(error));
      },
      onSettled: () => {
        inFlight.current.remove = false;
      },
    });
  };

  return {
    save,
    removeSelected,
    isSaving: saveMutation.isPending,
    isDeleting: deleteMutation.isPending,
  };
}
