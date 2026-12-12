import { ApiError } from './ApiError';

const FALLBACK_MESSAGE = 'Something went wrong. Please try again.';

export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const validation = Object.values(error.errors ?? {}).flat();
    if (validation.length > 0) {
      return validation.join(' ');
    }
    return error.detail ?? error.title;
  }
  return FALLBACK_MESSAGE;
}
