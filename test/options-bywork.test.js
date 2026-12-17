// Beyond the Obvious: their own work comes first (17 Dec 2026). Made-up jobs, worded
// the way the real standards are: finance and therapy are full of "client" and "service".
const test = require("node:test"), assert = require("node:assert");
const { rankByWork } = require("../lib/options/match"), field = require("../lib/options/field"), { PEOPLE } = require("../lib/options/tryout");
const wordy = "Build relationships with clients and customers. Communicate with the team. Listen to individuals and support them. Explain options and give advice. Lead and manage service quality. Solve problems and report data. Wellbeing, equality, inclusion and trust. Train colleagues. Plan, coordinate and organise events. ";
const job = (code, title, route, level, jobTitles, own) => ({ code, title, route, level, jobTitles, overview: own, summary: own, keywords: [], duties: [own, wordy], skills: [own, ...wordy.split(". ")], knowledge: [own, wordy], behaviours: ["Professional"], products: [], onet: null });
const FIN = "Legal, finance and accounting", HOS = "Catering and hospitality", BUS = "Business and administration", HEA = "Health and science";
const JOBS = [
  ...["Retail Banking", "Investment Banking", "Workplace Pensions", "Operations"].map((x, i) => job("F" + i, `Financial services professional - ${x}`, FIN, 4, ["Relationship manager"], `${x} products and financial regulation for clients.`)),
  ...["Arts therapist", "Occupational therapist", "Psychological wellbeing practitioner"].map((x, i) => job("H" + i, x, HEA, 5, [x], "Assess patients and plan therapy for mental health.")),
  ...["Conference and Events", "Kitchen Manager", "Multi-functional"].map((x, i) => job("C" + i, `Hospitality manager - ${x}`, HOS, 4, ["Hotel manager", "Restaurant manager"], "Run a hotel, restaurant or bar: menus, bookings and guests.")),
  job("C9", "Chef de partie", HOS, 3, ["Chef"], "Run a section in a kitchen and cook dishes."), job("C8", "Hospitality supervisor", HOS, 3, ["Bar supervisor"], "Supervise a bar or restaurant shift."),
  job("B1", "Recruiter", BUS, 3, ["Recruitment consultant", "Resourcer"], "Find candidates for vacancies, write job adverts and interview."), job("B2", "Business administrator", BUS, 3, ["Administrator"], "Keep records and run an office."),
  job("E1", "Learning and skills teacher", "Education and early years", 5, ["Lecturer", "Trainer"], "Teach learners in a college or training provider."), job("S1", "Retailer", "Sales, marketing and procurement", 2, ["Sales assistant"], "Serve customers in a shop and work the till."),
  job("D1", "Software developer", "Digital", 4, ["Web developer"], "Write code in Python and JavaScript."), job("T1", "HGV driver", "Transport and logistics", 2, ["LGV driver"], "Drive a lorry and deliver loads."),
];
const go = (p, o) => rankByWork(JOBS, p, o).options, bare = (o) => o.title.split(" - ")[0];
test("hospitality and recruitment people get hospitality and recruitment, not finance or therapy", () => {
  const r = go(PEOPLE.cruiseToResourcer), top = r.slice(0, 3).map(bare);
  assert.ok(top.includes("Hospitality manager") || top.includes("Hospitality supervisor"), top.join()); assert.ok(top.includes("Recruiter"), top.join());
  assert.ok(!r.slice(0, 5).some((o) => /Financ|therap|Psycholog/.test(o.title)), r.map((o) => o.title).join("; "));
});
test("one job in several flavours is shown once", () => { const t = go(PEOPLE.cruiseToResourcer).map(bare); assert.equal(new Set(t).size, t.length); });
test("each person's own trade comes first", () => {
  for (const [who, want] of [["chef", "Chef de partie"], ["shopReturner", "Retailer"], ["developer", "Software developer"], ["warehouseDriver", "HGV driver"]]) assert.equal(go(PEOPLE[who])[0].title, want, who);
});
test("the reason given is true: it quotes words that are on the CV", () => {
  for (const p of Object.values(PEOPLE)) for (const o of go(p)) for (const r of o.reasons) { const m = r.match(/(?:Your CV has|You mention) "(.*)"\.$/) || r.match(/You mention (.*)\.$/); if (m) for (const w of m[1].split(/, | and /)) assert.ok(p.personText.toLowerCase().replace(/[^a-z0-9]+/g, " ").includes(w.toLowerCase()), `${w} isn't on the CV`); }
});
test("the latest job counts for more, and 'taught myself' isn't teaching", () => {
  assert.equal(field.areas("I taught myself video editing").by["Education and early years"].raw, 0);
});
test("no CV at all still gets options", () => { assert.ok(go({ personText: "", traits: [], values: {}, qualification: "gcse" }).length >= 1); });
const CV = `Sam Example
Sales Executive, Acme Windows
June 2025 - present
• Sell windows to homeowners and look after accounts
Recruitment Consultant, Example Staffing
March 2016 to May 2025
• Placed a marketing manager, a bank manager and three accountants
• Wrote job adverts and interviewed candidates
Hotel Manager, The Example Arms
2004 - 2016
• Ran a 60 bed hotel, restaurant and bar
Education
BA Business, Example University, 2001 to 2004`;
test("jobs are read from the CV by their dates; people they hired aren't jobs they've done", () => {
  const j = field.jobs(CV); assert.equal(j.length, 3); assert.match(j[1].heading, /Recruitment Consultant/); assert.equal(j[2].years, 12);
  const c = field.career(CV); assert.ok(c.years >= 20); assert.ok(c.by["Catering and hospitality"].share > 0.3 && c.by["Business and administration"].share > 0.3); assert.ok(c.by["Legal, finance and accounting"].share < 0.2);
  const r = go({ personText: CV, traits: [], values: {}, qualification: "degree" }), five = r.slice(0, 2).map(bare).join("; ");
  assert.match(five, /Hospitality manager/); assert.match(five, /Recruiter/); assert.doesNotMatch(five, /Financial|therap/);
});
test("nobody's CV proves everything: plain words on their own back up nothing", () => {
  const { specMatch } = require("../lib/options/match");
  const o = { skills: ["Manage the team and support customers to achieve quality standards", "Calibrate a torque wrench before fitting turbine blades", "Cook sauces, soups and stocks to a recipe"], knowledge: ["Principles of planning and organisational policies and procedures"] };
  const m = specMatch(o, "I managed a team and supported customers. I plan and organise. I follow policies and procedures to quality standards. Cooked soups and sauces from recipes every day.");
  assert.deepEqual(m.strong, ["Cook sauces, soups and stocks to a recipe"]); assert.ok(m.gaps.includes("Calibrate a torque wrench before fitting turbine blades"));
});
test("the number on the report is the number on the list", () => {
  for (const p of Object.values(PEOPLE)) for (const o of go(p)) { const one = rankByWork(JOBS, p, { only: o.code }).options; assert.equal(one.length, 1); assert.equal(one[0].code, o.code); assert.equal(one[0].fit, o.fit); }
  const js = require("fs").readFileSync(require("path").join(__dirname, "../public/js/options.js"), "utf8"); assert.doesNotMatch(js, /match\.percent/, "only one percentage anywhere");
});
test("what they call themselves counts, an advert pasted into the CV doesn't, and buying isn't marketing", () => {
  const cv = `Sam Example\nSenior Recruitment Consultant\nKey skills\nFull job description\nReady to lead our bank?\nYou will run investment products and financial regulation for clients at our bank, with banking and mortgages every day.\nAcme Staffing\nSenior Consultant March 2016 - present\n• Filled vacancies, wrote job adverts and interviewed candidates\nBrand and marketing manager, Example Ltd\n2012 - 2016\n• Ran marketing campaigns\nHotel Manager, The Example Arms\n2002 - 2012\n• Ran a hotel, restaurant and bar`;
  const own = field.ownWords(cv); assert.doesNotMatch(own, /mortgages|lead our bank|Full job/); assert.match(own, /Key skills[\s\S]*Acme Staffing\nSenior Consultant/);
  assert.equal(field.ownWords("Wrote the job description\nfor every role"), "Wrote the job description\nfor every role");
  const r = go({ personText: cv, traits: [], values: {}, qualification: "hnd" }), by = (x) => r.find((o) => bare(o) === x);
  assert.ok(by("Recruiter") && by("Recruiter").reasons.join().includes("recruitment consultant"), r.map((o) => o.title).join("; "));
  assert.ok(by("Hospitality manager")); assert.ok(!r.some((o) => /something new/.test(o.levelNote) && /Hosp/.test(o.title)), "ten years in hotels isn't something new");
  const S = "Sales, marketing and procurement"; assert.equal(field.areaOf({ title: "Assistant buyer and assistant merchandiser", route: S }), "Buying"); assert.equal(field.areaOf({ title: "Buying and merchandising assistant", route: S }), "Buying"); assert.equal(field.areaOf({ title: "Advanced butcher", route: S }), "Food trades"); assert.equal(field.areaOf({ title: "Marketing manager", route: S }), S);
});
test("the opening of a CV says what someone is, but not what they'd like to be", () => {
  const tail = "\nShop Assistant, Example Shoes\n2015 - 2020\n• Sold shoes\nOffice Junior, Example Ltd\n2012 - 2015\n• Filing";
  const c = (top) => field.closeness(JOBS, "Sam Example\n" + top + tail).rows[JOBS.findIndex((o) => o.code === "B1")].titles;
  assert.deepEqual(c("A lively and focused recruitment consultant. I know my market."), ["recruitment consultant"]);
  assert.deepEqual(c("Looking for a role as a recruitment consultant."), []);
});
test("a plain heading is filled in from that job's own lines, but people they placed aren't jobs they've done", () => {
  const c = (h, b) => field.closeness(JOBS, `Sam Example\nExperience\n${h}\n2017 - 2026\n• ${b}\nShop Assistant, Example Shoes\n2012 - 2017\n• Sold shoes`).rows[JOBS.findIndex((o) => o.code === "B1")].titles;
  assert.deepEqual(c("Senior Consultant, Acme", "Coached four senior recruitment consultants"), ["recruitment consultant"]);
  assert.deepEqual(c("Hotel Manager, Acme", "Used a recruitment consultant to fill jobs"), []);
  assert.equal(field.areaOf({ title: "Early years teacher (EYTS)", route: "Education and early years" }), "Early years"); assert.equal(field.areaFor("Education and early years"), "Education and early years");
});
