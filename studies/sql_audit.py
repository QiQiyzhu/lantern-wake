"""Rebuild the analysis desk in native SQLite and check a downloaded copy.
Usage: python studies/sql_audit.py [Lantern-Wake.sqlite]
Only the bundled fixture and your own exported file should be used.
"""
from contextlib import closing
import json
import pathlib
import sqlite3
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
START = 20261228
raw = json.loads((HERE.parent/'docs'/'data'/'paired.json').read_text(encoding='utf-8'))
material = json.loads(subprocess.check_output(['node', str(HERE/'query_fixture.js')]))
tasks = material['tasks']


def packed(row):
    level, policy, seed, a, b = row
    return level, policy, seed, int(a[0] == 1), int(b[0] == 1), a[0], b[0], a[1], b[1], b[14], b[15]


def verify(db, subset=False):
    branch = 'subset' if subset else 'full'
    size = 2304 if subset else 18432
    rows = [packed(r) for r in raw if not subset or r[2] < START+64]
    assert len(rows) == size
    assert db.execute('SELECT * FROM pairs ORDER BY level,policy,seed').fetchall() == sorted(rows)
    db.execute('PRAGMA query_only=ON')
    for name, item in tasks.items():
        cur = db.execute(item['sql'])
        assert [c[0] for c in cur.description] == item['cols'], name
        values = sorted(cur.fetchall())
        expected = sorted(map(tuple, item[branch]))
        assert len(values) == len(expected) and values == expected, (branch, name)
        print(f'{branch:6} {name:9} {len(values):3} rows OK')
    balances = db.execute(
        'SELECT SUM(balance),SUM(bonus_balance),COUNT(*) FROM book_steps WHERE t=48'
    ).fetchone()
    assert balances[2] == size//48, balances
    if not subset:
        assert balances == (66973, 68145, 384), balances
    print('final balances, number of ledgers', balances)


def main():
    for subset in [False, True]:
        with closing(sqlite3.connect(':memory:')) as db:
            db.executescript(material['schema'])
            with db:
                db.executemany('INSERT INTO pairs VALUES (?,?,?,?,?,?,?,?,?,?,?)',
                               (packed(r) for r in raw if not subset or r[2] < START+64))
            verify(db, subset)
    if len(sys.argv) > 1:
        path = pathlib.Path(sys.argv[1]).resolve()
        with closing(sqlite3.connect(path.as_uri()+'?mode=ro', uri=True)) as db:
            db.execute('PRAGMA trusted_schema=OFF')
            assert db.execute('PRAGMA integrity_check').fetchone() == ('ok',)
            verify(db)
            print('export verified')
    print('Python SQLite', sqlite3.sqlite_version, 'matches the JavaScript reference.')


if __name__ == '__main__':
    main()
