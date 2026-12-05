import { useEffect, useState } from "react";
import { SERVERS, type ServerKey } from "../constants/servers";

export type ServerHealth = "ok" | "down" | "unknown";
export type HealthMap = Partial<Record<ServerKey, ServerHealth>>;

// One request per page load, shared by every player that mounts.
let _request: Promise<HealthMap> | null = null;

function loadHealth(): Promise<HealthMap> {
  if (!_request) {
    _request = fetch("/api/server-health")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { servers?: HealthMap } | null) => d?.servers ?? {})
      // Dev server has no /api (returns index.html) and the check may fail: treat all as unknown
      .catch(() => ({}));
  }
  return _request;
}

/** Health of each streaming server, from /api/server-health. Missing = "unknown". */
export function useServerHealth(enabled: boolean): HealthMap {
  const [health, setHealth] = useState<HealthMap>({});
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    loadHealth().then((h) => { if (alive) setHealth(h); });
    return () => { alive = false; };
  }, [enabled]);
  return health;
}

/** First server not reported down; falls back to SERVERS[0]. */
export function firstHealthyServer(health: HealthMap): ServerKey {
  return (SERVERS.find((s) => health[s.key] !== "down") ?? SERVERS[0]).key;
}
