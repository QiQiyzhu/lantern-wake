"""Differential rules, UI and mutation checks. Python >=3.10, Node >=22.18, Godot 4.6.
Run 'python evaluation/run.py --mutations' from this folder. No network or accounts.
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
sys.dont_write_bytecode = True
BASE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BASE / "reference"))
from hints_audit import audit, CARGO

def cli(command, limit=150):
    return subprocess.run(list(map(str, command)), cwd=BASE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                          timeout=limit, encoding="utf-8", errors="replace")

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def fixtures(where, seed):
    build = cli(["node", BASE/"evaluation/reference.mjs", where, seed])
    if build.returncode:
        raise RuntimeError(build.stdout)
    board = json.loads(build.stdout)
    # Third implementation: Dijkstra on inventory counts, no positions or slide edges.
    oracle = [audit(deck) for deck in CARGO]
    seen = set()
    with where.open(encoding="utf-8") as stream:
        header = json.loads(next(stream))
        for line in stream:
            sample = json.loads(line)
            i = sample["s"]["id"]
            k = sample["k"]
            if oracle[i][k] != [sample["cost"], sample["warnings"]]:
                raise ValueError(f"Reference disagreement in voyage {i+1}, state {k}")
            seen.add((i,k))
    assert len(seen) == sum(map(len, oracle)) == board["states"]
    assert len(header["actions"]) == len(set(map(str,header["actions"]))) == board["perLayout"]
    assert board["legal"] + board["illegal"] == board["perLayout"] * board["samples"]
    board["dijkstra"] = len(seen)
    board["fixtureSHA256"] = digest(where)
    return board

def check(godot, folder, work, kind, name, initial=False):
    prefix = [godot, "--headless", "--path", folder]
    result = work/(name+".json")
    if kind == "rule":
        cmd = prefix + ["--script", "res://tests/check.gd", "--",work/"refs.jsonl",result]
    else:
        cmd = prefix + ["--fixed-fps","60","--quit-after","2600","--","--scene-test",result]
    if initial:
        cmd.append("--initial")
    executed = cli(cmd)
    if "SCRIPT ERROR" in executed.stdout or "ERROR:" in executed.stdout:
        raise RuntimeError(f"{name} failed to run. This is not a test detection.\n"+executed.stdout[-1000:])
    if executed.returncode == 4 and kind == "ui":
        line = re.search(r"Scene check failed: (.+?)  frame (\d+)",executed.stdout)
        if not line:
            raise ValueError(executed.stdout)
        return {"result":"scene", "where":line[1], "frame":int(line[2])}
    if not result.exists():
        raise RuntimeError(f"No verdict for {name}\n"+executed.stdout[-1000:])
    row = json.loads(result.read_text(encoding="utf-8"))
    if kind == "rule" and executed.returncode == 3 and row["result"] != "pass":
        return row
    if executed.returncode != 0 or (kind == "rule" and row["result"] != "pass"):
        raise RuntimeError(executed.stdout[-1200:])
    return dict(row, result="pass")

# Change exactly one site per fresh copy. No test code edits, no self-reporting mutants.
# The expected result is kept separate from the harness. Compile errors never count as detections.
FAULTS = [
 ("R01","rules","固定只给第二单预警","return k + 1","return 2"),
 ("R02","rules","合成时忽略剩下的同级物品","if t.board.has(used):","if t.board.count(used) > 1:"),
 ("R03","rules","认为两座港口共用一份来货表","lane * 4 + s.pier[lane] + offset","s.pier[lane] + offset"),
 ("R04","rules","取消顺风接船免步","t.spent -= 1\n\t\t\tt.wind","t.spent -= 0\n\t\t\tt.wind"),
 ("R05","rules","把海螺拆成错误等级","b[b.find(0)] = value - 1","b[b.find(0)] = value if value == 6 else value - 1"),
 ("R06","rules","合成物放回错误格子","b[i] = 0\n\t\tb[j] = value + 1","b[j] = 0\n\t\tb[i] = value + 1"),
 ("R07","rules","免费移动被记作一步","b[j] = value\n\t\tt.spent -= 1","b[j] = value\n\t\tt.spent -= 0"),
 ("R08","rules","误收多余的交单参数",'a.size() != 1 or not ready(s)','a.size() < 1 or not ready(s)'),
 ("R09","rules","按道具等级合并，忽略材料种类","b[j] == value and rank_of(value) < 4","rank_of(b[j]) == rank_of(value) and rank_of(value) < 4"),
 ("R10","rules","同一格自己合自己","or i == a[2]:","or i == 77:"),
 ("R11","rules","提示只顾省步，忽略警告次数","pred[1] * stride + pred[2]","pred[1] * stride"),
 ("R12","rules","只保留一种材料的库存状态","if n != 0:","if n != 0 and n != 8:"),
 ("R13","rules","第二笔订单按错等级扣货","[[2, 6], [3, 7], [4, 8]]","[[2, 6], [3, 6], [4, 8]]"),
 ("R14","rules","允许覆盖已有物品",'a[0] == "slide" and b[j] == 0','a[0] == "slide" and b[j] >= 0'),
 ("R15","rules","建议永远返回固定的起手式","if s.id != route or not labels.has(key(s)):",'if s.sent == 1:\n\t\treturn ["pair", 0, 1]\n\tif s.id != route or not labels.has(key(s)):'),
 ("U01","workshop","取消预警后错误扣步",'note = "kept"','s.spent += 1\n\t\t\t\tnote = "kept"'),
 ("U02","workshop","西港与东港显示相同的额外步数","1 + graph.left(t) - graph.left(s)","1"),
 ("U03","workshop","点击继续合成却丢弃操作",'return commit(pending)','pending = []\n\t\t\t\treturn "kept"'),
 ("U04","workshop","预警还没确认就写入合成结果","pending = a.duplicate()","pending = a.duplicate()\n\t\ts.spent += 1"),
 ("U05","harbour","弹窗后仍能点到底层按钮",'zones.clear()\n\tdraw_rect(Rect2(0,0,1440,900), Color("010c17c4"))','draw_rect(Rect2(0,0,1440,900), Color("010c17c4"))'),
 ("U06","harbour","鼠标选格错位一格",'var name_id = "slot" + str(idx)','var name_id = "slot" + str((idx + 1) % 7)'),
 ("U07","harbour","按空格误撤销",'KEY_SPACE:"deliver"','KEY_SPACE:"undo"'),
 ("U08","workshop","退一步却回到错误的历史位置","s = journal.pop_back()","s = journal.pop_front()"),
]
CONTROLS = [
 ("C01","rules","交单检查的等价写法","a.size() != 1 or not ready(s)","not ready(s) or a.size() != 1"),
 ("C02","workshop","预警成本的等价移项","1 + graph.left(t) - graph.left(s)","graph.left(t) - graph.left(s) + 1"),
]
def main():
    if not __debug__:
        raise RuntimeError("Verification requires Python assertions enabled.")
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--godot",default=os.getenv("GODOT") or shutil.which("godot") or "godot4")
    ap.add_argument("--seed",type=int,default=281226)
    ap.add_argument("--mutations",action="store_true")
    ap.add_argument("--out",type=Path)
    args = ap.parse_args()
    version = cli([args.godot, "--headless", "--version"]).stdout.strip().splitlines()[-1]
    if not version.startswith("4."):
        raise RuntimeError(version)
    source = BASE / "native"
    manifest = {p.relative_to(BASE).as_posix():digest(p) for sub in ["native","reference","evaluation"]
                for p in sorted((BASE/sub).rglob("*")) if p.is_file() and p.suffix in
                (".gd",".tscn",".godot",".js",".py",".mjs",".mp3",".webp") and ".godot" not in p.parts}
    result = {"format":"LF-G1", "godot":version, "node":cli(["node","--version"]).stdout.strip(),
              "files":manifest, "mutations":[], "controls":[], "initial":[], "extraInventoryProbes":1}
    with tempfile.TemporaryDirectory(prefix="lantern-eval-") as tmp:
        work = Path(tmp)
        reference = result["reference"] = fixtures(work/"refs.jsonl",args.seed)
        print("Reference verified",reference["states"],reference["samples"],flush=True)
        baseline = result["baseline"] = check(args.godot, source, work, "rule", "pristine")
        assert baseline["result"]=="pass" and all(baseline[k]==reference[k] for k in ("samples","legal","illegal","warnings"))
        assert baseline["routes"]==[[r["states"],r["edges"],r["min"]] for r in reference["routes"]]
        scene = result["scene"] = check(args.godot,source,work,"ui","client")
        assert scene["result"]=="pass" and len(scene["chapters"])==9 and scene["overflow_px"]<.1
        print("Baseline matched, scene checks",scene["checks"],flush=True)
        if args.mutations:
            bad = []
            for code,module,summary,needle,new in FAULTS+CONTROLS:
                copy = work / code
                shutil.copytree(source,copy,ignore=shutil.ignore_patterns(".godot","*.uid","*.import","__pycache__"))
                target = copy/(module+".gd")
                before = target.read_text(encoding="utf-8")
                assert before.count(needle)==1,(code,needle)
                target.write_bytes(before.replace(needle,new).encode("utf-8"))
                kind = "rule" if module=="rules" else "ui"
                if not code.startswith("C"):
                    old = check(args.godot,copy,work,kind,code+"-early",initial=True)
                    assert (old["result"]=="pass") == (code in ("R01","U06")), (code, old)
                    result["initial"].append({"id":code,"initial":old["result"],"detected":old["result"]!="pass"})
                out = check(args.godot,copy,work,kind,code)
                detected = out["result"]!="pass"
                is_control = code[0]=="C"
                row={"id":code,"description":summary,"file":module+".gd","detected":detected,
                     "trigger":{k:v for k,v in out.items() if k in ("result","where","action","expected","observed","frame","samples")}}
                result["controls" if is_control else "mutations"].append(row)
                print(code,out["result"],flush=True)
                if detected == is_control:
                    bad.append(code)
            if bad:
                raise ValueError("Unexpected mutation results "+str(bad))
    if args.out:
        args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("Completed",len(result["mutations"]),"faults",len(result["controls"]),"controls")
if __name__=="__main__":
    main()
