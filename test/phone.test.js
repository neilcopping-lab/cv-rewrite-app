// A phone number never reaches the AI, however the CV lays it out (16 Dec 2026).
const test = require("node:test");
const assert = require("node:assert");
const shield = require("../lib/identityShield");
test("phone numbers are masked with a house number under them, split over lines, or spaced oddly", () => {
  for (const [cv, left] of [
    ["07700 900456\n12 Elm Street, Leeds", "900456"], ["+44 (0)7700 900456\n7 High Road", "900456"], ["Tel: 07700\n900456\nLeeds", "900456"],
    ["020-7946-0958\n2019 to 2021 Manager", "0958"], ["07700900456", "900456"], ["07700 900456 | 01632 960123\n4 Oak Close", "960123"],
  ]) shield.run(() => ({ texts: ["Priya Marlow\n" + cv] }), () => {
    const m = shield.mask("Priya Marlow\n" + cv), text = m.texts[0];
    assert.ok(!text.includes(left) && !text.includes("900456"), text);
    assert.equal(m.restore(text), "Priya Marlow\n" + cv);
  });
  shield.run(() => ({ texts: ["Jobs\n2019 2021 Manager\nSales of 1,400,000 in 2020"] }), () => assert.ok(shield.mask("2019 2021 Manager, 1,400,000").texts[0].includes("2019 2021 Manager, 1,400,000")));
});
