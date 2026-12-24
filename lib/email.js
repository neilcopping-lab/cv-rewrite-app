// Resend - two transactional emails per transaction (Section 12): one to the
// candidate confirming, one internal notification so nothing is silently lost.
const brand = require("./brand");
const { SPAM_TEXT } = require("./spamNote");
let resend = null;
function getResend() {
  if (!process.env.RESEND_API_KEY) return null;
  if (!resend) { const { Resend } = require("resend"); resend = new Resend(process.env.RESEND_API_KEY); }
  return resend;
}
const FROM = (process.env.RESEND_FROM || "The Com’mon People <cv@the-common-people.com>").replace(/^"?Comquat[^<]*(?=<)/, "The Com’mon People ");
const NOTIFY = process.env.NOTIFY_EMAIL || "neil.c.copping@outlook.com";

async function sendConfirmation({ to, name, role, designName, attachments }) {
  const r = getResend();
  if (!r || !to) return { skipped: true };
  const hasFiles = attachments && attachments.length;
  const msg = {
    from: FROM, to,
    subject: "Your rewritten CV" + (hasFiles ? " (attached)" : " is ready"),
    text:
`Hi ${name || "there"},

Your CV has been rewritten to align with the ${role ? role + " job" : "job advert"} you gave us, in the ${designName || "chosen"} design.${hasFiles ? "\n\nYour Word and PDF versions are attached to this email." : ""}

You can also download it again any time from the app while you're signed in. If anything reads like it isn't quite you, tweak the Word file, it's yours.

${SPAM_TEXT}

CV Rewrite
From The Com'mon People. Built on mutual aid.`
  };
  if (hasFiles) msg.attachments = attachments; // [{ filename, content(base64) }]
  return r.emails.send(msg);
}

async function sendInternalNotice({ email, role, designId }) {
  const r = getResend();
  if (!r) return { skipped: true };
  return r.emails.send({
    from: FROM, to: NOTIFY,
    subject: `CV Rewrite purchase - ${role || "role"}`,
    text: `A CV Rewrite was generated and paid for.\nCandidate email: ${email || "n/a"}\nTarget role: ${role || "n/a"}\nDesign: ${designId || "n/a"}\nTime: ${new Date().toISOString()}`
  });
}

// Passwordless sign-in: a 6-digit code to type into the page (keeps you on the
// same screen so nothing is lost), plus a backup one-click link.
async function sendMagicLink({ to, link, code }) {
  const r = getResend();
  if (!r || !to) return { skipped: true };
  return r.emails.send({
    from: FROM, to,
    subject: `${code ? code + " is your " : "Your "}sign-in code - CV Rewrite`,
    text:
`Hi,

Your sign-in code is:

    ${code || "(see link below)"}

Type it into the page to sign in and keep your rewritten CV exactly where it is.
The code expires in 30 minutes.

Prefer one click? You can also sign in with this link (opens a new tab):
${link}

If you didn't ask to sign in, you can ignore this email.

${SPAM_TEXT}

CV Rewrite
From The Com'mon People`
  });
}

// New feedback notification (to the internal address).
async function sendFeedbackNotice({ stars, comment, email, role }) {
  const r = getResend();
  if (!r) return { skipped: true };
  const s = Math.max(0, Math.min(5, parseInt(stars, 10) || 0));
  return r.emails.send({
    from: FROM, to: NOTIFY,
    subject: `CV Rewrite feedback - ${"★".repeat(s)}${"☆".repeat(5 - s)} (${s}/5)`,
    text: `New feedback from the CV Rewrite app.

Rating: ${s}/5
Comment: ${comment || "(none)"}
From: ${email || "anonymous"}
Role: ${role || "n/a"}
Time: ${new Date().toISOString()}`
  });
}

// The Talent Showcase: a job seeker aged 16 or 17 asks a trusted adult to say yes.
async function sendShowcaseAdult({ to, adultName, seekerName, link }) {
  const r = getResend();
  if (!r || !to) return { skipped: true };
  return r.emails.send({
    from: FROM, to,
    subject: `${seekerName} would like your OK to join the Talent Showcase`,
    text:
`Hi ${adultName || "there"},

${seekerName} is 16 or 17 and has asked to join the Talent Showcase, from The Com'mon People. They've named you as a trusted adult, so we need your OK first.

What it means:
- A partner recruitment agency near them will interview them and help write their profile. You're welcome to sit in on the interview.
- Employers only ever see an anonymised card first. They see more only after they've signed the agency's terms and ${seekerName} has said yes. Their name only goes when an interview is agreed.
- ${seekerName} can leave at any time, and their card comes down straight away.

Read the details and say yes here (the link works for 7 days):
${link}

If you'd rather not, or you don't know ${seekerName}, just ignore this email and nothing will happen.

${SPAM_TEXT}

The Com’mon People
From The Com'mon People`
  });
}

module.exports = { sendShowcaseAdult, sendConfirmation, sendInternalNotice, sendFeedbackNotice, sendMagicLink, hasKey: () => !!process.env.RESEND_API_KEY };
