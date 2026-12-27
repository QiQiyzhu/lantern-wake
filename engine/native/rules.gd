extends RefCounted
## The seven-slot workshop. A move returns a new value, or {} for an illegal move.
## No UI, RNG, save files, or data from the reference implementation are used.

const ROUTES = ["24056731", "70463521", "69875849", "13023201", "64557467", "57644756", "28991830"]
const PACKS = [[1, 2], [5, 6], [1, 6], [5, 2], [1, 1], [2, 2], [5, 5], [6, 6], [1, 5], [2, 6]]
const ORDERS = [[2, 6], [3, 7], [4, 8]]
const NEVER = 1000000

static func start(route: int) -> Dictionary:
	if route < 0 or route >= ROUTES.size():
		return {}
	return {"id": route, "board": [1, 1, 0, 0, 0, 5, 5], "pier": [0, 0], "sent": 0,
		"spent": 0, "merged": 0, "split": 0, "wind": 0}

static func dock(side: int) -> Dictionary:
	if side not in [0, 1]:
		return {}
	var s = start(2)
	for a in [["pair", 0, 1], ["pair", 5, 6], ["deliver"], ["ship", 0],
			["pair", 0, 1], ["ship", 1], ["pair", 0, 2], ["ship", 1],
			["ship", 1], ["pair", 0, 5], ["ship", 1 - side], ["pair", 0, 5]]:
		s = step(s, a)
	return s

static func rank_of(x: int) -> int:
	return (x - 1) % 4 + 1 if x else 0

static func ready(s: Dictionary) -> bool:
	if s.sent >= ORDERS.size():
		return false
	for piece in ORDERS[s.sent]:
		if not s.board.has(piece):
			return false
	return true

static func cargo(s: Dictionary, lane: int, offset: int = 0) -> Array:
	if lane not in [0, 1] or s.sent == 0 or s.sent >= ORDERS.size() or offset < 0 or s.pier[lane] + offset >= 4:
		return []
	var slot = lane * 4 + s.pier[lane] + offset
	return PACKS[int(ROUTES[s.id].substr(slot, 1))].duplicate()

static func wind(s: Dictionary, lane: int) -> bool:
	for piece in cargo(s, lane):
		if piece in s.board:
			return true
	return false

static func valid_index(i: Variant) -> bool:
	return i is int and i >= 0 and i < 7

static func step(s: Dictionary, a: Array) -> Dictionary:
	if s.is_empty() or s.sent >= ORDERS.size() or a.is_empty():
		return {}
	var b = s.board.duplicate()
	var ports = s.pier.duplicate()
	var t = s.duplicate()
	t.board = b
	t.pier = ports
	t.spent += 1
	if a[0] == "deliver":
		if a.size() != 1 or not ready(s):
			return {}
		for x in ORDERS[s.sent]:
			b[b.find(x)] = 0
		t.sent += 1
		return t
	if a.size() < 2 or not valid_index(a[1]):
		return {}
	var i: int = a[1]
	if a[0] == "ship":
		if a.size() != 2 or i > 1 or b.count(0) < 2:
			return {}
		var pack = cargo(s, i)
		if pack.is_empty():
			return {}
		if wind(s, i):
			t.spent -= 1
			t.wind += 1
		for piece in pack:
			b[b.find(0)] = piece
		ports[i] += 1
		return t
	var value: int = b[i]
	if value == 0:
		return {}
	if a[0] == "split":
		if a.size() != 2 or rank_of(value) < 2 or not b.has(0):
			return {}
		b[i] = value - 1
		b[b.find(0)] = value - 1
		t.split += 1
		return t
	if a.size() != 3 or not valid_index(a[2]) or i == a[2]:
		return {}
	var j: int = a[2]
	if a[0] == "pair" and b[j] == value and rank_of(value) < 4:
		b[i] = 0
		b[j] = value + 1
		t.merged += 1
	elif a[0] == "slide" and b[j] == 0:
		b[i] = 0
		b[j] = value
		t.spent -= 1
	else:
		return {}
	return t

static func warning(s: Dictionary, a: Array, t: Dictionary) -> int:
	if t.is_empty() or a.is_empty() or a[0] != "pair":
		return 0
	var used = s.board[a[1]]
	if t.board.has(used):
		return 0
	for k in range(s.sent, ORDERS.size()):
		if used in ORDERS[k]:
			return k + 1
	return 0

# Moving a piece through an empty slot has no cost. Collapse board permutations.
static func key(s: Dictionary) -> String:
	var parts = s.board.duplicate()
	parts.sort()
	var text := "%d:%d%d:" % [s.sent, s.pier[0], s.pier[1]]
	for n in parts:
		if n != 0:
			text += str(n)
	return text

static func moves(s: Dictionary) -> Array:
	var acts = []
	if s.sent == ORDERS.size():
		return acts
	if ready(s):
		acts.append(["deliver"])
	var kinds = []
	for x in s.board:
		if x and not kinds.has(x):
			kinds.append(x)
	for x in kinds:
		if s.board.count(x) >= 2 and rank_of(x) < 4:
			acts.append(["pair", s.board.find(x), s.board.rfind(x)])
	if s.board.count(0) >= 2:
		for i in range(2):
			if not cargo(s, i).is_empty():
				acts.append(["ship", i])
	if s.board.has(0):
		for x in kinds:
			if rank_of(x) > 1:
				acts.append(["split", s.board.find(x)])
	return acts

# Independent label-correcting solver. Encode a two-key objective with a bound
# strictly above the number of edges on any simple shortest path.
var labels := {}
var stride := 1
var route := -1
var edges := 0
var bad := 0

func solve(id: int) -> void:
	labels.clear()
	route = id
	edges = 0
	bad = 0
	var head = start(id)
	if head.is_empty():
		return
	var states = [head]
	var ids = {key(head): 0}
	var back = [[]]
	var seek = 0
	while seek < states.size():
		var s = states[seek]
		for a in moves(s):
			var t = step(s, a)
			if t.is_empty():
				bad += 1
				continue
			var k = key(t)
			if not ids.has(k):
				if states.size() > 20000:
					bad += 1
					return
				ids[k] = states.size()
				states.append(t)
				back.append([])
			back[ids[k]].append([seek, t.spent - s.spent, int(warning(s, a, t) != 0)])
			edges += 1
		seek += 1
	stride = states.size() + 1
	var costs = []
	var queue = []
	for i in range(states.size()):
		var end = states[i].sent == ORDERS.size()
		costs.append(0 if end else NEVER)
		if end:
			queue.push_back(i)
	seek = 0
	while seek < queue.size():
		var j = queue[seek]
		for pred in back[j]:
			var best = costs[j] + pred[1] * stride + pred[2]
			if best < costs[pred[0]]:
				costs[pred[0]] = best
				queue.push_back(pred[0])
		seek += 1
	for k in ids:
		labels[k] = costs[ids[k]]

func left(s: Dictionary) -> int:
	if s.id != route:
		return NEVER
	return floori(float(labels.get(key(s), NEVER)) / stride) if labels.has(key(s)) else NEVER

func hint(s: Dictionary) -> Array:
	if s.id != route or not labels.has(key(s)):
		return []
	for a in moves(s):
		var t = step(s, a)
		if t.is_empty() or not labels.has(key(t)):
			continue
		var extra = (t.spent - s.spent) * stride + int(warning(s, a, t) > 0)
		if labels[key(t)] + extra == labels[key(s)]:
			return a
	return []
