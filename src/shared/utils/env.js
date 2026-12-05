/**
 * Reads a Vite/Node environment variable safely across browser and Node test runtimes.
 */
export function readEnv(key, fallback = "") {
  const viteVal =
    typeof import.meta !== "undefined" && import.meta.env
      ? import.meta.env[key]
      : undefined;
  if (viteVal !== undefined && viteVal !== "") return String(viteVal).trim();

  const nodeVal = typeof process !== "undefined" && process.env ? process.env[key] : undefined;
  if (nodeVal !== undefined && nodeVal !== "") return String(nodeVal).trim();

  return fallback;
}
