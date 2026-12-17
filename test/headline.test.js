"use strict";
// Headlines cut from a person's own lines: short, never half a phrase. And the
// Fanzine's first page runs in order, so a long one can't cover what's below.
const test = require("node:test");
const assert = require("node:assert");
const { clause } = require("../lib/story");
const { renderStandout } = require("../lib/standout");
test("cut at a natural break, keeping the figure", () => {
  assert.equal(clause("Generated year on year revenue growth of 77% for the UK Awards 2016 and 25% for the UK Customer Awards 2016", 56), "Generated year on year revenue growth of 77%");
  assert.equal(clause("Exceeded entry targets by 35% for the new UK Business Awards 2016, driven by outbound sales", 56), "Exceeded entry targets by 35%");
  assert.equal(clause("Planned and led a national food and beverage efficiency initiative across 39 UK hotels, delivering more", 84), "Planned and led a national food and beverage efficiency initiative");
  for (const t of ["Took overall responsibility for developing and managing the hotel account within an agency"]) assert.doesNotMatch(clause(t, 56), /(?:developing|driven|and|for|by)$/);
});
test("the Fanzine's first page has the headline, the note and the name in one running block", () => {
  const cv = { header: { name: "Sam Lee", contacts: {} }, personalStatement: "I cook. I have cooked for years.", skills: [{ skill: "Cooking", proof: "Fed 400 people." }], experience: [{ title: "Chef", company: "Inn", dates: "2020 to now", achievements: ["Grew sales by 20% for the whole group across every one of the sites we ran that year and the year after"], responsibilities: [] }], skillsMatch: [], education: [], interests: [] };
  const h = renderStandout(cv, "s-fanzine"), p = h.slice(h.indexOf('class="page1"'));
  const block = p.slice(p.indexOf('class="a up"'), p.indexOf("</section>"));
  for (const c of ["shout", "say", "nm ", "btm"]) assert.ok(block.includes(`class="${c}`), c);
  assert.ok(!/class="a (?:shout|say|nm|btm)/.test(h));
});
