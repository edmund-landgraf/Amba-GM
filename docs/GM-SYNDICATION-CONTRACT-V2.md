# Consuming GM syndication v2

AMBA's existing full-publication endpoint now optionally returns per-page gmArtifact (original type, title, order, payload, shortcut resolution), other published page metadata, and artifactDataCoverage. The GM client passes the snapshot through unchanged; indexPublishedAdventure indexes unique real artifact nodes by their current published tree owner for future contextual renderers. Virtual index aliases do not count twice. Legacy HTML/checkpoints still work without payloads. The module overview reports structured-data coverage, indicating that a new full publication is needed when incomplete.

This is a read-only contract/consumer change, not a new runtime engine or full artifact viewer. Do not fetch draft authoring content to fill missing fields; never use raw payload as executable HTML. Private clues/storylines not included in the publisher's full snapshot remain outside scope. No new persistence, player delivery or integration writes.

Producer must be deployed and a new full publication generated for new fields to appear. Test with node --test tests/published-adventure.test.js.
