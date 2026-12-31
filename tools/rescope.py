#!/usr/bin/env python3
"""Create a copy of this ServiceNow app under a different scope.

    python tools/rescope.py --scope x_<company code>_conflu --out <new folder>

The source app is never modified. The copy is a NEW application:
  * the scope is replaced everywhere, including file names and gzipped flow data
  * every record the app defines gets a new sys_id, derived from the target scope,
    so re-running for the same scope yields the same app (an upgrade, not a duplicate)
  * sys_ids the app only references (out-of-box records) are left alone
  * deletion history is dropped, and OAuth client credentials are blanked
The result is then reversed and compared with the source; any difference is an error.
"""
import argparse, base64, gzip, hashlib, re, sys
import xml.etree.ElementTree as ET
from pathlib import Path

HEX = re.compile(r'(?<![0-9a-f])[0-9a-f]{32}(?![0-9a-f])')
BLOB = re.compile(r'H4sI[A-Za-z0-9+/]{16,}={0,2}')  # base64 of a gzip header
SECRETS = re.compile(r'<(client_id|client_secret|redirect_url)>[^<]*</\1>')


def read(p):
    return p.read_bytes().decode('utf-8')


def rewrite(text, old, new, ids):
    def blob(m):
        try:
            raw = gzip.decompress(base64.b64decode(m[0], validate=True)).decode('utf-8')
        except Exception as e:
            sys.exit(f'Cannot decode embedded gzip data: {e}')
        out = rewrite(raw, old, new, ids)
        if out == raw:
            return m[0]
        return base64.b64encode(gzip.compress(out.encode('utf-8'), mtime=0)).decode()
    text = BLOB.sub(blob, text)
    return HEX.sub(lambda m: ids.get(m[0], m[0]), text.replace(old, new))


def expand(text):
    """Unpack gzip data so content is compared, not compression output."""
    return BLOB.sub(lambda m: expand(gzip.decompress(base64.b64decode(m[0])).decode('utf-8')), text)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--scope', required=True, help='target scope, e.g. x_acme_conflu (max 18 characters)')
    ap.add_argument('--out', required=True, type=Path, help='new or empty output folder')
    a = ap.parse_args()
    if not re.fullmatch(r'x_[a-z0-9]+_[a-z0-9_]*[a-z0-9]', a.scope) or len(a.scope) > 18:
        sys.exit('Scope must look like x_<company code>_<name> and be at most 18 characters.')
    if a.out.exists() and any(a.out.iterdir()):
        sys.exit(f'{a.out} is not empty.')

    repo = Path(__file__).resolve().parent.parent
    src = repo / re.search(r'^path=/?(\S+)', read(repo / 'sn_source_control.properties'), re.M)[1]
    app = ET.parse(next(src.glob('sys_app_*.xml'))).find('sys_app')
    old = app.findtext('scope')
    if a.scope == old:
        sys.exit('Target scope is the same as the current scope.')

    files, skipped = {}, []
    for p in sorted(src.rglob('*.xml')):
        t = read(p)
        # The checksum covers the original files, and deletions belong to the original app.
        if ET.fromstring(t.encode('utf-8')).find('sys_metadata_delete') is not None:
            skipped.append(p.name)
            continue
        if p.name.startswith('oauth_entity_') and '<oauth_entity ' in t:
            t = SECRETS.sub(r'<\1/>', t)
        files[p.relative_to(src).as_posix()] = t

    own = {i for t in files.values() for i in re.findall(r'<sys_id>([0-9a-f]{32})</sys_id>', t)}
    ids = {i: hashlib.md5(f'{a.scope}:{i}'.encode()).hexdigest() for i in own}
    back = {v: k for k, v in ids.items()}
    assert len(back) == len(ids)

    out = {rewrite(n, old, a.scope, ids): rewrite(t, old, a.scope, ids) for n, t in files.items()}

    # Verify before writing anything.
    assert len(out) == len(files), 'file name collision'
    prefix = '_'.join(old.split('_')[:2]) + '_'
    for n, t in out.items():
        ET.fromstring(t.encode('utf-8'))
        full = n + expand(t)
        if old in full or (prefix in full and not a.scope.startswith(prefix)):
            sys.exit(f'Old scope still present in {n}')
        if own & set(HEX.findall(full)):
            sys.exit(f'Old sys_id still present in {n}')
        n0 = rewrite(n, a.scope, old, back)
        if expand(rewrite(t, a.scope, old, back)) != expand(files[n0]):
            sys.exit(f'Reverse check failed for {n}')

    new_id = ids[app.findtext('sys_id')]
    for n, t in out.items():
        p = a.out / new_id / n
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(t.encode('utf-8'))
    (a.out / 'sn_source_control.properties').write_text(f'path={new_id}\n')
    print(f'{old} -> {a.scope}\napp sys_id {new_id}\n{len(out)} files, {len(ids)} new sys_ids, '
          f'reverse check passed\ndropped {len(skipped)} deletion records:')
    print('\n'.join('  ' + s for s in skipped))
    print(f'app folder: {a.out / new_id}')


if __name__ == '__main__':
    main()
