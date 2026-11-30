/**
 * uikit/messages.js
 *
 * Messages to the user: the command-line log (last three lines).
 */



/* command line */
const hist = [];
function log(t, err) {
  if (!t) return;
  hist.push({ t, err });
  if (hist.length > 40) hist.shift();
  $('#hist').innerHTML = hist
    .slice(-3)
    .map(h => `<div class="${h.err ? 'err' : ''}">${esc(h.t)}</div>`)
    .join('');
}

