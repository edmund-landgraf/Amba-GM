import { markup as modulesView } from "./src/pages/modules/view.js";
import { markup as overviewView } from "./src/pages/overview/view.js";
import { adventureProvider } from "./src/services/adventure-provider.js";

const message = document.getElementById("message");
if (!document.getElementById("module-panel")) {
  message.insertAdjacentHTML("beforebegin", modulesView + overviewView);
}
document.getElementById("open-amba").href = adventureProvider.homeUrl;
const signIn = document.getElementById("sign-in-amba");
if (signIn) signIn.href = adventureProvider.signInUrl();
const { initAccountMenu } = await import("./src/components/account-menu.js");
initAccountMenu();
await import("./src/pages/modules/index.js");
await import("./src/pages/overview/index.js");
