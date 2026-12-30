"""The one menu: the same five items on every Com'mon People site and app (24 Dec 2026).
menu(here, button, home, logo, pill) returns the <header class="cqh">.
here: read | loudspeaker | tools | commercial | about | "" ; button: (label, link) or raw HTML."""
CP, CT, REC = "https://the-common-people.com", "https://the-common-people.com/tools", "https://recruiters.the-common-people.com"
CARET = '<svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1l5 5 5-5" stroke="currentColor" stroke-width="2" fill="none"/></svg>'
READ = [("#FF6A00", "Field Guides", "How to get the job, step by step", CP + "/guides"),
        ("#7C3AED", "Dispatches", "Opinion and research, with sources", CP + "/dispatches"),
        ("#CF2138", "Campaigns", "What we're asking the industry to change", CP + "/campaigns"),
        ("#17468F", "Apprenticeships", "For employers and young people", CP + "/apprenticeships"),
        ("#FFB547", "The Commons", "The cartoon family, every episode", CP + "/commons-family")]
TOOLS = [("#E6FF1A", "Beyond the Obvious", "Not sure what's next?", CT + "/beyond-the-obvious.html"),
         ("#FF6A00", "CV Rewrite", "Your CV, rewritten for the job", CT + "/cv-rewrite.html"),
         ("#7C3AED", "CV Builder", "One full CV, built from scratch", CT + "/cv-builder.html"),
         ("#1F6B45", "Interview Prep", "I've got an interview", CT + "/interview-prep.html"),
         ("#CF2138", "Pitch video", "Introduce yourself on video", CT + "/pitch-video.html")]
RECT = [("#7C3AED", "Your own website", "Your name, your look, your jobs", REC + "/#website"),
       ("#5B21B6", "CRM", "Clients, jobs and every conversation", REC + "/#crm"),
       ("#FF6A00", "Candidate Engine", "Interviews into profiles clients read", REC + "/#candidate-engine"),
       ("#1F6B45", "Opportunity Engine", "Who's hiring in your patch", REC + "/#opportunity-engine")]
def row(c, n, w, h, x=""): return f'<a href="{h}"{x}><span class="dot" style="background:{c}"></span><span><b>{n}</b><small>{w}</small></span></a>'
def dd(key, label, rows, here): return f'<div class="cqh-dd{" here" if here == key else ""}"><button type="button" aria-expanded="false">{label} {CARET}</button><div class="cqh-panel">{rows}</div></div>'
def menu(here="", button=("Get The Loudspeaker", CP + "/#subscribe"), home=CP + "/", logo="/img/tcp-logo.svg", pill="", side="", extra="", rel=""):
    f = lambda items: "".join(row(*i) for i in items)
    cur = lambda k: ' aria-current="page"' if here == k else ""
    tools = f(TOOLS) + "<hr>" + row("linear-gradient(120deg,#FFB547,#FF6A00,#F25C54)", "All the free tools", "One free account", CT + "/") + row("#17191C", "Talk it through with Neil", "£45 for half an hour", CP + "/book-a-call")
    rect = f(RECT) + "<hr>" + row("linear-gradient(120deg,#FFB547,#FF6A00,#F25C54)", "Going out on your own?", "See everything you get, free", REC + "/") + row("#17191C", "Talk it through with Neil", "£45 for half an hour", CP + "/book-a-call")
    btn = button if isinstance(button, str) else f'<a class="cqh-signin" href="{button[1]}"{button[2] if len(button) > 2 else ""}>{button[0]}</a>'
    p = f'<span class="cqh-pill">{pill}</span>' if pill else ""
    h = f'''<header class="cqh" data-side="{side}"><div class="cqh-in">
<a class="cqh-brand" href="{home}" aria-label="The Com'mon People, home"><img src="{logo}" alt="The Com'mon People" width="123" height="46">{p}</a>{extra}
<button class="cqh-burger" type="button" aria-label="Menu" aria-expanded="false" aria-controls="cqh-menu"><span></span><span></span><span></span></button>
<nav class="cqh-menu" id="cqh-menu" aria-label="Main">
{dd("read", "Read", f(READ), here)}
<a href="{CP}/loudspeaker"{cur("loudspeaker")}>Loudspeaker</a>
{dd("tools", "Free tools for job seekers", tools, here)}
{dd("commercial", "Free tools for recruiters", rect, here)}
<a href="{CP}/about"{cur("about")}>About</a>
<a class="cqh-app" href="{CP}/get-the-app">Get the apps</a>
{btn}
</nav></div></header>'''
    return h.replace(f'href="{rel}/', 'href="/') if rel else h
