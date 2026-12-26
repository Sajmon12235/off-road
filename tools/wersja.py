#!/usr/bin/env python3
"""Nowa wersja gry: liczy sumy plików i zapisuje game/version.json.
Użycie: python3 tools/wersja.py 1.2 "Co nowego" "Druga zmiana"
Potem wypchnij zmiany na gałąź main, a aplikacja zobaczy aktualizację."""
import hashlib, json, pathlib, sys
if len(sys.argv) < 3: sys.exit(__doc__)
g = pathlib.Path(__file__).resolve().parent.parent / 'game'; v = g / 'version.json'
old = json.loads(v.read_text('utf-8')) if v.exists() else {'build': 0, 'minShell': 1}
files = [{'path': p.relative_to(g).as_posix(), 'size': p.stat().st_size, 'sha256': hashlib.sha256(p.read_bytes()).hexdigest()} for p in sorted(g.rglob('*')) if p.is_file() and p != v]
v.write_text(json.dumps({'build': old['build'] + 1, 'version': sys.argv[1], 'minShell': old['minShell'], 'notes': sys.argv[2:], 'files': files}, ensure_ascii=False, indent=1) + '\n', 'utf-8')
print('wersja', sys.argv[1], 'numer', old['build'] + 1)
