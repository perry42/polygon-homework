import { useReducer } from 'react';
import { initialInteractionState, interactionReducer } from './interactionReducer';

export function useMapInteraction() {
  const [state, dispatch] = useReducer(interactionReducer, initialInteractionState);
  return { state, dispatch };
}
