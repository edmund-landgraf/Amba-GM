export const markup = `
    <section id="connect-panel" class="panel">
      <div class="panel-copy">
        <p class="eyebrow">AMBA ACCOUNT</p>
        <h2>Connect to your AMBA modules</h2>
        <p>AMBA GM uses your existing AMBA sign-in. It does not ask for or store your password. Sign-in stays in the AMBA app. Come back to this screen when you are signed in.</p>
      </div>
      <div class="panel-actions panel-actions--cluster">
        <button id="connect-button" class="button primary">Connect to AMBA</button>
        <a id="sign-in-amba" class="button secondary" target="_blank" rel="noreferrer">Sign in to AMBA</a>
      </div>
    </section>
    <section id="module-panel" class="panel hidden" aria-labelledby="module-heading">
      <div class="panel-copy">
        <p class="eyebrow">YOUR MODULES</p>
        <h2 id="module-heading">Choose an adventure to run</h2>
        <p>Play Now lists published modules with a full syndication. Drafts stay in Authoring.</p>
      </div>
      <div id="module-list" class="module-list" role="list"></div>
      <div class="panel-actions">
        <button id="refresh-button" class="button secondary">Refresh list</button>
        <button id="open-overview-button" class="button primary" disabled>Open GM overview</button>
      </div>
    </section>
`;
