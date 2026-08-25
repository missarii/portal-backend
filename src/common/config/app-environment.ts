/**
 * Application environments via `NODE_ENV` only.
 * Valid values: development | staging | production
 *
 * Default: development (when unset or unrecognized, e.g. `test`)
 */

export enum AppEnvironment {
  Development = 'development',
  Staging = 'staging',
  Production = 'production',
}

const VALID = new Set<string>(Object.values(AppEnvironment));

function normalize(raw: string | undefined): AppEnvironment | null {
  if (!raw) return null;
  const value = raw.trim().toLowerCase();
  if (VALID.has(value)) return value as AppEnvironment;
  if (value === 'dev' || value === 'local') return AppEnvironment.Development;
  if (value === 'stage' || value === 'stg') return AppEnvironment.Staging;
  if (value === 'prod') return AppEnvironment.Production;
  return null;
}

/** Resolved app environment (always one of the three). */
export function getAppEnvironment(): AppEnvironment {
  return normalize(process.env.NODE_ENV) ?? AppEnvironment.Development;
}

export function isDevelopment(): boolean {
  return getAppEnvironment() === AppEnvironment.Development;
}

export function isStaging(): boolean {
  return getAppEnvironment() === AppEnvironment.Staging;
}

export function isProduction(): boolean {
  return getAppEnvironment() === AppEnvironment.Production;
}

/** Staging or production — deployed, non-local. */
export function isDeployed(): boolean {
  return !isDevelopment();
}
