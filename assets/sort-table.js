// Sortable state tables (lib/pages/state.mjs). Without JavaScript the table keeps its server order, biggest top prize
// first, so nothing here is required to read it.
//
// A header opts in with data-sort="text" or data-sort="num", and data-first="asc|desc" for its first click (shortest
// odds and lowest price read first; biggest prize and most top prizes left read first). A numeric cell carries its
// value in data-v, and an empty data-v is a figure the state does not publish: it sorts LAST in both directions,
// because a blank is not a zero and must never lead a list.
//
// Events: table_sort { column } — which orders people actually use.
(function () {
  var tables = document.querySelectorAll('table[data-sortable]');
  for (var t = 0; t < tables.length; t++) setUp(tables[t]);

  function setUp(table) {
    var heads = table.querySelectorAll('th[data-sort]');
    var body = table.tBodies[0];
    if (!body) return;
    var server = Array.prototype.slice.call(body.rows);
    for (var i = 0; i < heads.length; i++) wrap(heads[i]);

    function wrap(th) {
      var button = document.createElement('button');
      button.type = 'button';
      while (th.firstChild) button.appendChild(th.firstChild);
      th.appendChild(button);
      button.addEventListener('click', function () {
        var current = th.getAttribute('aria-sort');
        var dir = current ? (current === 'ascending' ? 'descending' : 'ascending')
          : (th.getAttribute('data-first') === 'desc' ? 'descending' : 'ascending');
        sortBy(th, dir);
        if (window.gtag) window.gtag('event', 'table_sort', { column: button.textContent.trim() });
      });
    }

    function sortBy(th, dir) {
      var col = Array.prototype.indexOf.call(th.parentNode.children, th);
      var numeric = th.getAttribute('data-sort') === 'num';
      var sign = dir === 'ascending' ? 1 : -1;
      // Keyed on the SERVER's position, so equal values keep the page's own order whatever was clicked before.
      var keyed = server.map(function (row, at) {
        var cell = row.cells[col];
        var raw = numeric ? cell.getAttribute('data-v') : cell.textContent.trim().toLowerCase();
        return { row: row, at: at, blank: raw === null || raw === '', v: numeric ? parseFloat(raw) : raw };
      });
      keyed.sort(function (a, b) {
        if (a.blank !== b.blank) return a.blank ? 1 : -1;
        if (!a.blank && a.v !== b.v) return (a.v < b.v ? -1 : 1) * sign;
        return a.at - b.at;
      });
      for (var k = 0; k < keyed.length; k++) body.appendChild(keyed[k].row);
      for (var h = 0; h < heads.length; h++) heads[h].removeAttribute('aria-sort');
      th.setAttribute('aria-sort', dir);
    }
  }
})();
