export const markup = `
    <section id="overview-panel" class="panel hidden" aria-labelledby="overview-title">
      <div class="overview-heading">
        <div>
          <p class="eyebrow">GM MODULE OVERVIEW</p>
          <h2 id="overview-title"></h2>
          <p id="overview-subtitle" class="muted"></p>
        </div>
        <span id="publication-status" class="status"></span>
      </div>
      <p id="overview-description" class="overview-description"></p>
      <div id="overview-facts" class="facts" role="list" aria-label="Module details"></div>
      <div id="overview-note" class="notice"></div>
      <div class="panel-actions overview-actions">
        <button id="back-button" class="button secondary" type="button">Back to modules</button>
        <div class="panel-actions panel-actions--cluster overview-actions__primary">
          <button id="browse-button" class="button secondary" type="button" disabled title="Open the published tree without saving to the GM server">Browse adventure</button>
          <button id="start-button" class="button primary" type="button" disabled title="Saved campaigns require GM server storage (see .env)">Manage campaigns</button>
        </div>
      </div>
    </section>
`;
