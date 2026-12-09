import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export default async function resolveDatabaseUrl(connectionString) {
  if (!connectionString) return connectionString;

  const url = new URL(connectionString);
  const sslMode = url.searchParams.get("sslmode")?.toLowerCase();
  const usesLibpqCompatibility = ["1", "true", "yes"].includes(
    url.searchParams.get("uselibpqcompat")?.toLowerCase()
  );
  if (
    !usesLibpqCompatibility &&
    ["prefer", "require", "verify-ca"].includes(sslMode)
  ) {
    url.searchParams.set("sslmode", "verify-full");
  }
  if (url.searchParams.has("hostaddr")) return url.toString();

  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  // Prefer an IPv4 route when dual-stack DNS returns an unreachable synthesized IPv6 address.
  const addresses = isIP(hostname)
    ? [{ address: hostname, family: isIP(hostname) }]
    : await lookup(hostname, { all: true, verbatim: true });
  const address = addresses.find((entry) => entry.family === 4) || addresses[0];
  if (!address) {
    throw new Error("DATABASE_URL host did not resolve to an IP address.");
  }

  url.searchParams.set("hostaddr", address.address);
  return url.toString();
}
