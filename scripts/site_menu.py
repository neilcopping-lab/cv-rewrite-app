"""The one menu: the same five items on every Com'mon People site and app (24 Dec 2026).
menu(here, button, home, logo, pill) returns the <header class="cqh">.
here: read | loudspeaker | tools | commercial | about | "" ; button: (label, link) or raw HTML."""
CP, CT, REC, BD = "https://the-common-people.com", "https://comquat-talent.com", "https://recruiters.the-common-people.com", "https://comquatsales.com"
CARET = '<svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1l5 5 5-5" stroke="currentColor" stroke-width="2" fill="none"/></svg>'
READ = [("#FF8A1F", "Field Guides", "How to get the job, step by step", CP + "/guides"),
        ("#1F6B45", "Dispatches", "Opinion and research, with sources", CP + "/dispatches"),
        ("#CF2138", "Campaigns", "What we're asking the industry to change", CP + "/campaigns"),
        ("#17468F", "Apprenticeships", "For employers and young people", CP + "/apprenticeships"),
        ("#FFB547", "The Commons", "The cartoon family, every episode", CP + "/commons-family")]
TOOLS = [("#E6FF1A", "Beyond the Obvious", "Not sure what's next?", CT + "/beyond-the-obvious.html"),
         ("#FF8A1F", "CV Rewrite", "Your CV, rewritten for the job", CT + "/cv-rewrite.html"),
         ("#7C3AED", "CV Builder", "One full CV, built from scratch", CT + "/cv-builder.html"),
         ("#1F6B45", "Interview Prep", "I've got an interview", CT + "/interview-prep.html"),
         ("#CF2138", "Pitch video", "Introduce yourself on video", CT + "/pitch-video.html")]
COMM = [("#5B21B6", "For recruiters", "One CRM, with engines built in", REC + "/"),
        ("#17468F", "For BD teams", "Know them before you call", BD + "/"),
        ("#1F4D2E", 'For education <span class="cqh-soon">Soon</span>', "For colleges and training providers", BD + "/education")]
def row(c, n, w, h, x=""): return f'<a href="{h}"{x}><span class="dot" style="background:{c}"></span><span><b>{n}</b><small>{w}</small></span></a>'
def dd(key, label, rows, here): return f'<div class="cqh-dd{" here" if here == key else ""}"><button type="button" aria-expanded="false">{label} {CARET}</button><div class="cqh-panel">{rows}</div></div>'
def menu(here="", button=("Get The Loudspeaker", CP + "/#subscribe"), home=CP + "/", logo="/img/tcp-logo.svg", pill="", side="", extra="", rel=""):
    f = lambda items: "".join(row(*i) for i in items)
    cur = lambda k: ' aria-current="page"' if here == k else ""
    tools = f(TOOLS) + "<hr>" + row("linear-gradient(120deg,#FFB547,#FF8A1F,#F25C54)", "All the free tools", "One free account", CT + "/") + \
        row("#17191C", "Book a coaching call", "One to one with Neil", "https://cal.com/the-common-people.com/interviewcoaching", ' target="_blank" rel="noopener"')
    btn = button if isinstance(button, str) else f'<a class="cqh-signin" href="{button[1]}"{button[2] if len(button) > 2 else ""}>{button[0]}</a>'
    p = f'<span class="cqh-pill">{pill}</span>' if pill else ""
    h = f'''<header class="cqh" data-side="{side}"><div class="cqh-in">
<a class="cqh-brand" href="{home}" aria-label="The Com'mon People, home"><img src="{logo}" alt="The Com'mon People" width="123" height="46">{p}</a>{extra}
<button class="cqh-burger" type="button" aria-label="Menu" aria-expanded="false" aria-controls="cqh-menu"><span></span><span></span><span></span></button>
<nav class="cqh-menu" id="cqh-menu" aria-label="Main">
{dd("read", "Read", f(READ), here)}
<a href="{CP}/loudspeaker"{cur("loudspeaker")}>Loudspeaker</a>
{dd("tools", "Free tools", tools, here)}
{dd("commercial", "Commercial", f(COMM), here)}
<a href="{CP}/about"{cur("about")}>About</a>
<a class="cqh-app" href="{CP}/get-the-app">Get the apps</a>
{btn}
</nav></div></header>'''
    return h.replace(f'href="{rel}/', 'href="/') if rel else h
