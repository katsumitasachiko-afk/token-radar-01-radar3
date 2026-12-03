(function () {
  'use strict';

  var DATA = window.RADAR;
  var root = document.getElementById('app');
  if (!DATA || !root) return;

  var state = { q: '', category: 'all', sort: 'value', direction: -1, selected: null, shrink: 1, oddsShift: 0 };
  var money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  var fmt = function (n) {
    if (n === null || n === undefined || !Number.isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return money.format(n);
  };
  var pct = function (n) { return n === null || n === undefined ? 'n/a' : (n > 0 ? '+' : '') + n.toFixed(2) + '%'; };
  var age = function (days) { return days === null || days === undefined ? 'unknown' : days >= 365 ? (days / 365).toFixed(1) + 'y' : Math.round(days) + 'd'; };
  var esc = function (value) { return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (ch) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]; }); };
  var logit = function (p) { var safe = Math.max(0.000001, Math.min(0.999999, p)); return Math.log(safe / (1 - safe)); };
  var sigmoid = function (x) { return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, x)))); };
  var categories = Array.from(new Set(DATA.rows.map(function (row) { return row.category || 'Other'; }))).sort();

  function readHash() {
    var params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    state.q = params.get('q') || '';
    state.category = params.get('cat') || 'all';
    state.selected = params.get('detail') || null;
  }

  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('cat', state.category);
    if (state.selected) params.set('detail', state.selected);
    var next = params.toString();
    window.history.replaceState(null, '', next ? '#' + next : window.location.pathname + window.location.search);
  }

  function globalLine(samples) {
    if (!samples.length) return { n: 0, slope: 1, intercept: -1, meanX: 0, meanY: -1 };
    var meanX = samples.reduce(function (sum, p) { return sum + p.log_tvl; }, 0) / samples.length;
    var meanY = samples.reduce(function (sum, p) { return sum + p.log_mcap; }, 0) / samples.length;
    var xx = 0;
    var xy = 0;
    samples.forEach(function (p) { xx += Math.pow(p.log_tvl - meanX, 2); xy += (p.log_tvl - meanX) * (p.log_mcap - meanY); });
    var slope = xx > 1e-12 ? xy / xx : 1;
    return { n: samples.length, slope: slope, intercept: meanY - slope * meanX, meanX: meanX, meanY: meanY, sxx: xx };
  }

  function refit(category, shrink) {
    var all = DATA.valuation_samples;
    var global = globalLine(all);
    var subset = all.filter(function (p) { return p.category === category; });
    if (!subset.length) return { n: 0, slope: global.slope, intercept: global.intercept, shrink: 0 };
    var local = globalLine(subset);
    var countWeight = subset.length / (subset.length + 18);
    var weight = countWeight * local.sxx / (local.sxx + 1) * shrink;
    var slope = global.slope + (local.slope - global.slope) * weight;
    var center = global.intercept + global.slope * local.meanX;
    return { n: subset.length, slope: slope, intercept: center + countWeight * (local.meanY - center) - slope * local.meanX, shrink: weight };
  }

  function fittedValue(line, tvl) {
    var model = DATA.model_summary.valuation;
    var fitLog = line.intercept + line.slope * Math.log10(Math.max(1, tvl));
    return Math.max(1, Math.min(model.fitted_cap_usd, Math.pow(10, model.train_mean_log_mcap + model.prediction_k * (fitLog - model.train_mean_log_mcap))));
  }

  function oddsPredictors() {
    var recipe = DATA.model_summary.odds.selection.recipe;
    var terms = [recipe.age === 'piecewise' ? 'ln(age + 1) with hinges at 180, 365, and 730 days' : recipe.age === 'bands' ? 'age bands at 180, 365, and 730 days' : 'ln(age + 1)', 'missing-date flag'];
    if (recipe.tvl === 'absolute' || recipe.tvl === 'both') terms.push('ln(TVL)');
    if (recipe.tvl === 'relative' || recipe.tvl === 'both') terms.push('ln(TVL) minus its training-category median');
    if (recipe.growth) terms.push('7d growth minus its training-category median (clipped to ±100 points)');
    if (recipe.chains) terms.push('chain count');
    if (recipe.chain_identity) terms.push('chain flags for ' + DATA.model_summary.odds.numeric_features.filter(function (name) { return name.indexOf('chain:') === 0; }).map(function (name) { return name.slice(6); }).join(', '));
    if (recipe.age_tvl) terms.push('centered ln(age + 1) × centered ln(TVL)');
    if (recipe.categories) terms.push('category flags, pooling sectors with fewer than 15 training rows');
    return terms.join('; ') + '.';
  }

  function currentRows() {
    var q = state.q.trim().toLowerCase();
    var filtered = DATA.rows.filter(function (row) {
      if (state.category !== 'all' && (row.category || 'Other') !== state.category) return false;
      if (!q) return true;
      return [row.name, row.slug, row.category, (row.chains || []).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
    }).map(function (row) {
      var line = refit(row.model.valuation_category, state.shrink);
      var fitted = fittedValue(line, row.tvl_usd);
      var odds = sigmoid(logit(row.odds) + state.oddsShift);
      // The fit is recomputed even at defaults; implied USD retains the backend's unrounded odds.
      if (state.shrink === 1 && state.oddsShift === 0) return Object.assign({}, row, { lab_fit: Math.round(fitted), lab_odds: row.odds, lab_implied: row.implied_value_usd, lab_slope: line.slope });
      return Object.assign({}, row, { lab_fit: Math.max(1, Math.round(fitted)), lab_odds: odds, lab_implied: Math.max(1, Math.round(fitted * odds)), lab_slope: line.slope });
    });
    return filtered.sort(function (a, b) {
      var av, bv;
      if (state.sort === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (state.sort === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (state.sort === 'odds') { av = a.lab_odds; bv = b.lab_odds; }
      else if (state.sort === 'age') { av = a.age_days === null ? -Infinity : a.age_days; bv = b.age_days === null ? -Infinity : b.age_days; }
      else { av = a.lab_implied; bv = b.lab_implied; }
      if (av < bv) return -state.direction;
      if (av > bv) return state.direction;
      return a.rank - b.rank || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);
    });
  }

  function metricCell(label, value) {
    return '<div><span>' + esc(label) + '</span><b>' + esc(value) + '</b></div>';
  }

  function validationCard(title, metric, extraClass) {
    return '<article class="validation-card ' + (extraClass || '') + '"><div class="validation-title"><b>' + esc(title) + '</b><span>' + metric.test_rows + ' test</span></div>' +
      '<div class="metric-row">' + metricCell('AUC', metric.auc.toFixed(3)) + metricCell('Brier', metric.brier.toFixed(3)) + metricCell('P@40', metric.precision_at_40.toFixed(2)) + '</div></article>';
  }

  function economicsMarkup(economics, compact) {
    return '<div class="waterfall"><span>Gas <b>−' + fmt(economics.gas_fees_usd) + '</b></span><span>Slippage <b>−' + fmt(economics.slippage_usd) + '</b></span><span>T-bill carry <b>−' + fmt(economics.t_bill_yield_usd) + '</b></span>' +
      '<span>Net, no reward <b>−' + fmt(Math.abs(economics.net_vs_t_bill_without_reward_usd)) + '</b></span>' + (compact ? '' : '<span>Break-even incentive <b>' + fmt(economics.break_even_reward_usd) + '</b></span>') + '</div>';
  }

  function shellMarkup() {
    var data = DATA.integrity;
    var model = DATA.model_summary;
    var validation = DATA.validation;
    var scoreClass = data.self_check_score === 100 ? 'tag' : 'tag';
    var categoriesByComps = model.valuation.categories.slice().sort(function (a, b) { return b.n - a.n || a.category.localeCompare(b.category); });
    var fitRows = categoriesByComps.slice(0, 10).map(function (fit) {
      return '<tr><td>' + esc(fit.category) + '</td><td class="num">' + fit.n + '</td><td class="num">' + fit.slope.toFixed(2) + '</td><td class="num">' + fit.intercept.toFixed(2) + '</td><td class="num">' + (fit.shrinkage * 100).toFixed(0) + '%</td></tr>';
    }).join('');
    var pointRows = data.points.map(function (point, index) {
      return '<div class="point"><span>' + String(index + 1).padStart(2, '0') + ' · ' + esc(point.label) + '</span><b>' + point.passed + '/' + data.strict_pre_token + '</b></div>';
    }).join('');
    var checkItems = data.self_checks.map(function (check) {
      return '<div class="check-item ' + (check.passed ? '' : 'fail') + '"><i class="check-dot">' + (check.passed ? '✓' : '!') + '</i><span><b>' + esc(check.label) + '</b><br>' + esc(check.detail) + '</span></div>';
    }).join('');
    var noise = validation.noise_control;
    var farmCards = DATA.farm_top.map(function (item) {
      return '<article class="farm-card"><div class="farm-card-head"><b>#' + item.rank + ' · ' + esc(item.name) + '</b><span>' + fmt(item.economics.notional_usd) + ' test size</span></div>' +
        economicsMarkup(item.economics, true) + '<p>Break-even reward to beat the T-bill: <b class="num">' + fmt(item.economics.break_even_reward_usd) + '</b> · no reward forecast.</p>' +
        '<ol class="steps">' + item.steps.map(function (step) { return '<li>' + esc(step) + '</li>'; }).join('') + '</ol></article>';
    }).join('');
    return '<div class="app-shell">' +
      '<header class="masthead"><div class="brand"><div class="brand-mark">R/3</div><div><div class="brand-name">RADAR / RESEARCH</div><div class="brand-sub">Token launch intelligence · snapshot ' + esc(DATA.as_of) + '</div></div></div>' +
      '<div class="mast-meta"><span>MODEL <strong>RADAR-3</strong></span><span>INPUT <strong>SEALED</strong></span><span>MODE <strong>OFFLINE</strong></span></div></header>' +
      '<section class="hero"><div><p class="eyebrow">Token launch research terminal</p><h1>Find the next protocol worth a closer look.</h1><p class="hero-copy">A clean, source-bound ranking for protocols whose snapshot records <strong>no token identifiers</strong>. The implied value is a statistical estimate—not a price, launch forecast, or promise of rewards.</p></div>' +
      '<aside class="hero-stamp"><div class="stamp-row"><span>Snapshot date</span><b>' + esc(DATA.as_of) + '</b></div><div class="stamp-row"><span>Floor watchlist</span><b>' + DATA.watchlist_size + ' protocols · $' + (DATA.floor_usd / 1e6).toFixed(0) + 'M TVL</b></div><div class="stamp-row"><span>Category comps</span><b>' + model.valuation.comparator_count + ' positive-mcap rows</b></div><div class="stamp-row"><span>Parent field</span><b>not in 10-field input</b></div></aside></section>' +
      '<section class="kpis"><article class="kpi kpi-highlight"><div class="kpi-label">Board rows</div><div class="kpi-value">' + DATA.board_size + '</div><div class="kpi-note">40 watchlist + ' + data.early_rows + ' below-floor candidates</div></article>' +
      '<article class="kpi"><div class="kpi-label">Watchlist coverage</div><div class="kpi-value">' + data.watchlist_covered + '/' + DATA.watchlist_size + '</div><div class="kpi-note">All listed slugs remain visible</div></article>' +
      '<article class="kpi"><div class="kpi-label">Token-recorded excluded</div><div class="kpi-value">' + data.recorded_token_identifiers + '</div><div class="kpi-note">Strict gate requires all three token fields null</div></article>' +
      '<article class="kpi"><div class="kpi-label">Self-check</div><div class="kpi-value">' + data.self_check_score + '<span style="font-size:14px"> / 100</span></div><div class="kpi-note">' + data.self_checks.filter(function (check) { return check.passed; }).length + '/' + data.self_checks.length + ' build assertions passing</div></article></section>' +
      '<section class="panel" id="integrity"><div class="panel-head"><div><p class="eyebrow">01 / Integrity funnel</p><h2>Every exclusion is visible</h2><p>Pre-token requires null market cap, gecko_id, and symbol. Thirteen checks then remove versioned pools, excluded sectors, product names, exchange prefixes, malformed fields, and duplicate slugs.</p></div><span class="tag">' + esc(scoreClass) + ' · ' + data.self_check_score + ' / 100</span></div>' +
      '<div class="integrity-flow"><div class="flow-step"><b>' + data.total_protocols + '</b><span>protocols in sealed snapshot</span></div><div class="flow-arrow">→</div><div class="flow-step"><b>' + data.strict_pre_token + '</b><span>all token fields null</span></div><div class="flow-arrow">→</div><div class="flow-step"><b>' + data.integrity_clean + '</b><span>pass all 13 integrity checks</span></div><div class="flow-arrow">→</div><div class="flow-step final"><b>' + DATA.board_size + '</b><span>40 watchlist + ' + data.early_rows + ' clean early rows</span></div></div>' +
      '<div class="integrity-foot"><span><b>' + data.integrity_rejected + '</b> strict pre-token rows fail at least one integrity point; reasons overlap.</span><span><b>' + data.above_floor_off_watchlist + '</b> passing rows above the floor are omitted when not on the official watchlist.</span></div>' +
      '<div class="section-kicker" style="margin-top:15px">Integrity checks · pass count among strict pre-token records</div><div class="integrity-points">' + pointRows + '</div>' +
      '<p class="model-foot">' + esc(data.parent_metadata_note) + '</p></section>' +
      '<section class="grid-2"><article class="panel"><div class="panel-head"><div><p class="eyebrow">02 / Valuation engine</p><h2>Log–log fit, category by category</h2><p>Positive-market-cap comparators teach the value curve. Small sectors borrow strength from the global slope rather than pretending a tiny sample is precise.</p></div></div>' +
      '<div class="formula">category_fit_log10 = category intercept + category slope × log10(TVL)<br>' + esc(model.valuation.equation) + '<br>fitted value = 10^prediction_log10, capped at the training maximum<br>implied value = fitted value × P(mcap recorded | selected snapshot predictors)</div>' +
      '<div class="model-meta"><div class="mini-stat"><span>Global slope</span><b>' + model.valuation.global.slope.toFixed(3) + '</b></div><div class="mini-stat"><span>Prediction k · inner CV</span><b>' + model.valuation.prediction_k + '</b></div><div class="mini-stat"><span>Observed mcap cap</span><b>' + fmt(model.valuation.fitted_cap_usd) + '</b></div></div>' +
      '<div class="scroll-table" style="margin-top:12px"><table class="model-table"><thead><tr><th>Category</th><th>n</th><th>Slope</th><th>Intercept</th><th>Local weight</th></tr></thead><tbody>' + fitRows + '</tbody></table></div>' +
      '<p class="model-foot">' + esc(model.valuation.fit_definition) + ' Table shows the ten largest comparator sectors; every fitted sector is available in the detail/model lab.</p></article>' +
      '<article class="panel"><div class="panel-head"><div><p class="eyebrow">03 / Odds model</p><h2>Odds of a recorded market cap</h2><p>' + esc(model.odds.label) + ' Token identifiers and market cap are excluded from the predictors.</p></div></div>' +
      '<div class="validation-grid">' + validationCard('Random holdout · odds', validation.random.odds) + validationCard('Pooled walk-forward · odds', validation.walk_forward.odds) + validationCard('Hash features · control', noise.random, 'noise') + '</div>' +
      '<div class="model-meta"><div class="mini-stat"><span>Positive labels</span><b>' + model.odds.positives + ' / ' + (model.odds.positives + model.odds.negatives) + '</b></div><div class="mini-stat"><span>L2 penalty</span><b>' + model.odds.l2 + '</b></div><div class="mini-stat"><span>Odds noise check</span><b>' + (noise.failed_as_expected ? 'FAILED ✓' : 'REVIEW') + '</b></div></div>' +
      '<p class="model-foot">Valuation median factor error, random / pooled walk-forward: model ×' + validation.random.valuation.median_factor_error.toFixed(3) + ' / ×' + validation.walk_forward.valuation.median_factor_error.toFixed(3) + ' (' + validation.random.valuation.test_rows + ' / ' + validation.walk_forward.valuation.test_rows + ' held-out comparators); geometric-mean predictor ×' + noise.mean_random.median_factor_error.toFixed(3) + ' / ×' + noise.mean_walk_forward.median_factor_error.toFixed(3) + '; average of five hash-salt median errors ×' + noise.valuation_random.median_factor_error.toFixed(3) + ' / ×' + noise.valuation_walk_forward.median_factor_error.toFixed(3) + '. <b>' + (noise.valuation_beats_noise ? 'Valuation beats the geometric-mean predictor and the five-salt average on both splits.' : 'Valuation fails to beat both the geometric-mean predictor and the five-salt average on both splits; predictive value is unproven.') + '</b> Legacy single-salt errors ×' + noise.legacy_single_salt_random.median_factor_error.toFixed(3) + ' / ×' + noise.legacy_single_salt_walk_forward.median_factor_error.toFixed(3) + ' are comparison only. Small samples and sensitivity to the inner CV design still limit confidence.</p>' +
      '<p class="model-foot">Selected predictors: ' + esc(oddsPredictors()) + ' Four inner hash folds select the recipe and L2 from ' + model.odds.selection.candidates + ' combinations using training rows only. Best inner AUC: ' + model.odds.selection.inner_auc.toFixed(3) + ' for the full fit, ' + validation.random.odds_selection.inner_auc.toFixed(3) + ' within the random training sample. Held-out random AUC ' + validation.random.odds.auc.toFixed(4) + (validation.random.odds.auc < 0.70 ? ' remains below the internal 0.70 goal.' : ' meets the internal 0.70 goal.') + '</p>' +
      '<p class="model-foot">Walk-forward pools four expanding listing-date windows: each fits on earlier rows, tests the next quintile, and contributes each held-out prediction once (' + validation.walk_forward.odds.test_rows + ' rows, ' + validation.walk_forward.odds.positives + ' positives; ' + validation.walk_forward.excluded_undated + ' undated rows excluded). AUC, Brier, and P@40 are computed on the pooled predictions, not averaged across folds. Valuation nests earlier-only CV inside each temporal training set. Snapshot features are not historical observations, so this is not a future-launch backtest. Pooled hash-only odds AUC: ' + noise.walk_forward.auc.toFixed(3) + '. These are internal checks, not contest thresholds.</p></article></section>' +
      '<section class="panel" id="self-check"><div class="panel-head"><div><p class="eyebrow">04 / Self-check</p><h2>Evidence before ranking</h2><p>Assertions cover source hygiene, full watchlist coverage, board ordering, farm-plan bounds, and finite fitted models.</p></div><span class="tag">' + data.self_check_score + ' / 100</span></div><div class="check-grid">' + checkItems + '</div></section>' +
      '<section class="panel" id="board"><div class="panel-head"><div><p class="eyebrow">05 / The radar board</p><h2>Clean candidates · value × odds</h2><p>Search, filter, and sort the same rows emitted in board.json. Select any row for its fitted value, probability, and costed farm sequence.</p></div><span class="tag">' + DATA.board_size + ' rows · deterministic rank</span></div>' +
      '<div class="controls"><div class="field"><label for="q">Search protocol, slug, chain</label><input id="q" type="search" placeholder="Try a name or chain" value="' + esc(state.q) + '"></div><div class="field"><label for="category">Category filter</label><select id="category"><option value="all">All categories</option>' + categories.map(function (category) { return '<option value="' + esc(category) + '"' + (state.category === category ? ' selected' : '') + '>' + esc(category) + '</option>'; }).join('') + '</select></div><div class="field"><label for="sort">Sort rows by</label><select id="sort"><option value="value">Implied value</option><option value="tvl">TVL</option><option value="odds">Odds</option><option value="age">Age</option><option value="name">Name</option></select></div><div class="row-count" id="row-count"></div></div>' +
      '<div class="panel board-panel"><div class="scroll-table"><table class="board-table"><thead><tr><th>Rank</th><th>Protocol</th><th>TVL</th><th>7d</th><th>Age</th><th>Fitted</th><th>Odds</th><th>Implied value</th><th>Token record</th></tr></thead><tbody id="rows"></tbody></table></div><div id="empty" class="empty" hidden>No protocol matches these filters.</div></div></section>' +
      '<section class="panel" id="lab"><div class="panel-head"><div><p class="eyebrow">06 / Model lab</p><h2>Refit locally, change the assumptions</h2><p>The browser refits all ' + model.valuation.comparator_count + ' comparators with the same prediction k=' + model.valuation.prediction_k + '. Defaults reproduce board fitted values. Adjust local slope trust to explore sensitivity; odds shift is a separate what-if.</p></div><span class="tag">browser-side refit</span></div>' +
      '<div class="lab-grid"><div><div class="slider-row"><div class="slider-label"><label for="shrink">Category slope trust</label><b id="shrink-value">100%</b></div><input id="shrink" type="range" min="0" max="150" value="100"></div><div class="slider-row"><div class="slider-label"><label for="odds-shift">Odds shift · logit points</label><b id="odds-value">0.00</b></div><input id="odds-shift" type="range" min="-200" max="200" value="0"></div></div>' +
      '<div class="lab-result"><strong id="lab-title">Live model uses category and prediction shrinkage</strong><p id="lab-copy">The fit uses all comparator rows in this file. No request leaves the page.</p><div class="lab-kpis" id="lab-kpis"></div></div></div></section>' +
      '<section class="panel" id="farm"><div class="panel-head"><div><p class="eyebrow">07 / Farm plan · top ten</p><h2>Budget the downside first</h2><p>Each row shows a cost waterfall and eight practical steps. Gas, slippage, capital carry, and T-bill return are transparent assumptions; unknown rewards remain zero in the baseline.</p></div><span class="tag">net / active hour vs T-bill</span></div><div class="farm-grid">' + farmCards + '</div></section>' +
      '<section class="panel" id="bias"><div class="panel-head"><div><p class="eyebrow">08 / Limits & bias</p><h2>Read the estimate with its blind spots</h2><p>The ranking is a research shortlist, not financial advice or an airdrop forecast.</p></div></div><div class="bias-grid"><div class="bias"><b>Survivorship in comparators</b><span>Token projects with positive market caps are survivors; failed, abandoned, or unlisted launches are underrepresented. Sector fits can be optimistic.</span></div><div class="bias"><b>One frozen observation</b><span>TVL and 7d change are a single snapshot. Relative growth reduces broad market drift but cannot remove a short-window regime shock.</span></div><div class="bias"><b>Missing lineage & incentives</b><span>Parent protocol, contract safety, eligibility, future dilution, and announced reward programs are absent. The sealed file cannot prove a token does not exist.</span></div></div><p class="model-foot">A protocol with null token identifiers is described as “not recorded in this snapshot,” never as confirmed tokenless. The T-bill and fee assumptions are illustrative scenario inputs only.</p></section>' +
      '<footer class="footer"><span>RADAR-3 · deterministic snapshot build · no network requests</span><span>Source: sealed protocol index · ' + esc(DATA.as_of) + '</span></footer>' +
      '<div id="detail-backdrop" class="detail-backdrop" hidden></div><aside id="detail" class="detail" hidden aria-label="Protocol detail"></aside></div>';
  }

  function rowMarkup(row, maxValue) {
    var growthClass = row.change_7d === null ? '' : row.change_7d >= 0 ? ' style="color:var(--green)"' : ' style="color:var(--red)"';
    var width = Math.max(4, Math.round(row.lab_implied / Math.max(1, maxValue) * 100));
    return '<tr data-slug="' + esc(row.slug) + '" tabindex="0"><td class="row-rank">' + row.rank + '</td><td><div class="protocol-name">' + esc(row.name) + '</div><div class="protocol-sub">' + esc(row.category || 'Other') + ' · ' + esc((row.chains || []).slice(0, 2).join(', ') || 'chain not listed') + '</div></td>' +
      '<td class="num">' + fmt(row.tvl_usd) + '</td><td class="num"' + growthClass + '>' + pct(row.change_7d) + '</td><td class="num">' + age(row.age_days) + '</td><td class="num">' + fmt(row.lab_fit) + '</td><td><span class="odds-pill">' + (row.lab_odds * 100).toFixed(1) + '%</span></td><td class="value-cell"><div class="value-line"><span class="value-bar"><i style="width:' + width + '%"></i></span><b class="num">' + fmt(row.lab_implied) + '</b></div></td><td><span class="status-pill">● null / null</span></td></tr>';
  }

  function renderRows() {
    var tbody = document.getElementById('rows');
    var list = currentRows();
    var maximum = list.length ? list[0].lab_implied : 1;
    tbody.innerHTML = list.map(function (row) { return rowMarkup(row, maximum); }).join('');
    document.getElementById('row-count').textContent = list.length + ' / ' + DATA.board_size + ' rows';
    document.getElementById('empty').hidden = list.length !== 0;
    tbody.querySelectorAll('tr').forEach(function (tr) {
      tr.addEventListener('click', function () { openDetail(tr.getAttribute('data-slug')); });
      tr.addEventListener('keydown', function (event) { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openDetail(tr.getAttribute('data-slug')); } });
    });
    updateLab(list);
  }

  function updateLab(list) {
    var value = state.shrink * 100;
    document.getElementById('shrink-value').textContent = value.toFixed(0) + '%';
    document.getElementById('odds-value').textContent = state.oddsShift.toFixed(2);
    var sample = list[0] || DATA.rows[0];
    var line = refit(sample.model.valuation_category, state.shrink);
    document.getElementById('lab-title').textContent = sample.model.valuation_category + ' refit: slope ' + line.slope.toFixed(3) + ' · n=' + line.n;
    document.getElementById('lab-copy').textContent = 'For ' + sample.name + ', this fit yields ' + fmt(sample.lab_fit) + ' × odds ' + (sample.lab_odds * 100).toFixed(1) + '% = ' + fmt(sample.lab_implied) + '. Drag either control to recompute the table.';
    document.getElementById('lab-kpis').innerHTML = '<span>category intercept ' + line.intercept.toFixed(3) + '</span><span>local slope weight ' + (line.shrink * 100).toFixed(0) + '%</span><span>prediction k ' + DATA.model_summary.valuation.prediction_k + ' · ' + DATA.valuation_samples.length + ' comps</span>';
  }

  function detailMarkup(row) {
    var e = row.farm_economics;
    return '<div class="detail-head"><div><p class="eyebrow">Rank ' + row.rank + ' / ' + DATA.board_size + ' · detail</p><h2>' + esc(row.name) + '</h2><div class="detail-sub">' + esc(row.category || 'Other') + ' · ' + esc((row.chains || []).join(', ') || 'chain not listed') + '</div></div><button class="close" id="close-detail" type="button">Close</button></div>' +
      '<section class="detail-section"><h3>Value decomposition</h3><div class="decomp"><div><span>TVL input</span><b>' + fmt(row.tvl_usd) + '</b></div><div><span>Category fit n</span><b>' + row.model.valuation_n + '</b></div><div><span>Fitted value</span><b>' + fmt(row.fitted_value_usd) + '</b></div><div><span>Token odds</span><b>' + (row.odds * 100).toFixed(2) + '%</b></div><div><span>7d vs category median</span><b>' + pct(row.model.growth_vs_category_median_pct) + ' pts</b></div><div><span>Age / chain count</span><b>' + age(row.age_days) + ' / ' + row.model.chain_count + '</b></div><div><span>Implied value</span><b>' + fmt(row.implied_value_usd) + '</b></div><div><span>Recorded token fields</span><b>null / null / null</b></div></div><p class="model-foot">Estimate = category log–log value shrunk toward the training mean with k=' + DATA.model_summary.valuation.prediction_k + ', then multiplied by logistic probability. The token record is incomplete evidence, not proof that no token exists.</p></section>' +
      '<section class="detail-section"><h3>Cost waterfall · 30-day scenario</h3><div class="farm-cost"><div class="farm-cost-title">No reward assumed · comparison benchmark 4.2% APY</div>' + economicsMarkup(e, false) + '<div class="waterfall" style="margin-top:8px"><span>Net/hour no reward <b>−' + fmt(Math.abs(e.net_per_hour_without_reward_usd)) + '</b></span><span>T-bill / active hour <b>+' + fmt(e.t_bill_per_active_hour_usd) + '</b></span><span>Break-even incentive <b>' + fmt(e.break_even_reward_usd) + '</b></span></div></div><p class="model-foot">' + esc(e.assumptions) + '</p></section>' +
      '<section class="detail-section"><h3>Eight-step farm sequence</h3><ol class="steps">' + row.farm_steps.map(function (step) { return '<li>' + esc(step) + '</li>'; }).join('') + '</ol></section>';
  }

  function openDetail(slug) {
    var row = DATA.rows.find(function (item) { return item.slug === slug; });
    if (!row) return;
    state.selected = slug;
    writeHash();
    var aside = document.getElementById('detail');
    var backdrop = document.getElementById('detail-backdrop');
    aside.innerHTML = detailMarkup(row);
    aside.hidden = false;
    backdrop.hidden = false;
    document.getElementById('close-detail').addEventListener('click', closeDetail);
    backdrop.addEventListener('click', closeDetail, { once: true });
  }

  function closeDetail() {
    state.selected = null;
    document.getElementById('detail').hidden = true;
    document.getElementById('detail-backdrop').hidden = true;
    writeHash();
  }

  function bind() {
    var q = document.getElementById('q');
    var category = document.getElementById('category');
    var sort = document.getElementById('sort');
    q.addEventListener('input', function () { state.q = q.value; writeHash(); renderRows(); });
    category.addEventListener('change', function () { state.category = category.value; writeHash(); renderRows(); });
    sort.addEventListener('change', function () { state.sort = sort.value; state.direction = -1; renderRows(); });
    document.getElementById('shrink').addEventListener('input', function (event) { state.shrink = Number(event.target.value) / 100; renderRows(); });
    document.getElementById('odds-shift').addEventListener('input', function (event) { state.oddsShift = Number(event.target.value) / 100; renderRows(); });
    document.addEventListener('keydown', function (event) { if (event.key === 'Escape' && !document.getElementById('detail').hidden) closeDetail(); });
  }

  function render() {
    root.innerHTML = shellMarkup();
    var shell = root.querySelector('.app-shell');
    shell.insertBefore(document.getElementById('board'), document.getElementById('integrity'));
    bind();
    renderRows();
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('hashchange', function () { readHash(); render(); });
})();
