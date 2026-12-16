// 16 Dec 2026: a CV went out with twelve jobs and not one line under any of
// them, because a garbled AI reply was accepted as an empty one. These run
// the real writer against a stand-in AI that sends back bad replies.
const test = require("node:test");
const assert = require("node:assert");
process.env.ANTHROPIC_API_KEY = "test";
delete process.env.MOCK_MODEL;
const sdk = require.resolve("@anthropic-ai/sdk");
let reply = () => "{}", calls = [];
require.cache[sdk] = { id: sdk, filename: sdk, loaded: true, exports: class { constructor() { this.messages = { create: async (m) => { calls.push(m); return { content: [{ type: "text", text: reply(m) }], stop_reason: "end_turn" }; } }; } } };
const { askJSON, parseJSON } = require("../lib/anthropic");
const record = require("../lib/careerRecord");
const writer = require("../lib/cvWriter");

const rec = () => record.clean({
  name: "Sam Field", currentTitle: "Sales Manager",
  roles: [
    { company: "Acme Foods", title: "Sales Manager", dates: "2018 to 2024", relevance: "high", source: "Sales Manager\nAcme Foods 2018 to 2024\n• Managed a team of six field sales staff\n• Grew sales by 22% in the first year" },
    { company: "Bright Events", title: "Event Coordinator", dates: "2014 to 2018", relevance: "low", source: "Ran forty client events a year – venues, suppliers and budgets." },
    { company: "", title: "Career break", kind: "break", dates: "2013 to 2014", source: "" },
  ],
  interests: ["Open water swimming"],
});
const st = () => ({ record: rec(), cvText: rec().roles.map((r) => r.source).join("\n"), advertText: "Sales lead", answers: [], gaps: { requirements: [] } });
const line = (id, text) => ({ id, responsibilities: [{ text, from: "cv" }], achievements: [] });
const count = (cv) => cv.experience.map((r) => r.responsibilities.length + r.achievements.length);
const history = (fn) => { calls = []; reply = (m) => /career-history pass/.test(m.system) ? fn(m) : "{}"; };

test("a stray quote mark or a line break inside a value loses nothing", () => {
  const info = {};
  const a = parseJSON('{"roles":[{"id":"r1","text":"Built "Shout", a newsletter, and ran it"},{"id":"r2","text":"Led a team\nof six"}]}', info);
  assert.equal(a.roles[0].text, 'Built "Shout", a newsletter, and ran it');
  assert.equal(a.roles[1].text, "Led a team of six");
  assert.ok(!info.partial);
});

test("a cut-off reply is asked for again, not quietly accepted", async () => {
  let n = 0; calls = [];
  reply = () => (n++ === 0 ? '{"roles":[{"id":"r1"},{"id":"r2","x":"cut o' : '{"roles":[{"id":"r1"},{"id":"r2"}]}');
  const d = await askJSON({ system: "s", prompt: "p", maxTokens: 100 });
  assert.equal(calls.length, 2);
  assert.equal(d.roles.length, 2);
});

test("an empty history reply: the blank jobs are asked for again", async () => {
  history((m) => (/### ROLE r3/.test(m.messages[0].content) ? "{}" : JSON.stringify({ roles: [line("r1", "Managed six field sales staff."), line("ROLE r2", "Ran forty client events a year.")] })));
  const cv = await writer.write(st());
  assert.deepEqual(count(cv), [1, 1, 0]); // the break has nothing to say, so stays bare
  assert.deepEqual(cv.interests, ["Open water swimming"]);
});

test("if the AI never gives a history, the person's own words go under each job", async () => {
  history(() => '{"cv":{"roles":[]}}');
  const cv = await writer.write(st());
  assert.deepEqual(cv.experience[0].responsibilities, ["Managed a team of six field sales staff", "Grew sales by 22% in the first year"]);
  assert.deepEqual(cv.experience[1].responsibilities, ["Ran forty client events a year, venues, suppliers and budgets."]);
  assert.equal(count(cv)[2], 0);
  // The skills pass must see that history, not a list of bare job titles.
  const skills = calls.find((c) => /skills pass/.test(c.system));
  assert.match(skills.messages[0].content, /FINISHED CAREER HISTORY:[\s\S]*Grew sales by 22%/);
});

test("a good history is left alone and not asked for twice", async () => {
  history(() => JSON.stringify({ roles: [line("r1", "Led six people."), line("r2", "Ran forty events.")] }));
  const cv = await writer.write(st());
  assert.equal(calls.filter((c) => /career-history pass/.test(c.system)).length, 1);
  assert.deepEqual(cv.experience[0].responsibilities, ["Led six people."]);
});

test("a job emptied by the honesty check gets its own words back", () => {
  const cv = { experience: [{ roleId: "r1", responsibilities: [], achievements: [], sources: {} }, { roleId: "r2", responsibilities: ["Ran events."], achievements: [] }] };
  assert.deepEqual(writer.fillBlankRoles(cv, rec()), ["r1"]);
  assert.equal(cv.experience[0].responsibilities.length, 2);
  assert.deepEqual(cv.experience[1].responsibilities, ["Ran events."]);
});
