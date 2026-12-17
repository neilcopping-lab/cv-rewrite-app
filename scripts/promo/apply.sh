set -e
cd /home/claude/promo; python3 make.py >/dev/null 2>&1
python3 - <<'E'
p='/home/claude/cv-rewrite-app/public/index.html'; s=open(p).read()
i=s.index('<section class="cvx cvx-designs"'); j=s.index('<script src="/js/cvx.js'); s=s[:i]+open('/home/claude/promo/app.html').read()+s[j:]; open(p,'w').write(s)
E
cd ../comquat-site; python3 build.py | head -1
