/**
 * Shared module to pass the last HTTP error status code from the axios
 * interceptor to the toast handler, without creating circular imports.
 */
let lastStatus: number | undefined;

export function setLastErrorStatus(status: number | undefined): void {
  lastStatus = status;
}

export function getLastErrorStatus(): number | undefined {
  return lastStatus;
}

export function clearLastErrorStatus(): void {
  lastStatus = undefined;
}
