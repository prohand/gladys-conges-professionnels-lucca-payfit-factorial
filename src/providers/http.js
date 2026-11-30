// -----------------------------------------------------------------------------
// Shared HTTP helper of the HR providers (Node 22 native fetch, no dependency).
// The API keys travel in the headers only: they are never logged, and the
// errors carry the HTTP status, never the request headers.
// -----------------------------------------------------------------------------

const REQUEST_TIMEOUT_MS = 20_000;

/** An HR service refused or failed a request. `status` is the HTTP status (0: network). */
export class ProviderError extends Error {
  constructor(provider, status, message) {
    super(message);
    this.name = 'ProviderError';
    this.provider = provider;
    this.status = status;
  }

  /** True when the credentials are wrong or lack the needed rights. */
  get isAuthError() {
    return this.status === 401 || this.status === 403;
  }
}

/** GET a JSON document, throwing a ProviderError on anything but a 2xx JSON answer. */
export async function getJson(provider, url, headers) {
  let response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json', ...headers },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    throw new ProviderError(provider, 0, `${provider} unreachable: ${err.message}`);
  }
  if (!response.ok) {
    throw new ProviderError(
      provider,
      response.status,
      `${provider} answered HTTP ${response.status}`,
    );
  }
  try {
    return await response.json();
  } catch {
    throw new ProviderError(provider, response.status, `${provider} answered an invalid JSON body`);
  }
}
