import dns from 'node:dns/promises';
import net from 'node:net';
import type { LinkCheckResult } from '../types.ts';

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
  if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true; // Link-local
  }
  if (normalized.startsWith('::ffff:')) {
    const v4 = normalized.slice('::ffff:'.length);
    return isPrivateOrReservedIpv4(v4);
  }
  return false;
}

function isDisallowedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().trim();
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === 'metadata.google.internal'
  ) {
    return true;
  }
  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) return isPrivateOrReservedIpv4(lower);
  if (ipVersion === 6) return isPrivateOrReservedIpv6(lower);
  return false;
}

async function validatePublicUrlForFetch(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http and https URLs are permitted.');
  }
  if (isDisallowedHostname(parsed.hostname)) {
    throw new Error('Private or internal hostnames cannot be checked.');
  }

  const records = await dns.lookup(parsed.hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Hostname could not be resolved.');
  }
  for (const record of records) {
    if (record.family === 4 && isPrivateOrReservedIpv4(record.address)) {
      throw new Error('Resolved IP is private or reserved.');
    }
    if (record.family === 6 && isPrivateOrReservedIpv6(record.address)) {
      throw new Error('Resolved IPv6 address is private or reserved.');
    }
  }
  return parsed;
}

export async function checkExternalLinkSafetyAndHealth(
  url: string | null | undefined
): Promise<LinkCheckResult> {
  const checkedAt = new Date().toISOString();
  const trimmed = (url || '').trim();
  if (!trimmed) {
    return {
      status: 'missing',
      httpStatus: null,
      checkedAt,
      message: 'Not configured',
    };
  }

  try {
    const parsed = await validatePublicUrlForFetch(trimmed);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    try {
      let response = await fetch(parsed.toString(), {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'FlavorFiestaLinkMonitor/1.0',
          Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
        },
      });

      // Some food delivery sites disallow HEAD (405/403) while responding to GET
      if (response.status === 405 || response.status === 501) {
        response = await fetch(parsed.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'FlavorFiestaLinkMonitor/1.0',
            Accept: 'text/html,*/*;q=0.8',
          },
        });
        await response.body?.cancel().catch(() => undefined);
      }

      const code = response.status;
      // 2xx and 3xx redirects on valid public hosts indicate an active endpoint
      if (code >= 200 && code < 400) {
        return {
          status: 'ok',
          httpStatus: code,
          checkedAt,
          message: `Reachable (HTTP ${code})`,
        };
      }
      // Delivery aggregators like Zomato/Swiggy often return 403 to automated bots even when live
      if (code === 403 || code === 429) {
        return {
          status: 'blocked',
          httpStatus: code,
          checkedAt,
          message: `Bot-protected (HTTP ${code}) — verify manually in browser`,
        };
      }
      return {
        status: 'broken',
        httpStatus: code,
        checkedAt,
        message: `Returned HTTP ${code}`,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : 'Unable to reach URL';
    return {
      status: 'broken',
      httpStatus: null,
      checkedAt,
      message: msg.slice(0, 140),
    };
  }
}
