import type { ProblemDetails, ValidationErrors } from '../types';

export class ApiError extends Error {
  readonly status: number;
  readonly title: string;
  readonly detail: string | undefined;
  readonly errors: ValidationErrors | undefined;

  constructor(status: number, problem: ProblemDetails) {
    const title = problem.title ?? `Request failed (${status})`;
    super(title);
    this.name = 'ApiError';
    this.status = status;
    this.title = title;
    this.detail = problem.detail;
    this.errors = problem.errors;
  }
}
