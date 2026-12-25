// Executable proposal for contract review only. No database or authorization.
// Production must validate ownership, grants and versions in a transaction.
const fail = message => { throw new Error(message); };
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const key = (...parts) => JSON.stringify(parts);

export function validateExampleCatalog(catalog) {
  const ids = new Set();
  for (const d of catalog) {
    if (![d.revision, d.sourceId, d.id, d.title].every(nonempty) ||
        !['decision', 'checklistItem'].includes(d.kind) || !['campaign', 'session'].includes(d.scope)) fail('invalid definition');
    const id = key(d.revision, d.sourceId, d.id);
    if (ids.has(id)) fail('duplicate definition');
    ids.add(id);
    if (!Array.isArray(d.options) || !d.options.length ||
        d.options.some(o => !nonempty(o.id) || !nonempty(o.label) ||
          !['choice', 'skipped', 'notApplicable'].includes(o.disposition)) ||
        new Set(d.options.map(o => o.id)).size !== d.options.length) fail('invalid options');
  }
  return catalog;
}

export function applyExample(state, catalog, sessions, command) {
  validateExampleCatalog(catalog);
  if (Object.keys(command).some(k => !['mutationId', 'expectedVersion', 'sessionId', 'revision', 'sourceId', 'definitionId', 'type', 'optionId', 'corrects'].includes(k))) fail('unexpected field');
  const { mutationId, expectedVersion, sessionId, revision, sourceId, definitionId, type, optionId, corrects } = command;
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) fail('invalid version');
  if (![mutationId, sessionId, revision, sourceId, definitionId].every(nonempty)) fail('invalid identity');
  if (!['record', 'correct', 'remove'].includes(type)) fail('invalid operation');
  const fingerprint = key(expectedVersion, sessionId, revision, sourceId, definitionId, type, optionId ?? null, corrects ?? null);
  const receipt = state.receipts.get(mutationId);
  if (receipt) {
    if (receipt.fingerprint !== fingerprint) fail('conflicting replay');
    return state;
  }
  if (expectedVersion !== state.version) fail('stale version');
  const session = sessions.find(s => s.id === sessionId);
  if (!session || session.revision !== revision) fail('session revision mismatch');
  const definition = catalog.find(d => d.revision === revision && d.sourceId === sourceId && d.id === definitionId);
  if (!definition || !['decision', 'checklistItem'].includes(definition.kind) || !['campaign', 'session'].includes(definition.scope)) fail('unknown definition');
  const scopeKey = key(revision, definition.scope, definition.scope === 'session' ? sessionId : null, sourceId, definitionId);
  const current = projectExample(state.events).get(scopeKey);
  if (type === 'record') {
    if (!session.active) fail('session closed');
    if (current || corrects != null) fail('explicit correction required');
  } else {
    if (!current || current.eventId !== corrects) fail('stale target');
    // Like existing PF2e history, corrections and removals may follow session end.
    if (current.sessionId !== sessionId) fail('target session mismatch');
  }
  const option = definition.options.find(o => o.id === optionId);
  if (type !== 'remove' && (!option || !nonempty(option.label))) fail('invalid option');
  if (type === 'remove' && optionId != null) fail('unexpected option');
  const event = { eventId: mutationId, sessionId, revision, sourceId, definitionId, scopeKey,
    type, supersedes: corrects ?? null, optionId: option?.id ?? null,
    disposition: option?.disposition ?? null, label: option?.label ?? null, text: option?.text ?? null };
  return { version: state.version + 1, events: [...state.events, event],
    receipts: new Map([...state.receipts, [mutationId, { fingerprint }]]) };
}

export function projectExample(events) {
  const effective = new Map();
  for (const event of events) {
    if (event.type === 'remove') effective.delete(event.scopeKey);
    else effective.set(event.scopeKey, event);
  }
  return effective;
}
