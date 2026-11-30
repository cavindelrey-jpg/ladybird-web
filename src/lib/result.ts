// Mirrors lib/core/result.dart in the Flutter app — repositories/api
// modules return this instead of throwing, so components branch on
// `.kind` instead of try/catch for expected failure paths.

export type Result<T> = Success<T> | Failure;

export interface Success<T> {
  kind: 'success';
  value: T;
}

export interface Failure {
  kind: 'failure';
  message: string;
  cause?: unknown;
}

export function ok<T>(value: T): Result<T> {
  return { kind: 'success', value };
}

export function fail<T = never>(message: string, cause?: unknown): Result<T> {
  return { kind: 'failure', message, cause };
}

export function isSuccess<T>(result: Result<T>): result is Success<T> {
  return result.kind === 'success';
}

export function isFailure<T>(result: Result<T>): result is Failure {
  return result.kind === 'failure';
}
