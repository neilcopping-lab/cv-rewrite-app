// Test-only mock model. Activated with MOCK_MODEL=1 so the FULL pipeline and
// server can be exercised end-to-end without a live API key or network. It
// returns realistic structured responses keyed off the calling system prompt.
// It deliberately plants a fabrication (an unclaimed skill + an invented "30%"
// metric) on the first generation so the Section 9 gate can be shown catching
// it, then returns a clean CV once the candidate has resolved the flag.

function respond({ system = "", prompt = "" }) {
  const s = system.toLowerCase();

  if (s.includes("gap-detection pass")) {
    return {
      job: { title: (prompt.match(/JOB ADVERT:\s*"""\s*([^\n",]{3,80})/) || [])[1] || "", company: "This" },
      requirements: [
        { requirement: "5+ years managing enterprise client relationships", advertLanguage: "enterprise client relationships", status: "covered", evidenceInCV: "Senior Account Manager, 14 enterprise accounts", why: "Clearly evidenced." },
        { requirement: "Working knowledge of Salesforce", advertLanguage: "Salesforce", status: "covered", evidenceInCV: "Daily Salesforce user since 2019", why: "Stated in CV." },
        { requirement: "Experience designing onboarding journeys", advertLanguage: "onboarding journeys", status: "thin", evidenceInCV: "Cut churn by redesigning onboarding", why: "Mentioned but not framed as onboarding design." },
        { requirement: "Fluent French for the Paris office", advertLanguage: "fluent French", status: "missing", evidenceInCV: null, why: "No evidence of French." }
      ],
      values: ["Say it early", "Invented value"]
    };
  }

  if (s.includes("draft-answers pass")) {
    // One good draft with a gap to fill, one with a figure nobody gave us, and
    // one for a question we never asked. Only the first may reach the page.
    return { drafts: [
      { id: "g1", draft: "I redesigned the onboarding journey at Halton Group and churn went from 18% to 9%. I worked on it with [who?].", from: "your time at Halton Group" },
      { id: "me_human", draft: "I raised £99,999 for charity in a weekend.", from: "nowhere" },
      { id: "nope", draft: "This question was never asked by anyone.", from: "" },
      { id: "v0", draft: "I told a client their renewal price early, before they had to ask.", from: "your CV" },
    ] };
  }
  if (s.includes("you are the values pass")) {
    const n = [...prompt.matchAll(/^\[(\d+)\] (.+)$/gm)].map((m) => +m[1]);
    const told = [...prompt.matchAll(/Their story: (.+)/g)].map((m) => m[1]);
    return { values: n.map((i) => ({ n: i, proof: told[i] || "" })) };
  }
  if (s.includes("you are the one-value pass")) {
    const told = ((prompt.match(/WHAT THEY'VE JUST TOLD US:\s*"""([\s\S]*?)"""/) || [])[1] || "").trim();
    return { proof: told };
  }
  if (s.includes("design-words pass")) {
    const at = (rx) => (prompt.match(new RegExp("\\[(\\d+\\.\\d+)\\] [^\\n]*" + rx)) || [])[1];
    return { wins: [
      { line: at("£1\\.4m"), task: "Grow what we already had", head: "Portfolio up £1.4m", plain: "I grew the accounts we already had.", did: "I grew portfolio revenue by £1.4m in two years.", num: "£1.4m", unit: "more revenue in two years", q: "Can it grow an account?", daft: "Only with a watering can", jargon: "Drove strategic portfolio uplift" },
      { line: at("18% to 9%"), task: "Stop customers leaving", head: "Churn halved", plain: "I got churn down to 9%, and I invented 77 things.", did: "", num: "9%", unit: "", q: "", daft: "", jargon: "" },
    ], jobs: [{ job: 0, short: "14 enterprise accounts", matters: "I already do this job at the size you run it." }], zine: "Vespa" };
  }

  if (s.includes("question pass")) {
    return {
      gapQuestions: [
        { id: "g1", requirement: "Experience designing onboarding journeys", question: "The advert asks for onboarding design. Was the churn work you did actually designing the onboarding journey, and what was the result?" },
        { id: "g2", requirement: "Fluent French", question: "The advert asks for fluent French. Do you speak French to a working level?", ideas: ["Took a French evening class", "Finished a free online course in it — daily", "Worked a summer in France"] }
      ],
      sectionQuestions: [
        { id: "s_statement", section: "personal statement", question: "In your own words, how did you get into account management and what do you care about in it?" },
        { id: "s_interests", section: "interests", question: "Three to six specific things you do outside work?" }
      ]
    };
  }

  if (s.includes("index a candidate")) {
    return {
      employers: ["Bright Northern Ltd", "Halton Group"],
      titles: ["Senior Account Manager", "Account Manager"],
      dates: ["2022 to now", "2020 to 2022"],
      qualifications: ["BA History", "Salesforce Administrator certification"],
      skills: ["enterprise account management", "onboarding", "Salesforce", "inclusive hiring"]
    };
  }

  // ---- The rebuilt writer (28 Nov 2026): career record, then staged passes ----
  if (s.includes("career-record pass")) {
    return {
      name: "Jordan Ellis",
      currentTitle: "Senior Account Manager",
      roles: [
        { company: "Bright Northern Ltd", title: "Senior Account Manager", dates: "2022 to now", location: "Manchester", kind: "job", relevance: "high", why: "Leads enterprise accounts", source: "Lead a portfolio of 14 enterprise accounts across the UK and Ireland. Own quarterly business reviews, renewal forecasting and growth planning. Grew portfolio revenue by £1.4m in two years. Built the QBR template now used company wide." },
        { company: "Halton Group", title: "Account Manager", dates: "2020 to 2022", location: "Leeds", kind: "job", relevance: "medium", why: "Account management", source: "Managed 30 SME accounts and a junior coordinator. Cut churn from 18% to 9% by redesigning onboarding." }
      ],
      education: [{ text: "BA History, University of Leeds, 2008 to 2011, 2:1", dates: "2008 to 2011" }, { text: "Salesforce Administrator certification, Salesforce, 2020", dates: "2020" }],
      interests: ["Restoring a 1978 Vespa", "Coaching under-11s football on Saturdays"],
      breakNote: ""
    };
  }
  if (s.includes("career-history pass")) {
    return {
      roles: [
        { id: "r1", responsibilities: [{ text: "Lead a portfolio of 14 enterprise accounts across the UK and Ireland.", from: "cv" }, { text: "Own quarterly business reviews and renewal forecasting.", from: "cv" }], achievements: [{ text: "Grew portfolio revenue by £1.4m in two years.", from: "cv" }, { text: "Built the QBR template now used company wide.", from: "cv" }] },
        { id: "r2", responsibilities: [{ text: "Managed 30 SME accounts and a junior coordinator.", from: "cv" }], achievements: [{ text: "Cut churn from 18% to 9% by redesigning onboarding.", from: "cv" }] }
      ],
      education: [{ qualification: "BA History", institution: "University of Leeds", dates: "2008 to 2011", grade: "2:1" }, { qualification: "Salesforce Administrator certification", institution: "Salesforce", dates: "2020", grade: "" }],
      interests: [{ text: "Restoring a 1978 Vespa", from: "cv" }, { text: "Coaching under-11s football on Saturdays", from: "cv" }]
    };
  }
  if (s.includes("you are the proofreading pass")) {
    // Fix a planted typo, and try (wrongly) to change a number, which the
    // safety checks must refuse.
    const fixes = [];
    for (const m of prompt.matchAll(/^\[(\d+)\] (.*)$/gm)) {
      const t = m[2];
      if (/recieve|teh /i.test(t)) fixes.push({ id: +m[1], text: t.replace(/recieve/gi, "receive").replace(/teh /gi, "the "), why: "spelling" });
      else if (/14 enterprise/.test(t)) fixes.push({ id: +m[1], text: t.replace("14", "15"), why: "should never be applied" });
    }
    return { fixes };
  }
  // "Make it better" passes at step 3 (lib/enhance.js).
  if (s.includes("you are the more-skills pass")) {
    // One real skill, plus a planted one the honesty check must catch.
    return { skills: [{ skill: "Client retention", proof: "Cut churn from 18% to 9% by redesigning onboarding." }, { skill: "Fluent French", proof: "Ran the Paris office in French." }] };
  }
  if (s.includes("you are the skills-match pass")) {
    const told = ((prompt.match(/WHAT THEY'VE JUST TOLD US:\s*"""([\s\S]*?)"""/) || [])[1] || "").trim();
    return told ? { proof: told.replace(/^I\s+/i, "").replace(/[.!?]+$/, ""), status: "partial", evidence: "From what you told us." } : { proof: "" };
  }
  if (s.includes("you are the opening-paragraph pass")) {
    return { personalStatement: "I got into account management running events for a family catering firm, and I still think the job starts with knowing one client properly. Today I lead a portfolio of 14 enterprise accounts." };
  }
  if (s.includes("you are the more-about-this-job pass")) {
    const told = ((prompt.match(/WHAT THEY'VE JUST TOLD US:\s*"""([\s\S]*?)"""/) || [])[1] || "").trim();
    return { responsibilities: told ? ["Mentored " + told.replace(/^I\s+mentored\s+/i, "").replace(/[.!?]+$/, "")] : [], achievements: [] };
  }
  if (s.includes("you are the skills pass")) {
    const resolved = /don't speak french|do not speak french|leave it out|no, i don't|drop the french/i.test(prompt);
    const skills = [
      { skill: "Enterprise account management", proof: "Lead a portfolio of 14 enterprise accounts.", from: "cv" },
      { skill: "Onboarding design", proof: "Cut churn from 18% to 9% by redesigning onboarding.", from: "cv" },
      { skill: "Salesforce", proof: "Salesforce Administrator certification.", from: "cv" }
    ];
    // PLANTED FABRICATION on the first pass: an unclaimed skill.
    if (!resolved) skills.push({ skill: "Fluent French", proof: "Negotiated contracts with the Paris office.", from: "cv" });
    return {
      skills,
      skillsMatch: [{ requirement: "Enterprise client relationships", proof: "Portfolio of 14 enterprise accounts." }, { requirement: "Salesforce", proof: "Certified Salesforce Administrator." }],
      matchReport: [{ requirement: "5+ years managing enterprise client relationships", status: "strong", evidence: "14 enterprise accounts" }, { requirement: "Experience designing onboarding journeys", status: "partial", evidence: "Churn work touched onboarding", missing: "An example where you designed the whole journey, start to finish", nextStep: "Map the onboarding journey of an app you use and note what you'd change" }, { requirement: "Fluent French for the Paris office", status: "gap", evidence: "No French", missing: "Any French at all", nextStep: "Try twenty minutes a day with a free app before you apply" }]
    };
  }
  if (s.includes("personal-statement pass")) {
    const resolved = /don't speak french|do not speak french|leave it out|no, i don't|drop the french/i.test(prompt);
    return {
      // PLANTED FABRICATION on the first pass: an invented "30%" the number check must catch.
      personalStatement: "I got into account management running events for a family catering firm, and I still think the job starts with knowing one client properly. I lead a portfolio of 14 enterprise accounts." + (resolved ? "" : " I increased sales by 30% last year."),
      header: { name: "Jordan Ellis", contacts: { email: "jordan.ellis@example.com", phone: "+44 7700 900123", location: "Manchester" } }
    };
  }
  if (s.includes("you are the hiring manager")) {
    return { verdict: "A clear fit for the account side. Lead with the enterprise portfolio.", issues: [], statement: "", dropLines: [], dropSkills: [] };
  }

  if (s.includes("assembling the final cv")) {
    // Has the candidate resolved the planted fabrication? We detect the
    // resolving answer ("no french" / "18%") in the prompt's Q&A block.
    // Markers a candidate would type when resolving the French flag. Chosen so
    // they do NOT appear in the source CV (which contains "18%").
    const resolved = /don't speak french|do not speak french|leave it out|no, i don't|drop the french/i.test(prompt);
    const cv = {
      header: { name: "Jordan Ellis", targetRole: "Senior Account Manager", contacts: { email: "jordan.ellis@example.com", phone: "+44 7700 900123", location: "Manchester, UK" }, linkedin: null, portfolio: null, github: null, introVideo: null },
      personalStatement: "I got into account management running events for a family catering firm, and I still think the job starts with knowing one client properly. Twelve years on I lead enterprise relationships and I do my best work in honest teams.",
      skills: [
        { skill: "Enterprise account management", proof: "Held the top three regional accounts for four years with full retention." },
        { skill: "Onboarding design", proof: "Rebuilt the client onboarding journey that cut churn from 18% to 9% in a year." },
        { skill: "Salesforce", proof: "Daily user since 2019; trained two cohorts of new starters." }
      ],
      experience: [
        { company: "Bright Northern Ltd", title: "Senior Account Manager", dates: "2022 to now", location: "Manchester", responsibilities: ["Lead a portfolio of 14 enterprise accounts across the UK and Ireland.", "Own quarterly business reviews and renewal forecasting."], achievements: ["Grew portfolio revenue by £1.4m in two years.", "Built the QBR template now used company wide."], reasonForLeaving: null },
        { company: "Halton Group", title: "Account Manager", dates: "2020 to 2022", location: "Leeds", responsibilities: ["Managed 30 SME accounts and a junior coordinator."], achievements: ["Cut churn from 18% to 9% by redesigning onboarding."], reasonForLeaving: "Promotion at Bright Northern." }
      ],
      interests: ["Restoring a 1978 Vespa", "Coaching under-11s football on Saturdays", "Long distance trail running"],
      education: [
        { qualification: "BA History", institution: "University of Leeds", dates: "2008 to 2011", grade: "2:1" },
        { qualification: "Salesforce Administrator certification", institution: "Salesforce", dates: "2020", grade: "" }
      ],
      skillsMatch: [
        { requirement: "5+ years managing enterprise client relationships", proof: "Twelve years across two firms; portfolio of 14 enterprise accounts worth £1.4m." },
        { requirement: "Working knowledge of Salesforce", proof: "Daily user since 2019; trained two cohorts." },
        { requirement: "Experience designing onboarding journeys", proof: "Rebuilt onboarding at Halton Group, cut churn from 18% to 9%." }
      ],
      missing: []
    };
    if (!resolved) {
      // PLANTED FABRICATIONS (not in source): an invented metric + unclaimed skill.
      cv.skills.push({ skill: "Fluent French", proof: "Negotiated contracts with the Paris office." });
      cv.personalStatement = cv.personalStatement.replace("honest teams.", "honest teams, and I increased sales by 30% last year.");
    }
    return cv;
  }

  if (s.includes("fabrication auditor")) {
    // Only inspect the GENERATED CV portion, never the source-of-truth block
    // (which may legitimately mention French in the candidate's own answer).
    const genPart = prompt.split(/GENERATED CV/i).pop() || "";
    const flags = [];
    if (/fluent french/i.test(genPart)) flags.push({ kind: "skill", location: "skills", text: "Fluent French", why: "No French anywhere in the source material." });
    return { flags };
  }

  if (s.includes("master cv writer's statement pass")) {
    const said = (prompt.split("WHAT THEY TOLD US:")[1] || "").split("\n").map((l) => l.replace(/^[^:]+:\s*/, "").trim()).filter(Boolean);
    return { statement: said.slice(0, 4).map((l) => l.replace(/[.!?]?$/, ".")).join(" ") };
  }
  if (s.includes("master cv writer's job pass")) {
    const own = ((prompt.match(/In their own words: (.*)/) || [])[1] || "").split(/,|\band\b|\./).map((x) => x.trim()).filter(Boolean);
    return { responsibilities: own.slice(0, 4).map((x) => x.charAt(0).toUpperCase() + x.slice(1)), achievements: [] };
  }

  if (s.includes("master cv import pass")) {
    // Matches the sample CV the tests upload (scripts/makeBuilderCv.js).
    return {
      personalStatement: "Office administrator with a passion for excellence and a proven track record of supporting busy teams.",
      experience: [
        { title: "Office Administrator", company: "Lea Valley Lettings", location: "Hertford", dates: "2016 to 2021", responsibilities: ["Managed the diary for six letting agents", "Answered phones and dealt with tenant queries", "Ordered stationery and supplies"], achievements: [], reasonForLeaving: "", kind: "" },
        { title: "Career break", company: "", location: "", dates: "2021 to 2025", responsibilities: ["Raising my two children"], achievements: [], reasonForLeaving: "", kind: "break" },
        { title: "Receptionist", company: "Hitchin Dental Practice", location: "Hitchin", dates: "2012 to 2016", responsibilities: ["Booked appointments", "Took payments"], achievements: ["Cut missed appointments by sending reminder texts"], reasonForLeaving: "", kind: "" },
      ],
      skills: [{ skill: "Microsoft Office", proof: "" }, { skill: "Customer service", proof: "" }],
      education: [{ qualification: "NVQ Level 2 in Business Administration", institution: "North Herts College", dates: "", grade: "" }],
      interests: ["Reading", "Walking"],
    };
  }
  if (s.includes("master cv follow-up pass")) {
    const ans = ((prompt.match(/THEIR ANSWER[^:]*: ([\s\S]*)$/) || [])[1] || "").trim();
    const first = ans.split(/[.!?]/)[0].trim().replace(/^I\b/, "You").replace(/\bmy\b/g, "your");
    return { heard: [first], followUp: "How many people did that help, and what changed because of you?" };
  }
  if (s.includes("master cv role suggestion pass")) {
    return ({ roles: [
      { role: "Pub general manager", kind: "now", why: "You run a village pub now and brought wage cost down.", check: "" },
      { role: "Hotel duty manager", kind: "sideways", why: "Your rota and team skills carry over to a hotel.", check: "Some experience of running rooms" },
      { role: "Area manager", kind: "step up", why: "You already own a P and L and develop a team.", check: "" } ] });
  }
  if (s.includes("master cv video timing pass")) {
    const n = (prompt.match(/^\[\d+\]/gm) || []).length;
    const q = Math.max(1, Math.floor(n / 4));
    const short = !/story2/.test(s);
    return short
      ? { intro: 0, story1: q, close: 3 * q, story1Card: { skill: "Customer service", proof: "Serving customers and cashing up" }, bring: [{ text: "Turns up early", piece: 3 * q }], hook: "Want a trainee chef who loves a busy service?" }
      : { intro: 0, story1: q, story2: 2 * q, close: 3 * q, story1Card: { skill: "Customer service", proof: "Serving customers and cashing up" }, story2Card: { skill: "Calm under pressure", proof: "Busy Saturdays at the cafe" }, bring: [{ text: "Turns up early", piece: 3 * q }, { text: "Loves a busy service", piece: Math.min(n - 1, 3 * q + 1) }], hook: "Want a trainee chef who loves a busy service?" };
  }
  if (s.includes("master cv video text pass")) {
    return {
      story1: { skill: "Customer service", proof: "Served customers and cashed up on busy Saturdays" },
      story2: { skill: "Calm under pressure", proof: "Worked service on busy nights" },
      bring: ["Turns up early", "Does it properly when nobody's checking"],
      hook: "Want a trainee chef who loves a busy service?",
      suits: { professional: ["Hotel kitchen roles", "Contract catering"], socials: ["Pub and restaurant kitchens", "Street food and cafes"] },
    };
  }
  if (s.includes("master cv video plan pass")) {
    return {
      intro: ["Hi, I'm [NAME], applying for the role", "Got into it through my Saturday job", "At my best when it's busy", "Outside work: five-a-side on Sundays"],
      story1: ["Where: my uncle's cafe", "What was going on: busy Saturdays", "What I did: served customers and cashed up", "What changed: (what got better? a number if you have one)"],
      story2: ["Where: college", "What was going on: Level 3 in hospitality", "What I did: worked service on busy nights", "What changed: (what did you learn?)"],
      close: ["You'd get someone who turns up early", "Who does it properly when nobody's checking", "CV attached, happy to chat any time"],
    };
  }
  if (s.includes("master cv proof pass")) {
    const own = ((prompt.match(/What they told us: (.*)/) || [])[1] || "").trim();
    const line = own.replace(/^I\s+/i, "").replace(/[.!?]+$/, "");
    return { proof: line.charAt(0).toUpperCase() + line.slice(1) };
  }

  if (s.includes("what-they'd-get pass")) {
    return { words: [...prompt.matchAll(/^- ([^:\n]+): (.+)$/gm)].map((m) => ({ word: m[1], claim: `You can count on me to be ${m[1].toLowerCase()}`, why: m[2], means: "one less thing to worry about.", ask: /\bQBR\b/.test(m[2]) ? "What is a QBR?" : "" })) };
  }

  if (s.includes("final self-review")) {
    return { soundsHuman: true, tailored: true, overstatements: [], pressReleaseLines: [], notes: [] };
  }

  return {};
}

module.exports = { respond };
