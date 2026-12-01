// Production talks to hosted AMBA. Loopback uses the local AMBA API and Vite UI
// so session cookies are same-site (prod cookies are not sent from 127.0.0.1).
(function () {
  if (location.hostname === "localhost") {
    location.replace(
      "http://127.0.0.1" + (location.port ? ":" + location.port : "") + location.pathname + location.search
    );
    return;
  }
  const host = location.hostname;
  const local = host === "127.0.0.1";
  const params = new URLSearchParams(location.search);
  const apiOverride = params.get("ambaApi");
  const appOverride = params.get("ambaApp");
  window.AMBA_GM_CONFIG = local
    ? {
        apiBaseUrl: apiOverride || "http://127.0.0.1:3101/api/v1",
        appUrl: appOverride || "http://127.0.0.1:5190",
      }
    : {
        apiBaseUrl: apiOverride || "https://amba.unwhelm.online/api/v1",
        appUrl: appOverride || "https://amba.unwhelm.online",
      };
})();
