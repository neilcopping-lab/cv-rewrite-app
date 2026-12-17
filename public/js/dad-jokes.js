// Dad jokes while the CV is being written (Neil's idea, 17 Dec 2026).
// A pop-up asks first. Yes: jokes, one at a time, press for the punchline.
// No: a big smiley and "Oh, that's a shame. I spent ages writing these."
// To change a joke, edit the list: the set-up first, then the punchline.
(function (root) {
  "use strict";
  var JOKES = [
    ["Why did the CV go to the gym?", "It wanted stronger verbs."],
    ["What did the interviewer say to the clock?", "Tell me about a time."],
    ["Why did the scarecrow get promoted?", "He was outstanding in his field."],
    ["What's a comquat's favourite interview question?", "Where do you see yourself in five pips?"],
    ["Why did the pencil get the job?", "It had a good point."],
    ["Why did the recruiter bring a ladder to work?", "To reach the high-fliers."],
    ["How did the orange ace the interview?", "It really concentrated."],
    ["What does a cover letter wear in the rain?", "An envelope."],
    ["Why did the spider get the IT job?", "It was already a web designer."],
    ["Why was the broom late for work?", "It overswept."],
    ["How did the barber get to the interview so fast?", "He knew a short cut."],
    ["Why did the stapler make team leader?", "It held everything together."],
    ["Why does everyone want to hire the baker?", "He's on a roll."],
    ["What do you call a factory that makes perfectly OK things?", "A satisfactory."],
    ["Why did the calendar never miss a deadline?", "Its days were numbered."],
    ["Why did the coffee call the police?", "It got mugged."],
    ["What do you call a fish with no eyes?", "Fsh."],
    ["What's brown and sticky?", "A stick."],
    ["Why don't eggs tell jokes?", "They'd crack each other up."],
    ["What do you call a bear with no teeth?", "A gummy bear."],
    ["How do you organise a party in space?", "You planet."],
    ["Why did the bicycle fall over?", "It was two tired."],
    ["What do you call cheese that isn't yours?", "Nacho cheese."],
    ["Why can't your nose be twelve inches long?", "Because then it would be a foot."],
    ["What do you call a man with a seagull on his head?", "Cliff."],
    ["What did the sea say to the beach?", "Nothing. It just waved."],
    ["Why did the tomato go red?", "It saw the salad dressing."],
    ["What do you call a sleeping dinosaur?", "A dino-snore."],
    ["How does a penguin build its house?", "Igloos it together."],
    ["Why did the golfer pack two pairs of trousers?", "In case he got a hole in one."],
    ["What do you call a tin opener that doesn't work?", "A can't opener."],
    ["I'm reading a book about anti-gravity.", "I can't put it down."],
    ["Did you hear about the explosion at the cheese factory?", "There was nothing left but de Brie."],
    ["Why was the maths book so sad?", "It had too many problems."],
    ["What did one wall say to the other wall?", "I'll meet you at the corner."],
    ["Why do bees have sticky hair?", "They use honeycombs."],
    ["What do you call a line of rabbits walking backwards?", "A receding hare line."],
    ["I had a great joke about paper.", "Never mind. It's tearable."],
    ["How do you make a tissue dance?", "Put a little boogie in it."],
    ["What do you call a dog that does magic?", "A labracadabrador."],
    ["What's orange and sounds like a parrot?", "A carrot."],
    ["Why can't you hear a pterodactyl in the loo?", "Because the P is silent."],
    ["What did the grape do when someone stood on it?", "It let out a little wine."],
    ["Why did the chicken join the band?", "It already had the drumsticks."],
    ["What do you give a poorly lemon?", "Lemon-aid."],
    ["Which side of a duck has the most feathers?", "The outside."],
    ["Where do cows go on a Friday night?", "The moo-vies."],
    ["What do you call a pony with a cough?", "A little hoarse."],
    ["I know a brilliant joke about lifts.", "It works on so many levels."],
    ["What's the best thing about Switzerland?", "No idea, but the flag's a big plus."]
  ];
  if (typeof module === "object" && module.exports) { module.exports = { JOKES: JOKES }; return; }

  var SEEN = "cv-jokes-seen", NO = "cv-jokes-no";
  function get(k) { try { return sessionStorage.getItem(k); } catch (_) { return null; } }
  function set(k, v) { try { sessionStorage.setItem(k, v); } catch (_) {} }

  // The face: smiling, laughing or rolling its eyes.
  function face(mood, size) {
    var eyes = mood === "laugh"
      ? '<path d="M44 58q9-13 18 0M78 58q9-13 18 0" fill="none" stroke="#17191C" stroke-width="6" stroke-linecap="round"/>'
      : mood === "groan"
        ? '<circle cx="53" cy="56" r="11" fill="#fff"/><circle cx="87" cy="56" r="11" fill="#fff"/><circle cx="55" cy="49" r="5" fill="#17191C"/><circle cx="89" cy="49" r="5" fill="#17191C"/>'
        : '<circle cx="53" cy="56" r="7" fill="#17191C"/><circle cx="87" cy="56" r="7" fill="#17191C"/>';
    var mouth = mood === "laugh"
      ? '<path d="M38 78h64a32 32 0 0 1-64 0z" fill="#17191C"/><path d="M52 101a24 24 0 0 1 36 0 32 32 0 0 1-36 0z" fill="#F25C54"/>'
      : mood === "groan" ? '<path d="M50 95q20-12 40 0" fill="none" stroke="#17191C" stroke-width="7" stroke-linecap="round"/>'
        : '<path d="M38 80q32 38 64 0" fill="none" stroke="#17191C" stroke-width="8" stroke-linecap="round"/>';
    return '<svg class="dj-face" width="' + size + '" height="' + size + '" viewBox="0 0 140 140" aria-hidden="true"><path d="M72 16q4-16 26-14-4 16-26 14z" fill="#1F6B45"/><circle cx="70" cy="74" r="60" fill="#FF8A1F"/>' + eyes + mouth + "</svg>";
  }

  var CSS = ".dj{width:min(560px,calc(100vw - 24px));max-height:calc(100vh - 24px);border:0;border-radius:22px;padding:0;background:#FFF8EE;color:#17191C;font:17px/1.5 'DM Sans',system-ui,sans-serif;box-shadow:0 30px 80px rgba(23,25,28,.4)}" +
    ".dj::backdrop{background:rgba(23,25,28,.6)}.dj *{box-sizing:border-box}" +
    ".dj-in{padding:26px 26px 24px;text-align:center}" +
    ".dj h2{font:800 clamp(25px,5.4vw,34px)/1.12 'Bricolage Grotesque','DM Sans',sans-serif;letter-spacing:-.015em;margin:12px 0 8px;color:#17191C;text-transform:none}" +
    ".dj p{margin:0 0 6px;color:#3D4046}" +
    ".dj-face{display:block;margin:0 auto}" +
    ".dj-acts{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:20px}" +
    ".dj-b{font:700 17px/1.2 'DM Sans',system-ui,sans-serif;min-height:50px;padding:13px 22px;border-radius:999px;border:2px solid #17191C;background:#fff;color:#17191C;cursor:pointer}" +
    ".dj-b:hover{background:#FFE9CF}.dj-b.dj-main{background:#1F6B45;border-color:#1F6B45;color:#fff}.dj-b.dj-main:hover{background:#17553A}" +
    ".dj :focus-visible{outline:3px solid #FF8A1F;outline-offset:3px}" +
    ".dj-top{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:15px;color:#5B5F66;text-align:left}" +
    ".dj-x{font:600 15px/1 'DM Sans',system-ui,sans-serif;background:none;border:0;color:#17191C;text-decoration:underline;cursor:pointer;min-height:44px;padding:0 4px}" +
    ".dj-joke{min-height:150px;display:flex;flex-direction:column;justify-content:center}" +
    ".dj-punch{font:800 clamp(22px,5vw,29px)/1.2 'Bricolage Grotesque','DM Sans',sans-serif!important;color:#B44E00!important;margin:8px 0 0!important}" +
    ".dj-wait{height:8px;border-radius:99px;background:#F0DFC6;overflow:hidden;margin-top:22px}.dj-wait i{display:block;height:100%;width:0;background:#FF8A1F;transition:width .4s linear}" +
    ".dj-note{font-size:15px;margin-top:8px!important;color:#5B5F66!important}" +
    ".dj-ready{background:#1F6B45;border-radius:14px;padding:14px 16px;margin-top:20px;display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;justify-content:center;color:#fff}.dj-ready strong{font-size:18px}.dj-ready .dj-b{border-color:#fff}" +
    ".dj-open{font:700 15px/1.2 'DM Sans',system-ui,sans-serif;margin-top:12px;min-height:44px;padding:10px 18px;border-radius:999px;border:2px solid #17191C;background:#fff;color:#17191C;cursor:pointer}.dj-open:hover{background:#FFE9CF}" +
    "@media(max-width:480px){.dj-in{padding:20px 16px 18px}.dj-acts .dj-b{flex:1 1 40%}}" +
    "@media(prefers-reduced-motion:no-preference){.dj-pop .dj-face{animation:djpop .5s cubic-bezier(.3,1.6,.5,1)}.dj-punch{animation:djin .28s ease-out}@keyframes djpop{0%{transform:scale(.3) rotate(-25deg)}100%{transform:none}}@keyframes djin{0%{transform:translateY(10px);opacity:0}100%{transform:none;opacity:1}}}";

  // Called when a long write starts. Gives back { done, fail, tick }.
  function start(host) {
    var d = null, view = "", ready = false, over = false, pct = 0, laughs = 0, groans = 0, t = 0, shame = 0, opener = null;
    var order = [];
    var last = -1;
    if (!window.HTMLDialogElement || !HTMLDialogElement.prototype.showModal) return { done: function () {}, fail: function () {}, tick: function () {} };
    if (!document.getElementById("dj-css")) { var st = document.createElement("style"); st.id = "dj-css"; st.textContent = CSS; document.head.appendChild(st); }

    function deal() { // a fresh joke each time; nobody hears one twice until they've had all 50
      var seen = {}; (get(SEEN) || "").split(",").forEach(function (n) { if (n !== "") seen[n] = 1; });
      order = JOKES.map(function (_, i) { return i; }).filter(function (i) { return !seen[i]; });
      if (!order.length) return null;
      last = order[Math.floor(Math.random() * order.length)];
      set(SEEN, Object.keys(seen).concat(last).join(","));
      return JOKES[last];
    }
    function make() {
      if (!d) {
        d = document.createElement("dialog"); d.className = "dj"; d.setAttribute("aria-labelledby", "dj-h");
        d.addEventListener("close", function () { clearTimeout(shame); view = ""; if (!over) addOpener(); });
        document.body.appendChild(d);
      }
    }
    function close() { if (d && d.open) d.close(); }
    function paint(v, html) { make(); view = v; d.innerHTML = '<div class="dj-in dj-pop">' + html + "</div>"; if (!d.open) d.showModal(); d.scrollTop = 0; bar(); }
    function on(sel, fn) { var b = d.querySelector(sel); if (b) b.onclick = fn; return b; }
    function addOpener() {
      if (opener || !host || !document.body.contains(host)) return;
      opener = document.createElement("button"); opener.type = "button"; opener.className = "dj-open"; opener.textContent = "Tell me a dad joke";
      opener.onclick = function () { yes(); }; host.appendChild(opener);
    }
    function bar() { var i = d && d.querySelector(".dj-wait i"); if (i) i.style.width = pct + "%"; }
    var waitBar = '<div class="dj-wait"><i></i></div><p class="dj-note">We\'re writing your CV. We\'ll shout when it\'s ready.</p>';

    function ask() {
      paint("ask", face("smile", 110) + '<h2 id="dj-h">Fancy some dad jokes while you wait?</h2><p>Your CV usually takes 3 to 5 minutes. We\'ve got 50 jokes. None of them are good.</p>' +
        '<div class="dj-acts"><button type="button" class="dj-b dj-main" data-y>Yes, go on then</button><button type="button" class="dj-b" data-n>No, thanks</button></div>');
      on("[data-y]", yes); on("[data-n]", no);
    }
    function no() {
      set(NO, "1");
      paint("no", face("smile", 210) + '<h2 id="dj-h">Oh, that\'s a shame. I spent ages writing these.</h2>' +
        '<div class="dj-acts"><button type="button" class="dj-b" data-c>Close</button><button type="button" class="dj-b" data-y>Oh, go on then</button></div>');
      on("[data-c]", close).focus(); on("[data-y]", yes);
      shame = setTimeout(function () { if (view === "no") close(); }, 8000);
    }
    function yes() { clearTimeout(shame); set(NO, ""); joke("smile"); }
    function score() { return laughs + groans ? "Laughs " + laughs + ", groans " + groans : "Dad jokes"; }
    function joke(mood) {
      var j = deal(), top = '<div class="dj-top"><span>' + score() + '</span><button type="button" class="dj-x" data-c>Close</button></div>';
      if (!j) {
        paint("end", top + face("laugh", 120) + '<h2 id="dj-h">That\'s all 50. You\'ve had the lot.</h2><p>Laughs ' + laughs + ", groans " + groans + ". We'll take that.</p>" + (ready ? readyBox() : waitBar));
        on("[data-c]", close); on("[data-go]", close); return;
      }
      paint("joke", top + face(mood || "smile", 84) + '<div class="dj-joke"><h2 id="dj-h"></h2><div aria-live="polite" data-p></div></div><div class="dj-acts" data-acts><button type="button" class="dj-b dj-main" data-tell>Go on, tell me</button></div><div data-foot>' + (ready ? readyBox() : waitBar) + "</div>");
      d.querySelector("#dj-h").textContent = j[0];
      on("[data-c]", close); on("[data-go]", close);
      on("[data-tell]", function () {
        var p = document.createElement("p"); p.className = "dj-punch"; p.textContent = j[1]; d.querySelector("[data-p]").appendChild(p);
        d.querySelector("[data-acts]").innerHTML = '<button type="button" class="dj-b" data-ha>Ha! Another</button><button type="button" class="dj-b" data-ugh>Groan. Another</button>';
        on("[data-ha]", function () { laughs++; joke("laugh"); }).focus();
        on("[data-ugh]", function () { groans++; joke("groan"); });
      }).focus();
    }
    function readyBox() { return '<div class="dj-ready" role="status"><strong>Your CV\'s ready.</strong><button type="button" class="dj-b" data-go>Show me my CV</button></div>'; }

    if (get(NO)) addOpener(); // they've said no once: don't ask again, just leave the button
    else t = setTimeout(ask, 1500);

    return {
      tick: function (p) { pct = p; bar(); },
      // The CV is ready. Never whisk it away mid-joke: say so and let them choose.
      done: function () {
        clearTimeout(t); over = true; ready = true;
        if (opener) opener.remove();
        if (view === "joke") { d.querySelector("[data-foot]").innerHTML = readyBox(); on("[data-go]", close); }
        else close();
      },
      fail: function () { clearTimeout(t); over = true; if (opener) opener.remove(); close(); }
    };
  }
  root.DadJokes = { start: start, JOKES: JOKES };
})(typeof window === "undefined" ? this : window);
