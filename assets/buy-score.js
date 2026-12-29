// The Buy Score on a game page (scoreBox in lib/pages/game.mjs) and the ranked picks on a state or price page (picksBox in
// lib/pages/picks.mjs), fetched only when the visitor asks. Neither is ever in the page itself, so the ranking cannot be read off the HTML (docs/context/website.md, the data rule).
//
// Without JavaScript, or if the request fails, the button is a plain link to the same thing in the app.
//
// Events:
//   buy_score_show   the score was shown (state, game_number)
//   buy_score_error  it could not be loaded, so the button stays usable and the app's link appears beside it
//   ranked_picks_show, ranked_picks_error  the same two for the picks (state, and price on a price page)
//   premium_cta      the offer under it was tapped (placement game_score, state_picks or price_picks, with _new when signed out; counted by the page's own click listener)
(function () {
  var box = document.querySelector('.score-box');
  if (!box || !window.fetch) return;

  // BEST_VALUE_SCORE and getBuyScoreLabel in the app's utils/buyScore.ts; test/buy-score.test.mjs holds the two together.
  var LABELS = [[80, 'Best Value'], [61, 'Good Value'], [41, 'Average'], [31, 'Below Avg'], [0, 'Poor Value']];

  // The app's own sentences: AVOID in GameDetailScreen.tsx, LAUNCH_EV_NOTE and LATE_GAME_EV_NOTE in utils/formatting.ts.
  var AVOID = 'Poor prize-to-odds ratio detected by our algorithm.';
  var LAUNCH = "Worked out from the prize odds as printed, before any prizes were claimed. The state doesn't publish enough to work out today's figure.";
  var LATE = 'Late in a game, some prizes still listed are on tickets already sold, so the real figure is likely lower.';
  var LATE_TICKETS_LEFT = 15;
  // By how the payout was worked out (EvMethods.cs); '' where it comes from today's own counts.
  var NOTES = {
    PerTier: LAUNCH,
    Launch: LAUNCH,
    Aggregate: 'This score is an estimate: the payout is worked out from the state’s total of unclaimed prizes, not a count for each prize.',
    Heuristic: 'This score is an estimate: the state publishes no odds for this game, so they were approximated from the ticket price.',
    Remaining: ''
  };

  var link = box.querySelector('a[data-ga-event=app_cta]');   // not the "Buy Score" link in the sentence above it
  var result = box.querySelector('.score-result');
  var offer = box.querySelector('.score-offer');
  var api = box.getAttribute('data-api');
  var picks = !box.hasAttribute('data-game');
  var about = { state: box.getAttribute('data-state') };
  var tier = box.getAttribute('data-tier');   // "$20" on a price page: rank only those tickets
  if (!picks) about.game_number = box.getAttribute('data-game');
  if (tier) about.price = tier;

  var button = document.createElement('button');
  button.type = 'button';
  button.className = 'appbtn';
  button.textContent = picks ? 'Show today’s top ' + box.getAttribute('data-name') + ' pick' : 'Show the Buy Score';
  link.hidden = true;
  link.parentNode.insertBefore(button, link);

  function track(name) { if (window.gtag) window.gtag('event', name, about); }
  function get(path) {
    return fetch(api + path, { credentials: 'include' }).then(function (r) {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    });
  }
  function add(tag, text) {
    var el = document.createElement(tag);
    el.textContent = text;
    result.appendChild(el);
  }
  function label(score) {
    return LABELS.filter(function (l) { return score >= l[0]; })[0][1];
  }

  // What the value part of the score rests on, where it is not a figure for today's tickets.
  function caveat(game) {
    if (game.expectedValue == null) return 'The state does not publish enough to work out a payout, so the value part uses the Top-Prize Outlook: top prizes left, odds and prize size.';
    if (game.evMethod === 'Remaining' && game.inventoryRemaining != null && game.inventoryRemaining <= LATE_TICKETS_LEFT) return LATE;
    return NOTES[game.evMethod] || '';
  }

  function showGame(game) {
    if (typeof game.buyScore !== 'number') throw new Error('no score');
    result.textContent = '';
    add('b', game.buyScore + ' out of 100');
    add('span', label(game.buyScore));
    if (game.isAvoid) add('p', 'Skip this game: ' + (game.avoidReason || AVOID));
    var note = caveat(game);
    if (note) add('p', note);
  }

  // Each game links to its own page here, found by its number in the page's table; a game the page does not list yet
  // (added since the last build) opens in the app.
  function showPicks(body) {
    if (!body.data || !body.data.length) throw new Error('no picks');
    result.textContent = '';
    var list = document.createElement('ol');
    body.data.forEach(function (game) {
      var here = document.querySelector('a[data-game="' + CSS.escape(game.gameNumber) + '"]');
      var item = document.createElement('li');
      var name = document.createElement('a');
      name.href = here ? here.href : box.getAttribute('data-app') + '/game/' + about.state.toLowerCase() + '/' + encodeURIComponent(game.gameNumber);
      name.textContent = game.gameName;
      var figures = document.createElement('span');
      figures.textContent = (game.priceTier ? game.priceTier + ' ticket · ' : '') + 'Buy Score ' + game.buyScore + ', ' + label(game.buyScore);
      item.appendChild(name);
      item.appendChild(figures);
      list.appendChild(item);
    });
    result.appendChild(list);
  }

  function me() { return get('/v1/me').catch(function () { return null; }); }   // null: signed out

  // A free visitor's page asks only for the picks the free app shows, so the rest never reach the browser unpaid for.
  function load() {
    var state = about.state.toLowerCase();
    if (!picks) return Promise.all([get('/v1/games/' + state + '/' + encodeURIComponent(about.game_number)), me()]);
    return me().then(function (user) {
      var limit = box.getAttribute(user && user.isPremium ? 'data-premium' : 'data-free');
      return get('/v1/best/' + state + '?limit=' + limit + (tier ? '&priceTier=' + encodeURIComponent(tier) : '')).then(function (body) { return [body, user]; });
    });
  }

  function finish(user) {
    button.hidden = true;
    link.hidden = false;
    if (!tier) link.textContent = picks ? 'Open ' + box.getAttribute('data-name') + ' in the app →' : 'See what makes up the score →';
    offer.hidden = !!(user && user.isPremium);
    offer.querySelector('[data-for=signed-out]').hidden = !!user;
    offer.querySelector('[data-for=signed-in]').hidden = !user;
    track(picks ? 'ranked_picks_show' : 'buy_score_show');
  }

  button.addEventListener('click', function () {
    button.disabled = true;
    result.textContent = 'Loading…';
    load().then(function (r) {
      (picks ? showPicks : showGame)(r[0]);
      finish(r[1]);
    }).catch(function () {
      result.textContent = picks ? 'The picks did not load. Try again, or open them in the app.'
        : 'The score did not load. Try again, or open this game in the app.';
      button.disabled = false;
      link.hidden = false;
      track(picks ? 'ranked_picks_error' : 'buy_score_error');
    });
  });
})();
