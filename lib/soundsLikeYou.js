// "What sounds most like you?" (Neil, 16 Dec 2026). Quick either/or choices,
// because picking between two good things is easier, and more honest, than
// describing yourself from scratch. Neither side is the right answer.
//
// The behaviours are the ones from the CV Builder (lib/behaviours.js). Where
// the advert asks for one, we say so. A pick only goes on the CV with a real
// time they did it: the rule for every word someone uses about themselves.
const { ALL } = require("./behaviours");
const BY = new Map(ALL.map((b) => [b.id, b]));

const PAIRS = [
  ["I plan first", "organised", "I get started", "initiative"],
  ["I see the big picture", "big-picture", "I spot the small details", "detail"],
  ["I stay calm under pressure", "crisis", "I see a problem through", "persist"],
  ["I'm direct and honest", "direct", "I put people at ease", "at-ease"],
  ["I enjoy teaching people", "teach", "I enjoy persuading people", "persuade"],
  ["I come up with ideas", "ideas", "I start with the facts", "logic"],
  ["I work best in a team", "team", "I work well on my own", "own"],
  ["I like things done properly", "standards", "I'm at my best when it's busy", "busy"],
  ["I keep asking why", "why", "I adapt when plans change", "adapt"],
];
// Words in an advert that ask for each behaviour. Plain matching, no AI.
const ASKS = {
  organised: /organis|plan(?:ning|s)\b|prioriti|deadlines?/i, initiative: /initiative|proactiv|self[- ]?(?:start|motivat)/i, "big-picture": /strateg|big[- ]picture|vision/i,
  detail: /attention to detail|detail[- ]?orient|accura|meticulous/i, crisis: /under pressure|fast[- ]paced|calm/i, persist: /resilien|determin|tenac|persever/i,
  direct: /communicat|articulate|honest/i, "at-ease": /rapport|relationship|personable|approachable|customer/i, teach: /coach|mentor|train(?:ing)? (?:others|staff|the team)|develop(?:ing)? (?:others|people|a team|the team)/i,
  persuade: /persua|influenc|negotiat|sales|win(?:ning)? (?:new )?business/i, ideas: /creativ|innovat|ideas/i, logic: /analy[st]|data|evidence/i, team: /team/i, own: /independent|autonom|own workload|unsupervised/i,
  standards: /high standards?|quality|excellence/i, busy: /busy|multi[- ]?task|juggl|competing/i, why: /curio|inquisitive|problem[- ]solv/i, adapt: /flexib|adapt|agile|changing/i,
};
const item = (tick, id, advert) => ({ id, tick, title: BY.get(id).title, asked: !!(ASKS[id] && ASKS[id].test(String(advert || ""))) });
const pairs = (advert) => PAIRS.map(([a, x, b, y]) => [item(a, x, advert), item(b, y, advert)]);
// The rest of the list, for anyone who wants it.
const more = () => { const used = new Set(PAIRS.flatMap((p) => [p[1], p[3]])); return ALL.filter((b) => !used.has(b.id)).map((b) => ({ id: b.id, tick: b.tick, title: b.title })); };
module.exports = { PAIRS, pairs, more };
