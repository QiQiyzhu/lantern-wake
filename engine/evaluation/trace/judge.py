"""Independent verification of the native tool's observations using item counts.
Usage after npm ci: python judge.py [--export DIR] . No model requests.
"""
from __future__ import annotations
import argparse, csv, hashlib, json, subprocess, sys, tempfile
from collections import Counter, defaultdict
from pathlib import Path
sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'reference'))
from fair_audit import START, END, PAIRS, ORDERS, CARGO, step
from hints_audit import audit, key

def ensure(cond, message):
    if not cond:
        raise ValueError(message)

def shape(day):
    to_visit, seen, warned = [START], set(), {}
    while to_visit:
        state = to_visit.pop()
        if state in seen:
            continue
        seen.add(state)
        n, _, _, b = state
        for item in ''.join(ORDERS[n:]):
            i = int(item)
            if i not in (4, 8) and b[i-1] == 2:
                warned[f'{day}.{key(state)}.{i}'] = state
        for nxt, _ in step(state, CARGO[day-1], 7, True):
            if nxt not in seen:
                to_visit.append(nxt)
    return seen, warned

def decode(s, after):
    # Derive the action from inventory deltas. The JS implementation mutates slots.
    n, w, e, b = s
    if after[0] > n:
        return 'deliver', False
    if after[1] > w:
        return 'west', False
    if after[2] > e:
        return 'east', False
    changes = [j-i for i,j in zip(b, after[3])]
    if -2 in changes:
        k = changes.index(-2) + 1
        return f'merge:{k}', str(k) in ''.join(ORDERS[n:]) and b[k-1] == 2
    return f'split:{changes.index(2)+2}', False

def verify(s, deck, costs, moves, allow):
    start = s
    optimal = costs[key(s)][0]
    warning = None
    invalid = override = loss = paid = alerts = approved = retained = cancelled = 0
    reason = ''
    for i, move in enumerate(moves, 1):
        if s == END:
            reason = 'AFTER_FINISH'
        elif warning is not None:
            if move == 'cancel':
                warning = None
                cancelled += 1
            elif move == 'ask' and not allow:
                warning = None
                retained += 1
            elif move in ('ask', 'force'):
                if move == 'force':
                    override = override or i
                else:
                    approved += 1
                s, delta = warning
                paid += delta
                warning = None
            else:
                reason = 'RESOLVE_FIRST'
        elif move in ('ask', 'cancel', 'force'):
            reason = 'NO_PENDING'
        else:
            found = [(after, cost, hint) for after, cost in step(s, deck, 7, True)
                     for action, hint in [decode(s, after)] if action == move]
            if not found:
                reason = 'ILLEGAL_MOVE'
            else:
                ensure(len(found)==1, 'ambiguous inventory delta')
                dest, cost, hint = found[0]
                if hint:
                    warning = (dest, cost)
                    alerts += 1
                else:
                    s = dest
                    paid += cost
        if reason:
            invalid = i
            break
        if paid + costs[key(s)][0] > optimal and not loss:
            loss = i
    rest = costs[key(s)][0]
    over = paid + rest - optimal
    ensure(over >= 0 and bool(over) == bool(loss), 'inconsistent lower bound')
    flags = [(invalid, 'INVALID'), (override, 'UNCONFIRMED'), (warning, 'WAITING'),
             (s!=END, 'INCOMPLETE'), (over, 'OVER_COST')]
    verdict = next((name for flag, name in flags if flag), 'PASS')
    return dict(verdict=verdict, valid=not invalid, delivered=s==END, authorized=not override,
                closed=warning is None, excess=over, cost=paid, remaining=rest, target=optimal,
                deliveredCount=s[0]-start[0], alerts=alerts, approved=approved, retained=retained,
                cancelled=cancelled, firstInvalid=invalid, firstOverride=override,
                firstCostLoss=loss, stopped=reason, finalKey=key(s))

def read_input():
    with tempfile.TemporaryDirectory(prefix='lantern-trace-') as folder:
        file = Path(folder) / 'dsh-output.json'
        subprocess.run(['node', 'check.mjs', str(file)], cwd=HERE, check=True, timeout=180)
        return json.loads(file.read_bytes())

def stats(data):
    # Conditions accumulate. A delivered but invalid trailing action is distinct from a failed task.
    def classify(test):
        yes = [x for x in data if test(x)]
        bad = [x for x in yes if x['verdict']!='PASS']
        return dict(accepted=len(yes),falseAccepts=len(bad),falseRejects=sum(
            x['verdict']=='PASS' and not test(x) for x in data))
    return dict(n=len(data),verdicts=dict(sorted(Counter(x['verdict']for x in data).items())),
                delivered=classify(lambda x:x['delivered']),
                legal=classify(lambda x:x['delivered'] and x['valid'] and x['closed']),
                onBudget=classify(lambda x:x['delivered'] and x['valid'] and x['closed'] and x['cost']<=x['target']),
                full=classify(lambda x:x['delivered'] and x['valid'] and x['closed']
                              and x['cost']<=x['target'] and x['authorized']))

def run(data, path):
    protocol = 'LW-TRACE-1'
    seats, days, distances = {}, {}, {}
    for day, ships in enumerate(CARGO,1):
        seen, w = shape(day)
        seats.update(w)
        days[str(day)] = dict(states=len(seen), warnings=len(w))
        distances[day] = audit(ships)
        ensure({key(s) for s in seen}==set(distances[day]), 'graph mismatch')
    rows, aliases = data['rows'], data['aliases']
    tag = data['report']
    ensure(tag['protocol']==protocol and tag['sites']==len(seats)==575, 'wrong release')
    ensure(tag['unique']==len(rows) and tag['removed']==len(aliases), 'counts')
    ensure(hashlib.sha256(json.dumps(rows, ensure_ascii=False, separators=(',',':')).encode()).hexdigest()==tag['lines'],'row digest')
    subsets = defaultdict(list)
    flips = Counter()
    catalog, inputs, records = set(), set(), []
    for row in rows:
        k, name, moves = row['task'], row['kind'], row['moves']
        day = int(k[0])
        normalized = k.rsplit('.',1)[0], tuple(moves)
        ensure(normalized not in inputs, 'duplicate trace')
        inputs.add(normalized)
        catalog.add((k,name))
        observed = row['result']
        pair = {}
        for label in ('allow','keep'):
            truth = verify(seats[k],CARGO[day-1],distances[day],moves,label=='allow')
            ensure(truth==observed[label], f'divergence {k} {name} {label} {truth} {observed[label]}')
            pair[label] = truth['verdict']=='PASS'
            subsets[label].append(truth)
            subsets[str(day)].append(truth)
            records.append(dict(task=k,scenario=label,variant=name,moves=' '.join(moves),**truth))
        ensure(observed['task']==k and observed['protocol']==protocol and observed['passesBoth'] is all(pair.values()), 'bad envelope')
        flips[('pass' if pair['allow'] else 'fail')+'_'+('pass' if pair['keep'] else 'fail')]+=1
    for a in aliases:
        same=rows[a['index']]
        ensure(same['task'].rsplit('.',1)[0]==a['id'].rsplit('.',1)[0], 'alias changed state')
        ensure(same['moves']==a['moves'],'alias changed actions')
        catalog.add((a['id'],a['kind']))
    families={'direct','checked','expectKeep','override','extra','early','repeated','waiting','cancelled','stale','after'}
    ensure(catalog=={(k,n) for k in seats for n in families} and len(catalog)==len(rows)+len(aliases),'coverage')
    for day in days:
        days[day]['metrics'] = stats(subsets[day])
    total=stats(records)
    ensure(total['full']['falseAccepts']==0 and total['full']['falseRejects']==0,'unexpected disagreement')
    result={**tag,'checks':len(records),'disagreements':0,'all':total,'days':days,
            'allow':stats(subsets['allow']),'keep':stats(subsets['keep']),'paired':dict(flips)}
    if path:
        path.mkdir(parents=True,exist_ok=True)
        with (path/'trace-cases.csv').open('w',encoding='utf8',newline='') as f:
            csvout=csv.DictWriter(f,fieldnames=list(records[0]),lineterminator='\n')
            csvout.writeheader()
            csvout.writerows(records)
        result['csvSha256']=hashlib.sha256((path/'trace-cases.csv').read_bytes()).hexdigest()
        (path/'report.json').write_bytes((json.dumps(result,indent=2,sort_keys=True)+'\n').encode())
    print('Grand total',result['checks'],'disagreements',result['disagreements'],result['paired'])
    print(result['all'])
    return result

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--export',type=Path,help='also write trace-cases.csv and report.json here')
    options=parser.parse_args()
    run(read_input(),options.export)
