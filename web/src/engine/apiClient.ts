import { analyzeFaultReroute } from "./faultReroute";
import { generateNetconfExport } from "./netconfExport";
import { buildCablesCatalog, computeLinkBudget } from "./opticalBudget";
import { computePfePowerProfile } from "./pfePower";
import type {
  CablesCatalogResponse,
  ExportNetconfRequest,
  ExportNetconfResponse,
  FaultRerouteRequest,
  FaultRerouteResponse,
  LinkBudgetRequest,
  LinkBudgetResponse,
  PfeProfileRequest,
  PfeProfileResponse,
  RuntimeApiMode,
} from "./types";

/**
 * Zero-Error Full-Stack API Client (Wave 11 Rule 3.2):
 * - NEVER fires blind fetch('http://localhost:...') on GitHub Pages or static dist servers
 *   (guaranteeing 0 ERR_CONNECTION_REFUSED & 0 CSP violations).
 * - Automatically activates same-origin `/api/v1/*` ONLY when explicitly enabled via
 *   `?api=live` query flag (e.g. Docker Compose Nginx reverse proxy).
 * - Otherwise executes the bit-exact TypeScript Deterministic Twin synchronously,
 *   verified 1:1 against .NET 10 via shared `tests/golden_vectors.json`.
 */
export function detectInitialApiMode(): RuntimeApiMode {
  if (typeof window === "undefined") {
    return "DETERMINISTIC_TWIN";
  }
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("api") === "live") {
      return "LIVE_API";
    }
  } catch {
    // Fallback cleanly to deterministic twin
  }
  return "DETERMINISTIC_TWIN";
}

export interface SubseaApiResult<T> {
  readonly data: T;
  readonly source: RuntimeApiMode;
}

async function trySameOriginPost<TReq, TRes>(
  path: string,
  payload: TReq,
  mode: RuntimeApiMode,
): Promise<TRes | null> {
  if (mode !== "LIVE_API" || typeof fetch !== "function") {
    return null;
  }
  try {
    const resp = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) {
      return null;
    }
    return (await resp.json()) as TRes;
  } catch {
    return null;
  }
}

export async function fetchCatalogTwin(
  mode: RuntimeApiMode,
): Promise<SubseaApiResult<CablesCatalogResponse>> {
  if (mode === "LIVE_API" && typeof fetch === "function") {
    try {
      const resp = await fetch("/api/v1/cables");
      if (resp.ok) {
        return { data: (await resp.json()) as CablesCatalogResponse, source: "LIVE_API" };
      }
    } catch {
      // Fallback to deterministic twin
    }
  }
  return { data: buildCablesCatalog(), source: "DETERMINISTIC_TWIN" };
}

export async function fetchLinkBudgetTwin(
  req: LinkBudgetRequest,
  mode: RuntimeApiMode,
): Promise<SubseaApiResult<LinkBudgetResponse>> {
  const remote = await trySameOriginPost<LinkBudgetRequest, LinkBudgetResponse>(
    "/api/v1/link-budget",
    req,
    mode,
  );
  if (remote) {
    return { data: remote, source: "LIVE_API" };
  }
  return { data: computeLinkBudget(req), source: "DETERMINISTIC_TWIN" };
}

export async function fetchFaultRerouteTwin(
  req: FaultRerouteRequest,
  mode: RuntimeApiMode,
): Promise<SubseaApiResult<FaultRerouteResponse>> {
  const remote = await trySameOriginPost<FaultRerouteRequest, FaultRerouteResponse>(
    "/api/v1/fault-reroute",
    req,
    mode,
  );
  if (remote) {
    return { data: remote, source: "LIVE_API" };
  }
  return { data: analyzeFaultReroute(req), source: "DETERMINISTIC_TWIN" };
}

export async function fetchPfeProfileTwin(
  req: PfeProfileRequest,
  mode: RuntimeApiMode,
): Promise<SubseaApiResult<PfeProfileResponse>> {
  const remote = await trySameOriginPost<PfeProfileRequest, PfeProfileResponse>(
    "/api/v1/pfe-profile",
    req,
    mode,
  );
  if (remote) {
    return { data: remote, source: "LIVE_API" };
  }
  return { data: computePfePowerProfile(req), source: "DETERMINISTIC_TWIN" };
}

export async function fetchExportTwin(
  req: ExportNetconfRequest,
  mode: RuntimeApiMode,
): Promise<SubseaApiResult<ExportNetconfResponse>> {
  const remote = await trySameOriginPost<ExportNetconfRequest, ExportNetconfResponse>(
    "/api/v1/export-netconf",
    req,
    mode,
  );
  if (remote) {
    return { data: remote, source: "LIVE_API" };
  }
  return { data: generateNetconfExport(req), source: "DETERMINISTIC_TWIN" };
}
