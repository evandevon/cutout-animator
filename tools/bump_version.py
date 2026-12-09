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
p.write_text(s); print('version', v)
