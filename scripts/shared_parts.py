"""One menu, one strip and two footers for every Comquat job seeker page (17 Dec 2026).
Run from anywhere:  python3 scripts/shared_parts.py [path to interview-prep-app-v2]
It rewrites the strip, the header and the footer of each page below, so a change here
changes them all. The full footer is the one on comquat-talent.com; front pages wear it.
Pages inside a tool wear the short one. The styles are in public/css/cq-look.css."""
import os, re, sys
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREP = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", "interview-prep-app-v2")
CT, CP, CV = "https://comquat-talent.com", "https://the-common-people.com", "https://cv.the-common-people.com"
STRIP = f'<div class="cp-strip"><a href="{CP}">Comquat is part of <b>The Com\'mon People</b> <span aria-hidden="true">&rarr;</span></a></div>'

def menu(signin=f"{CV}/account/", out=False, logo="/img/comquat-logo.svg"):
    last = ('<button class="cqh-signin" type="button" id="signout">Sign out</button>' if out else
            f'<a class="cqh-signin" href="{signin}" data-account-link>Sign in</a>')
    return f'''<header class="cqh" data-side="seekers"><div class="cqh-in">
<a class="cqh-brand" href="{CT}/"><img src="{logo}" alt="Comquat" width="150" height="38"></a>
<button class="cqh-burger" type="button" aria-label="Menu" aria-expanded="false" aria-controls="cqh-menu"><span></span><span></span><span></span></button>
<nav class="cqh-menu" id="cqh-menu" aria-label="Comquat">
<a href="{CT}/" aria-current="page">For job seekers</a>
<a href="https://recruiters.the-common-people.com/">For recruiters</a>
<a href="https://comquatsales.com/">For BD teams</a>
<a href="https://comquatsales.com/education">For education <span class="cqh-soon">Soon</span></a>
<a href="{CP}">The Com'mon People</a>
{last}
</nav></div></header>'''

def links(items): return "".join(f'<a href="{h}">{t}</a>' for t, h in items)
TOOLS = [("Beyond the Obvious", f"{CT}/beyond-the-obvious.html"), ("Interview Prep", f"{CT}/interview-prep.html"), ("CV Rewrite", f"{CT}/cv-rewrite.html"), ("CV Builder", f"{CT}/cv-builder.html"), ("Pitch video", f"{CT}/pitch-video.html"), ("All five tools", f"{CT}/"), ("My account", f"{CV}/account/me.html")]
ABOUT = [("About", f"{CT}/about.html"), ("Our AI promise", f"{CT}/ai-promise.html"), ("FAQs", f"{CT}/faqs.html"), ("The Com'mon People", CP), ("Free Field Guides", f"{CP}/guides"), ("Book a coaching call", "https://cal.com/the-common-people.com/interviewcoaching")]
SAFE = f"{CV}/safeguarding.html"
def full(): return f'''<footer class="cqf"><div class="cqf-in">
<div class="cqf-cols">
<div><a class="cqf-logo" href="{CT}/" aria-label="Comquat, home"><img src="/img/comquat-logo-reversed.svg" alt="Comquat" width="150" height="38"></a>
<p>The family of apps from <a href="{CP}">The Com'mon People</a>. Free tools to help you get the job you actually want.</p>
<p>Get The Loudspeaker, our free monthly email for both sides of recruitment.</p><a class="cqf-btn" href="{CP}/loudspeaker">Sign up free</a></div>
<div><h2>For job seekers</h2><nav aria-label="For job seekers">{links(TOOLS)}</nav></div>
<div><h2>Comquat</h2><nav aria-label="About Comquat">{links(ABOUT)}</nav></div>
</div>
<div class="cqf-contact"><div><b>Questions or worries</b><a href="mailto:customer.service@the-common-people.com">customer.service@the-common-people.com</a><br>A real person will reply.</div>
<div><b>Anything about your data</b><a href="mailto:privacy@the-common-people.com">privacy@the-common-people.com</a></div>
<div><b>Registered office</b>Comquat Ventures UK Ltd, 102 Stevenage Road, Hitchin, SG4 9DQ</div></div>
<div class="cqf-end"><span>&copy; 2026 Comquat Ventures UK Ltd. Registered in England and Wales, company number 17581616.</span>
<nav aria-label="Policies">{links([("All our policies", CP + "/policies"), ("Privacy notice", "/privacy.html"), ("Terms", CV + "/terms.html"), ("Keeping you safe", SAFE), ("Accessibility", CP + "/accessibility"), ("Our AI promise", CT + "/ai-promise.html")])}</nav></div>
</div></footer>'''
def short(): return f'''<footer class="cqf cqf-short"><div class="cqf-in"><span>&copy; 2026 Comquat, from <a href="{CP}">The Com'mon People</a>. Run by Comquat Ventures UK Ltd.</span>
<nav aria-label="Help and policies">{links([("Privacy notice", "/privacy.html"), ("Terms", CV + "/terms.html"), ("Keeping you safe", SAFE), ("Report a concern", SAFE + "#report"), ("Accessibility", CP + "/accessibility"), ("Book a coaching call", "https://cal.com/the-common-people.com/interviewcoaching")])}</nav></div></footer>'''

def prep_in(p): return f"{CV}/account/?next=https%3A%2F%2Fprep.the-common-people.com%2F{p}"
A, P = "accounts/public/", "public/"
PAGES = [(HERE, P + f + ".html", full, {}) for f in ("index", "cv-builder", "options", "pitch-video", "find-a-job")] \
  + [(HERE, P + f + ".html", short, {}) for f in ("app", "master", "options-app", "privacy", "terms", "safeguarding", "jobseekers", "job-finder", "intro-video", "registration", "showcase-adult")] \
  + [(HERE, A + "index.html", short, {}), (HERE, A + "reset.html", short, {}), (HERE, A + "save-profile.html", short, {}), (HERE, A + "me.html", short, {"out": True})] \
  + [(PREP, P + "index.html", full, {"signin": prep_in("app.html")}), (PREP, P + "app.html", short, {"signin": prep_in("app.html")}), (PREP, P + "privacy.html", short, {"signin": prep_in("app.html")})]

def fit(t, foot, opts):
    t = re.sub(r'<div class="cp-strip".*?</div>\s*', "", t, count=1, flags=re.S)
    if '<header class="js-top">' in t:  # the app's own home: the menu shows in a browser, its own bar in the app
        t = re.sub(r'<header class="cqh".*?</header>\s*', "", t, count=1, flags=re.S)
        t = t.replace('<header class="js-top">', STRIP + menu(**opts) + '\n<header class="js-top">', 1)
    else:
        t, n = re.subn(r'<header class="(?:cqh|cq-head)".*?</header>', lambda m: STRIP + menu(**opts), t, count=1, flags=re.S); assert n == 1
    t = re.sub(r'\n?<footer\b.*?</footer>\n?', "\n", t, flags=re.S)
    if '<p class="js-foot">' in t: t = re.sub(r'\s*<p class="js-foot">.*?</p>', "", t, count=1, flags=re.S)
    i = t.rindex("</main>") + len("</main>")
    return t[:i] + "\n" + foot() + t[i:]
if __name__ == "__main__":
    for root, f, foot, opts in PAGES:
        p = os.path.join(root, f); old = open(p, encoding="utf-8").read(); new = fit(old, foot, opts)
        if new != old: open(p, "w", encoding="utf-8").write(new)
        print(("changed  " if new != old else "the same ") + f)
