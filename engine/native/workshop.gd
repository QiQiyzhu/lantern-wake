extends RefCounted
## Session state. A pending warning is a proposal, never a partially executed move.
const Rules = preload("res://rules.gd")
var graph = Rules.new()
var s: Dictionary
var journal: Array = []
var pending: Array = []
var selected := -1
var mode := 0
var baseline := 0
var optimal := 0
var note := ""
var tip: Array = []

func begin(chapter: int) -> void:
	if chapter < 0 or chapter > 8:
		return
	mode = chapter
	s = Rules.dock(chapter) if chapter < 2 else Rules.start(chapter - 2)
	if s.id != graph.route:
		graph.solve(s.id)
	journal = []
	pending = []
	selected = -1
	note = ""
	tip = []
	baseline = s.spent
	optimal = graph.left(s)

func used() -> int:
	return s.spent - baseline

func risk() -> Dictionary:
	if pending.is_empty():
		return {}
	var t = Rules.step(s, pending)
	if t.is_empty():
		return {}
	var n = Rules.warning(s, pending, t)
	return {"order": n, "item": s.board[pending[1]], "delta": 1 + graph.left(t) - graph.left(s),
			"ready": n == s.sent + 1 and Rules.ready(s)}

func commit(a: Array) -> String:
	var t = Rules.step(s, a)
	if t.is_empty():
		note = "blocked"
		return "blocked"
	journal.append(s)
	s = t
	pending = []
	selected = -1
	tip = []
	note = "wind" if a[0] == "ship" and Rules.wind(journal.back(), a[1]) else a[0]
	if s.sent == 3:
		note = "won"
	return note

func propose(a: Array) -> String:
	var t = Rules.step(s, a)
	if t.is_empty():
		note = "blocked"
		return note
	if Rules.warning(s, a, t) > 0:
		pending = a.duplicate()
		note = "warning"
		return note
	return commit(a)

func input(code: String) -> String:
	if not pending.is_empty():
		match code:
			"accept":
				return commit(pending)
			"stay", "escape":
				pending = []
				selected = -1
				note = "kept"
				return note
		return ""
	if code == "undo":
		if journal.is_empty():
			return ""
		s = journal.pop_back()
		selected = -1
		tip = []
		note = "undo"
		return note
	if s.sent == 3:
		return ""
	tip = []
	if code == "escape":
		selected = -1
		note = ""
		return ""
	if code.begins_with("slot"):
		if not code.substr(4).is_valid_int():
			return ""
		var i = int(code.substr(4))
		if not Rules.valid_index(i):
			return ""
		var piece = s.board[i]
		if selected == i:
			selected = -1
			note = ""
			return "select"
		if selected != -1:
			if piece == 0:
				return propose(["slide", selected, i])
			if piece == s.board[selected]:
				if Rules.rank_of(piece) == 4:
					note = "max"
					return note
				return propose(["pair", selected, i])
		if piece != 0:
			selected = i
			note = "select"
		else:
			note = "empty"
		return note
	match code:
		"split":
			if selected >= 0 and Rules.rank_of(s.board[selected]) >= 2 and s.board.has(0):
				return propose(["split", selected])
			note = "nosplit"
		"ship0", "ship1":
			var lane = int(code[-1])
			if Rules.cargo(s, lane).is_empty():
				note = "closed"
			elif s.board.count(0) < 2:
				note = "noroom"
			else:
				return propose(["ship", lane])
		"deliver":
			if Rules.ready(s):
				return propose(["deliver"])
			note = "missing"
		"hint":
			selected = -1
			tip = graph.hint(s)
			note = "hint"
		_:
			return ""
	return note
