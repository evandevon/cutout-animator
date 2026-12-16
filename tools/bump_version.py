"""Give the site a new version number: run before each push.
Updates version.json, the version shown at the top of the page, and the ?v= on every script and style link,
so iPads fetch the new files instead of using old ones they kept."""
import json, re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
vf = root / 'version.json'
n = json.loads(vf.read_text())['n'] + 1 if vf.exists() else 1
v = f'1.{n}'
vf.write_text(json.dumps({'n': n, 'v': v}) + '\n')
p = root / 'index.html'; s = p.read_text()
s = re.sub(r'((?:src|href)="(?!https?:)[^"?]+\.(?:js|css))(\?v=[^"]*)?"', lambda m: f'{m.group(1)}?v={v}"', s)
s = re.sub(r'<span id="ver"[^>]*>[^<]*</span>', f'<span id="ver" title="Version">v{v}</span>', s)
s = re.sub(r"window\.APP_VERSION='[^']*'", f"window.APP_VERSION='{v}'", s)
p.write_text(s)
# the offline copy: every file the app uses (not the tools or docs), with the version, so a new version is fetched in full
import subprocess, urllib.parse
files = subprocess.run(['git','ls-files'],cwd=root,capture_output=True,text=True).stdout.splitlines()
skip = ('tools/','docs/','.git','README','sw.js')
keep = ['./'] + [urllib.parse.quote(f) for f in files if not f.startswith(skip) and not f.endswith('.py')]
for extra in ('manifest.json','icon-192.png','icon-512.png','apple-touch-icon.png','sw.js'):
    pass
# scripts and the style sheet are asked for with ?v=, so keep them under that name too
idx = (root/'index.html').read_text()
keep += sorted(set(re.findall(r'(?:src|href)="((?!https?:)[^"]+\?v=[^"]+)"', idx)))
sw = root/'sw.js'; t = sw.read_text()
t = re.sub(r"const VERSION='[^']*';", f"const VERSION='{v}';", t)
t = re.sub(r"const FILES=\[.*?\];", 'const FILES='+json.dumps(sorted(set(keep)))+';', t, flags=re.S)
sw.write_text(t); vf.write_text(json.dumps({'n': n, 'v': v, 'files': len(set(keep))}) + '\n'); print('version', v, '·', len(set(keep)), 'files kept for offline')
