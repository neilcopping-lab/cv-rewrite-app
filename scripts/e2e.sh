#!/usr/bin/env bash
# End-to-end smoke test of the whole pipeline over real HTTP, using the mock
# model (MOCK_MODEL=1) so it runs with no API keys. Proves: extraction, the
# two-pass gap engine, generation, the fabrication gate (blocks a planted lie),
# resolve, preview, and Word/PDF/ATS delivery. Usage: bash scripts/e2e.sh
set -e
PORT="${PORT:-4300}"; B="localhost:$PORT"; J="$(mktemp)"
cd "$(dirname "$0")/.."
node scripts/makeSampleCv.js   # writes /tmp/jordan_cv.docx + /tmp/advert.txt
HOME=/tmp PORT=$PORT MOCK_MODEL=1 NODE_ENV=development node server.js >/tmp/e2e.log 2>&1 &
SRV=$!; sleep 2
pass=0; fail=0
chk(){ if [ "$2" = "1" ]; then echo "  ok  $1"; pass=$((pass+1)); else echo "  FAIL $1"; fail=$((fail+1)); fi; }
has(){ grep -qi "$2" "$1" && echo 1 || echo 0; }
hasnt(){ grep -qi "$2" "$1" && echo 0 || echo 1; }
# Long steps run as background jobs: start one, then poll until it's done.
job(){ # job URL JSON OUTFILE
  curl -s -c $J -b $J -X POST "$B$1" -H 'Content-Type: application/json' -d "$2" -o "$3.start"
  local id; id=$(node -e "try{const j=JSON.parse(require('fs').readFileSync('$3.start','utf8'));process.stdout.write(j.jobId||'')}catch(e){}")
  if [ -z "$id" ]; then cp "$3.start" "$3"; return; fi
  for i in $(seq 1 60); do
    curl -s -c $J -b $J "$B/api/job/$id" -o "$3"
    grep -q '"status":"running"' "$3" || return 0
    sleep 1
  done
}
curl -s -c $J -b $J -X POST $B/api/extract -F "cvFile=@/tmp/jordan_cv.docx" -F "advertFile=@/tmp/advert.txt" -o /tmp/r1.json
chk "extract CV(.docx)+advert" "$(has /tmp/r1.json '"ok":true')"
# Sign in the way a person does (in test mode the server hands back the code).
curl -s -c $J -b $J -X POST $B/api/auth/request -H 'Content-Type: application/json' -d '{"email":"jordan.ellis@example.com"}' -o /tmp/auth1.json
CODE=$(node -e "try{process.stdout.write(JSON.parse(require('fs').readFileSync('/tmp/auth1.json','utf8')).devCode||'')}catch(e){}")
curl -s -c $J -b $J -X POST $B/api/auth/verify-code -H 'Content-Type: application/json' -d "{\"code\":\"$CODE\"}" -o /tmp/auth2.json
chk "signed in" "$(has /tmp/auth2.json '"signedIn":true')"
curl -s -c $J -b $J -X POST $B/api/gaps -H 'Content-Type: application/json' -d '{}' -o /tmp/r2.json
chk "two-pass gap engine" "$(has /tmp/r2.json french)"
chk "company values come from the advert" "$(has /tmp/r2.json '"value":"Say it early","theirs":true')"
chk "...and one that isn't in it is thrown away" "$(hasnt /tmp/r2.json 'Invented value')"
# Draft answers: a first go at each, from what they've told us (16 Dec 2026).
job /api/drafts '{}' /tmp/d1.json
chk "a draft answer comes back with the gap marked" "$(has /tmp/d1.json 'who?')"
chk "...but never one with a figure they didn't give us" "$(hasnt /tmp/d1.json '99,999')"
curl -s -c $J -b $J -X POST $B/api/values/split -H 'Content-Type: application/json' -d '{"text":"Own it: we take responsibility. \nPeople first"}' -o /tmp/v1.json
chk "pasted values are split up" "$(has /tmp/v1.json '"value":"Own it"' )"
job /api/generate '{"answers":[{"id":"s_statement","answer":"events for a family firm"}]}' /tmp/r3.json
chk "fabrication gate blocks download" "$(has /tmp/r3.json '\"downloadBlocked\":true')"
chk "invented 30% caught" "$(has /tmp/r3.json '30%')"
chk "unclaimed Fluent French caught" "$(has /tmp/r3.json 'fluent french')"
job /api/generate '{"answers":[{"id":"g1","question":"Onboarding?","answer":"I rebuilt it. I worked on it with [who?].","draft":"Ours was different"}],"others":{"values":[{"value":"Say it early","theirs":true,"why":"I rang a client before the price went up"},{"value":"Own it","theirs":true,"why":""}]}}' /tmp/r3b.json
chk "a value goes on with the time they lived it" "$(has /tmp/r3b.json 'rang a client before the price went up')"
chk "a value with no example stays off, and we ask" "$(has /tmp/r3b.json '"value":"Own it"[^}]*"ok":false')"
chk "nothing in square brackets reaches the CV" "$(hasnt /tmp/r3b.json 'who?')"
job /api/resolve '{"resolutions":[{"item":"skill: Fluent French","answer":"I do not speak French, leave it out."}]}' /tmp/r4.json
chk "clean after resolve" "$(has /tmp/r4.json '\"downloadBlocked\":false')"
# "Make it better" options at step 3 (30 Nov 2026).
SK0=$(node -e "const j=JSON.parse(require('fs').readFileSync('/tmp/r4.json','utf8'));process.stdout.write(String(((j.payload||j).cv||{}).skills.length))")
job /api/enhance '{"kind":"skills","note":""}' /tmp/e1.json
SK1=$(node -e "const j=JSON.parse(require('fs').readFileSync('/tmp/e1.json','utf8'));process.stdout.write(String(((j.payload||j).cv||{}).skills.length))")
chk "find more key skills adds a real one" "$([ "$SK1" -gt "$SK0" ] && echo 1 || echo 0)"
chk "...and the honesty check keeps French off" "$(hasnt /tmp/e1.json 'Ran the Paris office')"
chk "...and says what it left out" "$(has /tmp/e1.json 'We left out 1 thing')"
ROWI(){ node -e "const j=JSON.parse(require('fs').readFileSync('/tmp/e1.json','utf8'));const r=((j.payload||j).matchReport||{}).rows||[];process.stdout.write(String(r.findIndex(x=>/$1/i.test(x.requirement))))"; }
job /api/enhance "{\"kind\":\"match\",\"index\":$(ROWI onboarding),\"note\":\"I rebuilt the welcome emails and first-month check-ins for new clients\"}" /tmp/e2.json
chk "I do have this adds a skills-match row" "$(has /tmp/e2.json 'rebuilt the welcome emails')"
chk "...and updates the match report" "$(has /tmp/e2.json '"byYou":true')"
job /api/enhance "{\"kind\":\"match\",\"index\":$(ROWI french),\"note\":\"I ran weekly calls with the Lyon client team\"}" /tmp/e2b.json
chk "...but won't let a gap through on a weak claim (French)" "$(has /tmp/e2b.json 'We left out 1 thing')"
job /api/enhance '{"kind":"role","index":0,"note":"I mentored two junior account managers"}' /tmp/e3.json
chk "tell us more adds a line to the job" "$(has /tmp/e3.json 'Mentored two junior account managers')"
job /api/enhance '{"kind":"statement","note":"I love fixing messy client relationships"}' /tmp/e4.json
chk "opening paragraph rewritten" "$(has /tmp/e4.json 'Today I lead a portfolio')"
curl -s -c $J -b $J -X POST $B/api/enhance -H 'Content-Type: application/json' -d '{"kind":"role","index":0,"note":""}' -o /tmp/e5.json
job /api/enhance '{"kind":"role","index":0,"note":""}' /tmp/e5.json
chk "empty note on a job asks for more" "$(has /tmp/e5.json 'Tell us a bit more')"
curl -s -c $J -b $J -X POST $B/api/draft/edit -H 'Content-Type: application/json' -d '{"path":"skills.new","value":"Team leadership: ran a team of six"}' -o /tmp/e6.json
chk "+ Add a skill saves skill and proof" "$(has /tmp/e6.json '"skill":"Team leadership","proof":"ran a team of six"')"
# Final spelling and grammar check (30 Nov 2026).
curl -s -c $J -b $J -X POST $B/api/draft/edit -H 'Content-Type: application/json' -d '{"path":"interests.new","value":"Cooking for teh family on Sundays"}' -o /dev/null
job /api/proofread '{}' /tmp/p1.json
chk "spelling check fixes a typo" "$(has /tmp/p1.json 'Cooking for the family on Sundays')"
chk "...and lists the change" "$(has /tmp/p1.json '"before":"Cooking for teh family on Sundays"')"
chk "...but never changes a number" "$(hasnt /tmp/p1.json '15 enterprise')"
curl -s -c $J -b $J -X POST $B/api/proofread -H 'Content-Type: application/json' -d '{}' -o /tmp/p2.json
chk "...and doesn't run twice on the same CV" "$(has /tmp/p2.json '"already":true')"
chk "the design words are written from a real line" "$(has /tmp/p1.json 'Portfolio up £1.4m')"
chk "...and thrown away if they add a figure" "$(hasnt /tmp/p1.json '77 things')"
job /api/enhance '{"kind":"values","index":1,"note":"I paid for a courier myself when our order went wrong"}' /tmp/e7.json
chk "a missing value can be filled in later" "$(has /tmp/e7.json 'paid for a courier myself')"
curl -s -c $J -b $J "$B/api/live" -o /tmp/live.html
chk "Live CV opens with their values in it" "$(has /tmp/live.html 'rang a client before the price went up')"
curl -s -c $J -b $J "$B/api/edit-view?design=s-plain" -o /tmp/ev.html
chk "a Stand out design opens to edit" "$(has /tmp/ev.html 'data-design="s-plain"')"
curl -s -c $J -b $J -X POST $B/api/draft/page-edit -H 'Content-Type: application/json' -d '{"k":"w_plain","was":"I grew the accounts we already had.","value":"I grew the clients we already had."}' -o /tmp/ev2.json
chk "...and a design's own words can be changed" "$(has /tmp/ev2.json 'grew the clients we already had')"
curl -s -c $J -b $J "$B/api/download?confirmed=1&type=docx&design=commercial-sales" -o /tmp/out.docx
curl -s -c $J -b $J "$B/api/download?confirmed=1&type=pdf&design=bold-header-block" -o /tmp/out.pdf
curl -s -c $J -b $J "$B/api/download?confirmed=1&type=ats-pdf&design=vertical-timeline" -o /tmp/out_ats.pdf
chk "Word delivered" "$(head -c2 /tmp/out.docx | grep -q PK && echo 1 || echo 0)"
chk "PDF delivered" "$(head -c5 /tmp/out.pdf | grep -q '%PDF' && echo 1 || echo 0)"
chk "ATS-safe PDF delivered" "$(head -c5 /tmp/out_ats.pdf | grep -q '%PDF' && echo 1 || echo 0)"
# Identity shield: the model never saw the candidate's details, but the CV still has them.
if [ -n "$MODEL_PROMPT_LOG" ] && [ -f "$MODEL_PROMPT_LOG" ]; then
  chk "AI never saw the name" "$(hasnt "$MODEL_PROMPT_LOG" 'Jordan')"
  chk "AI never saw the email" "$(hasnt "$MODEL_PROMPT_LOG" 'jordan.ellis@example.com')"
  chk "AI never saw the phone" "$(hasnt "$MODEL_PROMPT_LOG" '900123')"
  chk "AI saw placeholders instead" "$(has "$MODEL_PROMPT_LOG" '\[NAME\]')"
fi
unzip -p /tmp/out.docx word/document.xml 2>/dev/null > /tmp/out_doc.xml || true
chk "finished CV carries the real name" "$(has /tmp/out_doc.xml 'Jordan Ellis')"
chk "finished CV has no leftover placeholders" "$(hasnt /tmp/out_doc.xml '\[NAME\]\|\[EMAIL\]\|\[PHONE\]')"
chk "invented 30% not in the finished CV" "$(hasnt /tmp/out_doc.xml '30%')"
chk "unclaimed French not in the finished CV" "$(hasnt /tmp/out_doc.xml 'Fluent French')"
kill $SRV 2>/dev/null
echo "RESULT: $pass passed, $fail failed"
[ "$fail" = "0" ]
