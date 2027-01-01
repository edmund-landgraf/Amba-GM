/** Compact status for integrations the GM actually configured. No duplicate panels. */
export function integrationChips({ ambaConnected = false, wgLinked = false, foundryPaired = false } = {}) {
  const chips = [];
  if (ambaConnected) chips.push({ id: "amba", label: "AMBA", state: "connected" });
  if (wgLinked) chips.push({ id: "wgui", label: "Wanderer's Guide", state: "linked" });
  if (foundryPaired) chips.push({ id: "foundry", label: "Foundry", state: "paired" });
  return chips;
}
