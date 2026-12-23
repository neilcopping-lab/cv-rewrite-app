"use strict";
// The Comquat Talent Showcase, from the job seeker's side (Neil, 19 Dec 2026).
//
// A job seeker opts in on their My profile page. We send their checked
// registration profile, where they want to work and what they're looking for
// to Candidate Engine (recruiters.the-common-people.com), server to server with
// the shared secret, and it matches them with a partner agency near them.
// The rest runs under the Talent Spotlight and Talent Showcase rules.
//
// Their account id never leaves here: the agency side only knows them by a
// reference made from it with the secret, which can't be turned back.
//
// Off unless SHOWCASE=on and COMQUAT_LINK_SECRET is set (the same secret as
// Candidate Engine's).
const crypto = require("crypto");

const SECRET = () => process.env.COMQUAT_LINK_SECRET || "";
const BASE = () => (process.env.RECRUITERS_URL || "https://recruiters.the-common-people.com").replace(/\/$/, "");
// The two apps can talk. Leaving works whenever this is true, even with the showcase switched off.
const linked = () => SECRET().length >= 32;
const enabled = () => String(process.env.SHOWCASE || "").toLowerCase() === "on" && linked();

const refFor = (userId) => "js_" + crypto.createHmac("sha256", SECRET()).update(`showcase:${userId}`).digest("base64url").slice(0, 40);

async function call(path, body) {
  const r = await fetch(`${BASE()}/api/link/showcase/${path}`, {
    method: "POST", signal: AbortSignal.timeout(20000),
    headers: { "content-type": "application/json", "x-comquat-link": SECRET(), "user-agent": "Comquat Job Seekers" },
    body: JSON.stringify(body)
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(data.error || "The showcase didn't answer. Please try again in a minute."); e.status = r.status >= 500 ? 502 : r.status; throw e; }
  return data;
}

// Their profile as plain words for their recruiter. Pay stays out: they talk
// about that with their recruiter at the interview.
function profileText(p) {
  if (!p) return "";
  const lines = [];
  if (p.headline) lines.push(p.headline);
  if (p.about) lines.push(p.about);
  if (p.strengths && p.strengths.length) lines.push("What I'm best at:\n" + p.strengths.map((s) => `- ${s.skill}${s.proof ? `: ${s.proof}` : ""}`).join("\n"));
  if (p.proud) lines.push(`Proud of: ${p.proud}`);
  if (p.people) lines.push(`With people: ${p.people}`);
  if (p.values && p.values.length) lines.push(`What matters to me: ${p.values.join(", ")}`);
  if (p.learn && p.learn.length) lines.push(`Want to learn: ${p.learn.join(", ")}`);
  if (p.bring) lines.push(`What I'd bring: ${p.bring}`);
  const lf = p.lookingFor || {};
  if (lf.hours) lines.push(`Hours: ${lf.hours}`);
  if (lf.start) lines.push(`Can start: ${lf.start}`);
  return lines.join("\n\n").slice(0, 12000);
}

const join = (userId, b) => call("join", { ref: refFor(userId), ...b });
const status = (userId) => call("status", { ref: refFor(userId) });
const leaveRef = (ref) => call("leave", { ref });
const leave = (userId) => leaveRef(refFor(userId));

module.exports = { enabled, linked, leaveRef, refFor, profileText, join, status, leave };
