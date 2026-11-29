// One PDF render at a time.
//
// Every PDF (preview, download, emailed copy) starts a heavy helper program:
// LibreOffice for the Word designs, WeasyPrint for the designer ones. Each
// LibreOffice run builds a fresh profile and can take a few hundred MB. On our
// small Render plan, two or three of those at once (preview + page count +
// download + the emailed copy) ran the server out of memory, it restarted, and
// people saw "502 Bad Gateway" (29 Nov 2026). Queuing them keeps memory flat;
// each render only takes a few seconds, so the wait is short.
let chain = Promise.resolve();
let waiting = 0;

function enqueue(fn) {
  waiting++;
  const run = chain.then(() => fn()).finally(() => { waiting--; });
  chain = run.catch(() => {}); // a failed render must never block the next one
  return run;
}

function queueLength() { return waiting; }

module.exports = { enqueue, queueLength };
