export function isSafePushEndpointUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;

  const hostname = parsed.hostname
    .toLowerCase()
    .replace(/\.+$/, '')
    .replace(/^\[|\]$/g, '');

  if (!hostname) return false;
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    return false;
  }

  // Block IPv6 loopback, unspecified, IPv4-mapped/compatible, ULA (fc00::/7),
  // link-local (fe80::/10), multicast (ff00::/8), and NAT64 (64:ff9b::/96)
  if (hostname.includes(':')) {
    if (
      hostname === '::1' ||
      hostname === '::' ||
      /^(0+:){7}0*[01]$/.test(hostname) ||
      hostname.startsWith('::ffff:') ||
      hostname.includes(':ffff:') ||
      /^::\d/.test(hostname) ||
      /^::[0-9a-f]{1,4}:[0-9a-f]{1,4}$/.test(hostname) ||
      /^(fc|fd)/.test(hostname) ||
      /^fe[89ab]/.test(hostname) ||
      /^ff/.test(hostname) ||
      hostname.startsWith('64:ff9b:')
    ) {
      return false;
    }
  }

  // Block IPv4 loopback, unspecified, RFC1918, link-local, CGNAT, test/benchmark, and multicast/reserved
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(
    hostname,
  );
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    const c = Number(ipv4Match[3]);
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 0 && c === 0) return false;
    if (a === 192 && b === 168) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    if (a >= 224) return false;
  }

  return true;
}
