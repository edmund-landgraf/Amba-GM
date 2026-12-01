const config = window.AMBA_GM_CONFIG || {};
export const apiBaseUrl = String(config.apiBaseUrl || "/api/v1").replace(/\/$/, "");
export const appUrl = String(config.appUrl || apiBaseUrl.replace(/\/api\/v1$/, "")).replace(/\/$/, "");
function errorMessage(status) {
  if (status === 401) {
    return "AMBA sign-in is required. Use Sign in to AMBA in this same browser, then return here and connect again.";
  }
  if (status === 403) return "AMBA denied access to this module list.";
  return `AMBA returned an error (${status}). Check the connection settings and try again.`;
}

export async function apiGet(path) {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    method: "GET",
    credentials: "include",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) {
    let message = errorMessage(response.status);
    try {
      const body = await response.json();
      if (body?.error === "no_full_publication") {
        message = "No full tree export exists for this module on this AMBA server.";
      } else if (typeof body?.error === "string" && body.error) {
        message = body.error;
      }
    } catch {
      /* non-JSON error body */
    }
    throw Object.assign(new Error(message), { status: response.status });
  }
  return response.json();
}

/** Public reader link for syndication metadata; may differ from apiBaseUrl host. */
export function resolveSyndicateReaderUrl(meta) {
  const raw = meta?.url;
  if (!raw || typeof raw !== "string") return null;
  try {
    const url = new URL(raw, apiBaseUrl);
    if (!/^https?:$/i.test(url.protocol) || !url.pathname.startsWith("/syndicate/")) return null;
    return url.href;
  } catch {
    return null;
  }
}
