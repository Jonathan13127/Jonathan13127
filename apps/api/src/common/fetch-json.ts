import { BadGatewayException, GatewayTimeoutException } from '@nestjs/common';

const USER_AGENT = 'waypoint-map-poc/0.1';

/**
 * GET a JSON document from an upstream provider with a timeout.
 * Upstream failures become 502/504 so the client can tell them apart from its own errors.
 */
export async function fetchJson<T>(url: URL, timeoutMs = 8000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      throw new GatewayTimeoutException(`Upstream timeout: ${url.host}`);
    }
    throw new BadGatewayException(`Upstream unreachable: ${url.host}`);
  }
  if (!res.ok) {
    throw new BadGatewayException(`Upstream ${url.host} answered ${res.status}`);
  }
  return (await res.json()) as T;
}
