import { apiGet, apiBaseUrl, appUrl, googleSignInUrl, resolveSyndicateReaderUrl, lookupWgRoster } from "./amba.js";
import { serverCampaignStore } from "./server-campaign-store.js";

// The only adventure-content operation is the compiled GM syndication GET.
// Runtime writes go through the separately authorized campaign store.
export function createAmbaProvider({ get = apiGet, request = (...args) => fetch(...args), store = serverCampaignStore } = {}) {
  const modulePath = id => "/modules/" + encodeURIComponent(id);
  return Object.freeze({
    name: "AMBA",
    homeUrl: appUrl,
    assetBaseUrl: apiBaseUrl,
    storageNamespace: apiBaseUrl,
    signInUrl: googleSignInUrl,
    getCurrentUser: () => get("/auth/me"),
    listPublishedAdventures: () => get("/modules?status=published"),
    getPublicationMetadata: id => get(modulePath(id) + "/syndication"),
    loadPublishedAdventure: id => get(modulePath(id) + "/syndication/gm"),
    readerUrl: resolveSyndicateReaderUrl,
    lookupWgRoster,
    campaignStore: (ownerId, moduleId) => store(ownerId, moduleId),
    async speak(payload, signal) {
      return request(apiBaseUrl + "/tts/speak", {
        method: "POST", credentials: "include", signal,
        headers: { "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify(payload),
      });
    },
  });
}
