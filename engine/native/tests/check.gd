extends SceneTree
## Compare public inputs and outputs, never implementation text.
const Rules = preload("res://rules.gd")
var samples := 0
var valid := 0
var invalid := 0
var alerts := 0
var counts := []
var dest: FileAccess
var current := ""
var action: Array = []

func pack(s: Dictionary) -> String:
	if s.is_empty():
		return "-"
	var b := ""
	for x in s.board:
		b += str(x)
	return "%d/%s/%d%d/%d/%d/%d/%d/%d" % [s.id, b, s.pier[0], s.pier[1], s.sent, s.spent, s.merged, s.split, s.wind]

func report(kind: String, expected: Variant = null, got: Variant = null) -> void:
	var ok = kind == "pass"
	var info = {"result": kind, "samples": samples, "legal": valid, "illegal": invalid, "warnings": alerts, "routes": counts}
	if not ok:
		info["where"] = current
		info["action"] = action
		info["expected"] = expected
		info["observed"] = got
	dest.store_line(JSON.stringify(info))
	dest.close()
	print(JSON.stringify(info))
	quit(0 if ok else 3)

func _initialize() -> void:
	var args = OS.get_cmdline_user_args()
	if args.size() < 2:
		printerr("Expected fixture file and output file.")
		quit(2)
		return
	var src = FileAccess.open(args[0], FileAccess.READ)
	dest = FileAccess.open(args[1], FileAccess.WRITE)
	if src == null or dest == null:
		quit(2)
		return
	var ref = JSON.parse_string(src.get_line())
	var commands = ref.actions
	for a in commands:
		for i in range(1, a.size()):
			if a[i] is float:
				a[i] = int(a[i])
	for side in range(2):
		current = "dock" + str(side)
		var actual = pack(Rules.dock(side))
		if actual != ref.docks[side]:
			report("dock", ref.docks[side], actual)
			return
	if not "--initial" in args:
		# Contract probe for an extra stock delivery before the first order.
		# This is an authored state, outside the seven standard routes.
		var stocked = Rules.start(0)
		stocked.board = [2, 2, 6, 0, 0, 0, 0]
		current = pack(stocked)
		action = ["pair", 0, 1]
		var w = Rules.warning(stocked, action, Rules.step(stocked, action))
		if w != 1:
			report("extra inventory probe", 1, w)
			return
	var graph = Rules.new()
	while src.get_position() < src.get_length():
		var x = JSON.parse_string(src.get_line())
		var s: Dictionary = x.s
		for p in ["id", "sent", "spent", "merged", "split", "wind"]:
			s[p] = int(s[p])
		for p in ["board", "pier"]:
			for i in range(s[p].size()):
				s[p][i] = int(s[p][i])
		current = x.packed
		action = []
		if graph.route != s.id:
			graph.solve(s.id)
			counts.append([graph.labels.size(), graph.edges, graph.left(Rules.start(s.id))])
			if graph.bad:
				report("invalid graph", 0, graph.bad)
				return
		var k = Rules.key(s)
		if k != x.k or not graph.labels.has(k):
			report("reachable state", x.k, k)
			return
		if graph.left(s) != int(x.cost):
			report("optimal cost", int(x.cost), graph.left(s))
			return
		if graph.labels[k] % graph.stride != int(x.warnings):
			report("fewest warnings", int(x.warnings), graph.labels[k] % graph.stride)
			return
		if Rules.ready(s) != x.ready:
			report("delivery eligibility", x.ready, Rules.ready(s))
			return
		var a = graph.hint(s)
		var chosen = commands.find(a)
		if (x.good.is_empty() and not a.is_empty()) or (not x.good.is_empty() and not float(chosen) in x.good):
			action = a
			report("hint", x.good, chosen)
			return
		for j in range(commands.size()):
			action = commands[j]
			var t = Rules.step(s, action)
			if pack(s) != current:
				report("input mutated", current, pack(s))
				return
			var want = x.positives.get(str(j))
			if want == null:
				if not t.is_empty():
					report("accepted illegal move", "-", pack(t))
					return
				invalid += 1
			else:
				if t.is_empty() or pack(t) != want[0]:
					report("next state", want[0], pack(t))
					return
				var w = Rules.warning(s, action, t)
				if w != int(want[1]):
					report("order at risk", int(want[1]), w)
					return
				valid += 1
				alerts += int(w > 0)
		samples += 1
	src.close()
	report("pass")
