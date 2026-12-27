extends Control
## Twin Harbours • native client. Only the workshop owns gameplay state.
const Rules = preload("res://rules.gd")
const Workshop = preload("res://workshop.gd")
const QA = preload("res://tests/scene_flow.gd")
const PAPER = Color("fff2d3")
const GOLD = Color("ffce78")
const MINT = Color("82f3d1")
const DUST = Color("b2cdd0")
const SEA = Color("082833")
const INK = Color("041822")
const FOG = Color("55737c")
const RED = Color("ffa37e")
const NAMES = ["空格", "灯纸", "方灯", "锦鲤灯", "楼阁灯", "扇贝", "海螺", "风铃", "星盘", "鲸光"]
const NAMES_EN = ["Empty", "Silk", "Lamp", "Koi", "Pagoda", "Shell", "Conch", "Chime", "Astrolabe", "Starwhale"]
const CUES = {"select":[4.388, .22], "pair":[2.474,.62], "slide":[4.388,.22], "split":[1.027,.60],
	"warning":[1.816,.47], "ship":[3.29,.91], "wind":[3.29,.91], "won":[0.0,.84],
	"deliver":[1.027,.60], "hint":[4.388,.22], "undo":[4.388,.22], "begin":[0.0,.84]}
const KEYS = {KEY_Q:"ship0", KEY_E:"ship1", KEY_H:"hint", KEY_Z:"undo", KEY_S:"split",
	KEY_SPACE:"deliver", KEY_M:"audio", KEY_ESCAPE:"escape", KEY_R:"reset",
	KEY_TAB:"map", KEY_ENTER:"accept", KEY_F1:"help", KEY_T:"motion", KEY_L:"lang"}
var w = Workshop.new()
var clock := 0.0
var motion := true
var audio := false
var en := false
var backdrop: ImageTexture
var atlas: ImageTexture
var textfont: SystemFont
var headline: SystemFont
var bold: SystemFont
var bg: AudioStreamPlayer
var fx: AudioStreamPlayer
var stop_at := -1.0
var zones := {}
var hover := ""
var modal := ""
var next_mode := 0
var highlights := []
var transition := 1.0
var flying := []
var spark := 1.0
var status_clock := 0.0
var qa
var demo := false
var pointer := Vector2(-200, -200)
var ring := 3.0
var worst_label := 1.0
var max_overflow := 0.0

func tr2(zh: String, english: String) -> String:
	return english if en else zh

func title_of(piece: int) -> String:
	return NAMES_EN[piece] if en else NAMES[piece]

func picture(path: String) -> ImageTexture:
	var im = Image.new()
	if FileAccess.file_exists(path):
		im.load_webp_from_buffer(FileAccess.get_file_as_bytes(path))
	elif ResourceLoader.exists(path):
		im = load(path).get_image()
	if im.is_empty():
		push_error("Missing artwork " + path)
		return null
	im.generate_mipmaps()
	return ImageTexture.create_from_image(im)

func track(path: String, looped: bool, strength: float) -> AudioStreamPlayer:
	var stream: AudioStreamMP3
	if FileAccess.file_exists(path):
		stream = AudioStreamMP3.load_from_file(path)
	elif ResourceLoader.exists(path):
		stream = load(path)
	var player = AudioStreamPlayer.new()
	add_child(player)
	if stream:
		stream.loop = looped
		player.stream = stream
	player.volume_db = strength
	return player

func get_type(names: PackedStringArray, weight: int) -> SystemFont:
	var f = SystemFont.new()
	f.font_names = names
	f.font_weight = weight
	f.allow_system_fallback = true
	return f

func _ready() -> void:
	texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	var sans = ["Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "Noto Sans SC", "WenQuanYi Micro Hei", "Arial"]
	textfont = get_type(sans, 400)
	bold = get_type(sans, 680)
	headline = get_type(["Noto Serif SC","Songti SC","Noto Serif CJK SC","Source Han Serif SC","SimSun","Georgia"], 750)
	backdrop = picture("res://art/hero.webp")
	atlas = picture("res://art/festival.webp")
	bg = track("res://art/harbour.mp3", true, -16)
	fx = track("res://art/fx.mp3", false, -9)
	w.begin(0)
	var args = OS.get_cmdline_user_args()
	if "--english" in args:
		en = true
	if "--reduced" in args:
		motion = false
	if "--scene-test" in args or "--reel" in args or "--stills" in args:
		qa = QA.new()
		demo = "--reel" in args
		qa.start(self, args)
	queue_redraw()

func cue(code: String) -> void:
	if not audio or not fx.stream or not code in CUES:
		return
	var piece = CUES[code]
	fx.play(piece[0])
	stop_at = clock + piece[1]

func _process(delta: float) -> void:
	clock += delta
	ring = minf(2.0, ring + delta)
	transition = minf(1.0, transition + delta * 2.2)
	spark = minf(1.0, spark + delta * 1.35)
	if stop_at > 0 and clock >= stop_at:
		fx.stop()
		stop_at = -1
	if qa:
		qa.tick(self)
	if motion or qa or transition < 1 or (status_clock > 0 and clock >= status_clock):
		queue_redraw()
	if status_clock > 0 and clock >= status_clock:
		status_clock = 0.0

func targets(at: Vector2) -> String:
	for key in zones:
		if zones[key].has_point(at):
			return key
	return ""

func _input(event: InputEvent) -> void:
	if event is InputEventMouseMotion:
		var hit = targets(event.position)
		if hover != hit:
			hover = hit
			mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND if hover else Control.CURSOR_ARROW
			queue_redraw()
	elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
		var code = targets(event.position)
		if code:
			press(code)
	elif event is InputEventKey and event.pressed and not event.echo and not event.ctrl_pressed and not event.alt_pressed and not event.meta_pressed:
		var k = event.keycode
		var code = ""
		if k >= KEY_1 and k <= KEY_7:
			code = "slot" + str(k - KEY_1)
		elif k in KEYS:
			code = KEYS[k]
		if code:
			get_viewport().set_input_as_handled()
			press(code)

func open_chapter(k: int) -> void:
	w.begin(k)
	modal = ""
	hover = ""
	highlights = []
	flying = []
	transition = 1.0
	cue("begin")

func press(code: String) -> void:
	queue_redraw()
	if code == "audio":
		audio = not audio
		if audio:
			if bg.stream:
				bg.play()
			cue("begin")
		else:
			bg.stop()
			fx.stop()
		return
	if code == "motion":
		motion = not motion
		return
	if code == "lang":
		en = not en
		return
	if not w.pending.is_empty() and not code in ["stay","accept","escape"]:
		return
	if modal != "":
		if code in ["escape","close",modal]:
			modal = ""
		elif modal == "map" and code.begins_with("travel"):
			var index = int(code.substr(6))
			if index == w.mode:
				modal = ""
			elif w.journal.is_empty() or w.s.sent == 3:
				open_chapter(index)
			else:
				next_mode = index
				modal = "reset"
		elif modal == "reset" and code == "accept":
			open_chapter(next_mode)
		return
	if code == "map" or code == "help":
		modal = code
		return
	if code == "reset" or code == "next":
		next_mode = (w.mode + 1) % 9 if code == "next" else w.mode
		if w.journal.is_empty() or w.s.sent == 3:
			open_chapter(next_mode)
		else:
			modal = "reset"
		return
	if w.s.sent == 3 and code == "accept":
		open_chapter((w.mode + 1) % 9)
		return
	var old = w.s.board
	var action = w.input(code)
	if action == "":
		return
	cue(action)
	status_clock = clock + 4.0
	transition = 0.0
	highlights.clear()
	for i in range(7):
		if old[i] != w.s.board[i]:
			highlights.push_back(i)
	flying.clear()
	if action in ["pair","slide","split","deliver","won","ship","wind"]:
		for i in highlights:
			var pos = Vector2(150+190*i,578)
			if action in ["pair","slide"] and old[i]>0 and w.s.board[i]==0:
				var other = highlights[1] if highlights[0]==i else highlights[0]
				flying.append([old[i],pos,Vector2(150+190*other,578)])
			elif action=="split" and old[i]==0:
				var other = highlights[1] if highlights[0]==i else highlights[0]
				flying.append([w.s.board[i],Vector2(150+190*other,578),pos])
			elif action in ["deliver","won"]:
				flying.append([old[i],pos,Vector2(1137 if old[i]<5 else 1290,281)])
			elif action in ["ship","wind"]:
				flying.append([w.s.board[i],Vector2(290 if code=="ship0" else 629,793),pos])
	if action in ["deliver","won","wind"]:
		spark = 0.0
	if w.note == "warning":
		hover = ""

func rect(p: Rect2, fill: Color, radius: int = 13, stroke: Color = Color.TRANSPARENT, width: int = 1, shadow: int = 0) -> void:
	var style = StyleBoxFlat.new()
	style.bg_color = fill
	style.set_corner_radius_all(radius)
	if stroke.a:
		style.border_color = stroke
		style.set_border_width_all(width)
	if shadow:
		style.shadow_size = shadow
		style.shadow_offset = Vector2(0, shadow * .32)
		style.shadow_color = Color(0, .025, .042, .4)
	draw_style_box(style, p)

# Baseline anchoring keeps labels aligned across the Chinese and Latin fonts.
func label(txt: String, x: float, y: float, pts: int, color: Color, width: float, alignment: int = HORIZONTAL_ALIGNMENT_LEFT, font: Font = null) -> void:
	if not font:
		font = textfont
	var start_pt = pts
	var actual = font.get_string_size(txt, HORIZONTAL_ALIGNMENT_LEFT, -1, pts).x
	while pts > 13 and actual > width:
		pts -= 1
		actual = font.get_string_size(txt, HORIZONTAL_ALIGNMENT_LEFT, -1, pts).x
	worst_label = minf(worst_label, float(pts) / start_pt)
	max_overflow = maxf(max_overflow, actual - width)
	draw_string(font, Vector2(x, y), txt, alignment, width, pts, color)

func ctr(txt: String, x: float, y: float, width: float, pts: int = 22, color: Color = PAPER, f: Font = null) -> void:
	label(txt, x, y, pts, color, width, HORIZONTAL_ALIGNMENT_CENTER, f)

func icon(id: int, center: Vector2, side: float, alpha: float = 1.0) -> void:
	if id <= 0 or not atlas:
		return
	var cell = atlas.get_width() / 3.0
	var from = Rect2(Vector2((id - 1) % 3, floori((id - 1) / 3.0)) * cell + Vector2.ONE * 1.5, Vector2.ONE * (cell - 3.0))
	draw_texture_rect_region(atlas, Rect2(center - Vector2.ONE * side / 2.0, Vector2.ONE * side), from, Color(1,1,1,alpha))

func button(id: String, r: Rect2, txt: String, state: int = 0, pts: int = 20) -> void:
	var fg = PAPER
	var bgc = Color("092533ed")
	var line = Color("5f8795aa")
	var accent = state == 1 or state == 2
	if state < 0:
		fg = Color("91abb0")
		bgc = Color("0b222dc9")
		line = Color("2f4a54")
	elif accent:
		bgc = GOLD if state == 1 else MINT
		fg = INK
		line = Color.TRANSPARENT
	elif state == 3:
		line = MINT
		fg = MINT
	if state >= 0:
		zones[id] = r
	if hover == id and state >= 0 and not modal and w.pending.is_empty():
		bgc = bgc.lightened(0.11)
		line = PAPER
	rect(r, bgc, 13, line, 1)
	ctr(txt, r.position.x + 7, r.get_center().y + pts * .36, r.size.x - 14, pts, fg, bold if accent else textfont)

func sky() -> void:
	draw_rect(Rect2(0,0,1440,900), INK)
	if backdrop:
		draw_texture_rect(backdrop, Rect2(0, -56, 1440, 811), false)
	draw_rect(Rect2(0,0,1440,469), Color("0215223a"))
	for i in range(128):
		var u = i / 127.0
		draw_rect(Rect2(6*i,0,6,470),Color(.012,.061,.102,.92*pow(1.0-u,1.3)))
	for i in range(70):
		var u = i / 69.0
		draw_rect(Rect2(0,271+3*i,1440,3),Color(.016,.094,.133,u*u))
	draw_rect(Rect2(0,479,1440,421), INK)
	if motion:
		for i in range(34):
			var f = fmod(i * .817 + clock * (.036 + (i % 5) * .005), 1.0)
			var x = fmod(i * 191.1, 1420) + 17 * sin(f * PI + i)
			var y = 429 - f * 410
			var a = (1.0 - cos(f * TAU)) * .41
			draw_circle(Vector2(x,y), 3 + i % 3, Color(GOLD, a * .15))
			draw_circle(Vector2(x,y), .9 + (i % 4) * .32, Color(GOLD,a))

func chapter(index: int) -> String:
	if index < 2:
		return [tr2("西港","West"), tr2("东港","East")][index]
	return tr2("航程 %02d","Run %02d") % (index - 1)

func order_name(n: int) -> String:
	return [tr2("船夫的行灯","Boatman's lamp"), tr2("守塔人的委托","Keeper's order"), tr2("观星台的礼物","Stargazer's gift")][n]

func masthead() -> void:
	icon(9,Vector2(79,58),61)
	label(tr2("灯潮航线   /   造灯铺","Lantern Wake   /   The Workshop"),123,67,24,PAPER,512,0,bold)
	button("map", Rect2(734,32,157,49), chapter(w.mode)+"   ·   "+tr2("换港","Map"), 0, 18)
	button("help", Rect2(904,32,109,49), tr2("怎么玩","Guide"),0,18)
	button("motion", Rect2(1026,32,126,49), tr2("动效","Motion")+("  "+tr2("开","on") if motion else "  "+tr2("关","off")),0,18)
	button("audio", Rect2(1165,32,126,49), tr2("声音","Sound")+("  "+tr2("开","on") if audio else "  "+tr2("关","off")),3 if audio else 0,18)
	button("lang", Rect2(1304,32,80,49), tr2("EN","中文"),0,18)
	var q = w.s
	var twin = w.mode < 2 and q.sent == 1 and q.board.count(3) >= 2
	var title1 = tr2("两盏锦鲤灯，","Two koi lanterns.") if twin else tr2("潮来之前，","Before high tide,")
	var title2 = tr2("该不该合？","Merge or wait?") if twin else tr2("点亮这座港。","light the harbour.")
	if q.sent == 2:
		title1 = tr2("最后一单，","One last order.")
		title2 = tr2("星盘与楼阁灯。","Find the stars.")
	if q.sent == 1 and not twin and w.mode < 2:
		title1 = tr2("锦鲤灯合走了，","Two koi gone.")
		title2 = tr2("还来得及吗？","Time to recover?")
	if Rules.ready(q):
		title1 = tr2("委托齐了，","All set.")
		title2 = tr2("可以交单了。","Time to deliver.")
	if q.sent == 3:
		title1 = tr2("鲸光归港。","Home at last.")
		title2 = tr2("三盏灯都亮了。","Safe passage.")
	draw_line(Vector2(64,131), Vector2(99,131), GOLD, 2.0)
	label(tr2("双港之夜","TWIN HARBOURS")+"     /     "+chapter(w.mode),113,139,18,GOLD,475,0,bold)
	label(title1,58,223,62,PAPER,538,0,headline)
	label(title2,58,305,62,PAPER,538,0,headline)
	var short = tr2("选两件相同的物品合成。移到空格不计步。","Match identical pieces. Moving to a vacant slot is free.")
	if twin:
		short = tr2("工作台相同，来船不同。先看下一单要什么。","Same board, different ships. Check the order first.")
	if q.sent == 1 and not twin and w.mode < 2:
		short = tr2("可以拆开楼阁灯，也可以从来船中补足材料。","Split the pagoda or rebuild from incoming cargo.")
	if Rules.ready(q):
		short = tr2("按空格键交单，或继续准备下一笔委托。","Press Space to deliver, or keep crafting.")
	label(short,64,365,20,DUST,574)

func order_card() -> void:
	var i = w.s.sent
	if i >= 3:
		return
	rect(Rect2(1043,123,341,272),Color("04202aec"),23,Color("b1905c"),1,9)
	label(tr2("待交委托","ORDER"),1071,164,17,GOLD,151,0,bold)
	label("%02d   /   03" % (i+1),1233,164,18,GOLD,123,2,bold)
	label(order_name(i),1071,208,28,PAPER,284,0,headline)
	draw_line(Vector2(1071,226),Vector2(1357,226),Color("5c796d"),1)
	for j in range(2):
		var n = Rules.ORDERS[i][j]
		var got = n in w.s.board
		var x = 1137 + j * 153
		icon(n,Vector2(x,281),82)
		ctr(title_of(n),x-67,348,134,19,PAPER,bold)
		ctr(tr2("已备齐","Ready") if got else tr2("还缺一件","Needed"),x-66,376,132,16,MINT if got else GOLD)

func tip_text() -> String:
	var a = w.tip
	if a.is_empty():
		return ""
	match a[0]:
		"deliver":
			return tr2("委托已备齐，可以交单。","Both items are ready. Deliver now.")
		"ship":
			return tr2("接收%s的新货。","Take cargo at %s.") % chapter(a[1])
		"split":
			return tr2("拆开第 %d 格的%s。","Split the piece in slot %d (%s).") % [a[1]+1,title_of(w.s.board[a[1]])]
		"pair":
			return tr2("合成第 %d 和第 %d 格的%s。","Merge slots %d and %d (%s).") % [a[1]+1,a[2]+1,title_of(w.s.board[a[1]])]
	return ""

func status() -> String:
	if not w.tip.is_empty():
		return tip_text()
	if status_clock > 0:
		match w.note:
			"nosplit":
				return tr2("选中二级以上的物品，并留一个空格。","Select a tier 2+ piece and keep one open slot.")
			"noroom":
				return tr2("一船两件，请先腾出两个空格。","Two pieces per ship. Make room for both.")
			"closed":
				return tr2("这座码头暂时没有货船。","This dock has no cargo right now.")
			"missing":
				return tr2("还没集齐右上角的两件物品。","You still need an item from the order above.")
			"max":
				return tr2("这已经是最高等级。","This is the highest tier.")
			"deliver":
				return tr2("已交单。下一笔委托到了。","Order delivered. Your next order is here.")
			"wind":
				return tr2("顺风到货，接船不计步。","Tailwind. This shipment was free.")
			"kept":
				return tr2("已保留两件物品，步数不变。","Kept both items. No move spent.")
			"undo":
				return tr2("已退回上一步。","Last move undone.")
			"ship":
				return tr2("货船到港，接船用了 1 步。","Two pieces arrived. Unloading cost one move.")
			"split":
				return tr2("拆出两件同级物品。","Split into two pieces of equal tier.")
			"slide":
				return tr2("换了位置，不计步。","Free move to a vacant slot.")
			"empty":
				return tr2("先选中一件物品，再点这里就能移动。","Choose a piece before moving it here.")
	if w.selected >= 0:
		var thing = w.s.board[w.selected]
		if w.s.board.count(thing) > 1 and Rules.rank_of(thing) < 4:
			return tr2("再选一件%s，合成%s。","Select another %s to make a %s.") % [title_of(thing),title_of(thing + 1)]
		return tr2("选中%s。点空格移动，点原格取消。","Selected %s. Tap an empty slot to move.") % title_of(thing)
	if Rules.ready(w.s):
		return tr2("两件都齐了，交给船夫吧。","Both items are ready to deliver.")
	if w.s.sent == 0:
		return tr2("先合成方灯和海螺。交单后货船才会到港。","Make a lamp and conch. Deliver to unlock both docks.")
	if w.mode < 2 and w.s.sent == 1 and w.journal.is_empty():
		return tr2("先选一件物品，再点相同的另一件。需要时按 H 看提示。","Pick two identical pieces. Press H for a hint if you need it.")
	return tr2("来货和桌上有相同物品时，接船不计步。","Unloading is free if an arriving piece matches one on the table.")

func slots() -> void:
	label(tr2("工作台","Workbench"),62,464,30,PAPER,189,0,bold)
	label(tr2("已用 %d 步   ·   全程还需至少 %d 步","Used %d   ·   At least %d to finish") % [w.used(),w.graph.left(w.s)],267,462,20,GOLD,429,0,bold)
	button("undo", Rect2(864,425,162,52), tr2("撤销    Z","Undo    Z"), -1 if w.journal.is_empty() else 0)
	button("reset", Rect2(1042,425,162,52), tr2("重来    R","Reset    R"))
	button("hint", Rect2(1220,425,162,52), tr2("提示    H","Hint    H"),3 if w.tip else 0)
	for idx in range(7):
		var name_id = "slot" + str(idx)
		var box = Rect2(62 + 190 * idx,503,176,176)
		zones[name_id] = box
		var mid = box.get_center()
		var obj = w.s.board[idx]
		var lit = w.selected == idx
		var matchable = w.selected >= 0 and not lit and w.s.board[w.selected] == obj and Rules.rank_of(obj) < 4
		if w.tip and w.tip[0] in ["pair", "split"] and idx in w.tip.slice(1):
			matchable = true
		var border = GOLD if lit else (MINT if matchable else Color("345967"))
		var body = Color("31413d") if lit else (Color("123d43") if matchable else Color("0b2b38"))
		if hover == name_id and not modal and not w.pending:
			body = body.lightened(.07)
			border = PAPER
		rect(box,body if obj else Color("081f2a"),18,border if obj else Color("26434d"), 3 if lit or matchable else 1,4)
		label(str(idx + 1),box.position.x+13,box.position.y+26,16,DUST if obj else FOG,22)
		if obj:
			var pop = 0.0
			if idx in highlights and motion:
				pop = sin(PI * transition)
			var drift = (sin(clock * 3.2) * 3.0 if lit and motion else 0.0)
			if pop:
				for j in range(10):
					var v = Vector2.RIGHT.rotated(TAU * j / 10.0)
					draw_circle(mid + v * (32 + transition * 47),3 * pop, Color(GOLD, pop))
			icon(obj,mid+Vector2(0,-13+drift),105 + (9 if lit else 0) + 20*pop)
			ctr(title_of(obj),box.position.x+14,box.end.y-19,148,19,MINT if matchable else (GOLD if lit else PAPER),bold)
			for j in range(Rules.rank_of(obj)):
				draw_circle(Vector2(box.end.x-15-9*j,box.position.y+20),2.65,GOLD if obj < 5 else MINT)
		else:
			draw_arc(mid,24,0,TAU,48,Color("284955"),1.3,true)
			draw_line(mid-Vector2(8,0),mid+Vector2(8,0),Color("467785"),1.6)
			draw_line(mid-Vector2(0,8),mid+Vector2(0,8),Color("467785"),1.6)
	if w.s.sent < 3:
		label(status(),65,722,20,MINT if w.tip else DUST,1005)
		label(tr2("空位  %d / 7","Free  %d / 7") % w.s.board.count(0),1160,722,18,DUST,220,HORIZONTAL_ALIGNMENT_RIGHT)

func docks() -> void:
	for side in range(2):
		var lane = "ship"+str(side)
		var bag = Rules.cargo(w.s, side)
		var wind = Rules.wind(w.s, side)
		var k = 62 + 339 * side
		var place = Rect2(k,750,321,89)
		var can = not bag.is_empty() and w.s.board.count(0) >= 2
		var suggested = w.tip == ["ship",side]
		if not bag.is_empty():
			zones[lane] = place
		rect(place, Color("113d46") if hover == lane and can else Color("0b2633"),15,MINT if suggested or (wind and can) else Color("355767"),2 if suggested else 1)
		label(chapter(side) + ("    Q" if side == 0 else "    E"),k+19,786,20,PAPER if can else DUST,140,0,bold)
		var line = tr2("首单后开放","After order 1") if not w.s.sent else tr2("已无来船","No more ships")
		if bag:
			line = tr2("顺风  ·  0 步","Free arrival") if wind else tr2("接船  ·  1 步","Unload  ·  1")
			if not can:
				line = tr2("需要两个空格","Need 2 slots")
			icon(bag[0], Vector2(k+209,793),57,.98 if can else .57)
			icon(bag[1], Vector2(k+274,793),57,.98 if can else .57)
		label(line,k+19,818,17,MINT if can and wind else DUST,152)
		if not bag:
			for dot in range(3):
				draw_circle(Vector2(k+237+dot*15,795),3,FOG)
	var can_split = w.selected >= 0 and Rules.rank_of(w.s.board[w.selected]) > 1 and w.s.board.has(0)
	button("split",Rect2(740,750,224,89),tr2("拆开    S","Split    S"),0 if can_split else -1,22)
	var deliverable = Rules.ready(w.s)
	button("deliver",Rect2(982,750,396,89),tr2("交付委托     空格键","Deliver     Space"),1 if deliverable else -1,23)
	label(tr2("1 – 7   选择格子       Esc   取消选择       Tab   航程表","1 – 7   Slots       Esc   Cancel       Tab   Map"),65,878,16,Color("88a7b1"),826)
	label("L A N T E R N   W A K E      /      G O D O T    4",907,878,14,Color("86abb1"),470,HORIZONTAL_ALIGNMENT_RIGHT)

func cover(r: Rect2) -> void:
	zones.clear()
	draw_rect(Rect2(0,0,1440,900), Color("010c17c4"))
	rect(r, Color("06232f"),26,Color("baa067"),1,30)

func warning_box() -> void:
	var info = w.risk()
	cover(Rect2(365,199,710,502))
	var n = info.order
	ctr(tr2("第 %d 笔委托会缺货","Order %d would lose an item") % n,403,268,634,34,GOLD,headline)
	ctr(order_name(n - 1),400,310,640,20,DUST)
	icon(info.item,Vector2(556,395),108)
	ctr("+",616,404,48,30,DUST)
	icon(info.item,Vector2(721,395),108)
	draw_line(Vector2(800,395),Vector2(849,395),GOLD,2.3)
	draw_colored_polygon(PackedVector2Array([Vector2(852,395),Vector2(838,386),Vector2(838,404)]),GOLD)
	icon(info.item + 1,Vector2(923,395),112)
	var explain = tr2("合成后，桌上就没有%s了。你仍然可以拆开。","No %s will remain. You can still split the result.") % title_of(info.item)
	ctr(explain,402,494,636,22,PAPER)
	var line = tr2("后续来货能补上，最少总步数不变。","The supply allows recovery at no extra cost.")
	if info.delta > 0:
		line = tr2("算上后面的来船，完成全部委托至少多用 %d 步。","Finishing all orders will cost at least %d extra move(s).") % info.delta
	ctr(line,402,540,636,21,MINT if not info.delta else GOLD,bold)
	button("stay",Rect2(414,587,290,70),tr2("先保留    Esc","Keep both     Esc"),2,21)
	button("accept",Rect2(736,587,290,70),tr2("继续合成    Enter","Merge     Enter"),0,21)

func map_box() -> void:
	cover(Rect2(303,129,834,644))
	label(tr2("选择航程","Choose a voyage"),353,204,35,GOLD,536,0,headline)
	button("close",Rect2(955,160,135,53),tr2("返回    Esc","Back    Esc"))
	label(tr2("双港谜题   /   同一张工作台，不同的来船","Twin harbours  /  Same board. Different arrivals."),353,265,21,DUST,713)
	for side in range(2):
		var name_tag = chapter(side) + tr2("   ·   两步交单","   ·   Two-move puzzle")
		button("travel"+str(side),Rect2(351+378*side,295,357,82),name_tag,1 if w.mode == side else 0,22)
	label(tr2("完整航程   /   从灯纸和扇贝开始，完成三笔委托","Full voyages  /  Start with silk and shells. Fill all three orders."),353,441,21,DUST,730)
	for i in range(7):
		button("travel"+str(i+2),Rect2(351+188*(i%4),473+floori(i/4.0)*91,170,74),chapter(i+2),1 if w.mode == i+2 else 0,22)
	label(tr2("每条航程各有两座码头，来船顺序固定。","Each voyage has two docks and a fixed shipment order."),353,709,20,DUST,737)

func guide_box() -> void:
	cover(Rect2(261,93,918,709))
	label(tr2("工作台手册","Workshop guide"),314,164,36,GOLD,608,0,headline)
	button("close",Rect2(988,121,135,53),tr2("返回    Esc","Back    Esc"))
	for j in range(2):
		for i in range(4):
			var piece = 1+i+4*j
			var x = 399 + i*212
			icon(piece,Vector2(x,245+138*j),80)
			ctr(title_of(piece),x-95,312+138*j,190,19,PAPER)
			if i < 3:
				ctr("×2   →",x+49,253+138*j,120,19,GOLD)
	var items = [
		tr2("点两件相同物品合成。再点选中的格子取消，点空格可免费移动。","Pick two identical pieces. Tap again to cancel, or move to an empty slot for free."),
		tr2("选中二级以上物品，留一格点「拆开」。合成、拆开和交单各用一步。","Select a tier 2+ item and split it into a free slot. Merge, split and delivery cost one."),
		tr2("交完第一单就能接船。每船两件，有一件与桌上相同就不计步。","After order 1, unload two items per ship. An exact match on the board makes it free."),
		tr2("耗尽订单需要的物品前会提示。选「先保留」或「继续合成」。","Before a merge costs the last item needed by an order, choose to keep it or proceed."),
		tr2("提示先找最省步数的做法，再从中选触发警告最少的路径。","Hints minimise total moves first, then warnings. Undo is always free."),
		tr2("快捷键    F1 帮助    H 提示    Z 撤销    M 声音    T 动效    L 语言","Keys    F1 guide    H hint    Z undo    M sound    T motion    L language")]
	for i in range(items.size()):
		label(items[i],315,516+45*i,20,PAPER if i < 5 else MINT,808)

func final_box() -> void:
	cover(Rect2(349,125,742,650))
	icon(9,Vector2(720,275+sin(clock*2)*4 if motion else 275),224)
	ctr(tr2("三笔委托，全部交付","Three orders delivered"),395,455,650,37,GOLD,headline)
	ctr(tr2("%s   ·   用了 %d 步   ·   最少 %d 步","%s   ·   %d moves   ·   Best possible %d") % [chapter(w.mode),w.used(),w.optimal],391,517,658,24,PAPER)
	var extra = w.used() - w.optimal
	ctr(tr2("这就是最短航程。","A shortest route.") if not extra else tr2("还可以节省 %d 步。","You can still save %d move(s).") % extra,394,564,652,22,MINT)
	button("reset",Rect2(411,614,262,71),tr2("再玩一次    R","Retry    R"),0)
	button("next",Rect2(696,614,334,71),tr2("下一程     Enter","Next voyage    Enter"),1)
	button("map",Rect2(592,701,256,47),tr2("选择航程    Tab","Choose voyage    Tab"),0,18)

func _draw() -> void:
	if w.s.is_empty():
		return
	zones.clear()
	sky()
	masthead()
	order_card()
	slots()
	docks()
	if motion and not w.pending and not modal and transition < .85:
		var p = transition/.85
		for anim in flying:
			var spot = anim[1].lerp(anim[2], p)
			spot.y -= (38+minf(70.0,absf(anim[1].x-anim[2].x)*.08))*4.0*p*(1.0-p)
			icon(anim[0],spot,98-p*21,1.0-p*p*p)
	if motion and not modal and not w.pending and spark < 1.0:
		for i in range(20):
			var p = Vector2(1200,265)+Vector2.RIGHT.rotated(i*2.4)*(30+spark*(125+i%4*25))
			p.y += 135*spark*spark
			draw_circle(p, 3+i%2, Color(GOLD if i%2 else MINT,(1.0-spark)*.9))
	if not w.pending.is_empty():
		warning_box()
	elif modal == "help":
		guide_box()
	elif modal == "map":
		map_box()
	elif modal == "reset":
		cover(Rect2(377,281,686,338))
		ctr(tr2("放弃这次进度？","Leave this voyage?"),412,373,616,35,GOLD,headline)
		ctr(tr2("确认后从%s的初始状态重新开始。","Start again at %s. Your current progress will be lost.") % chapter(next_mode),404,437,632,21,PAPER)
		button("close",Rect2(425,491,278,67),tr2("继续玩    Esc","Keep playing   Esc"),2)
		button("accept",Rect2(732,491,282,67),tr2("确定    Enter","Confirm    Enter"))
	elif w.s.sent == 3:
		final_box()
	if demo and pointer.x >= 0:
		if ring < .46:
			draw_arc(pointer,10+ring*80,0,TAU,48,Color(GOLD,1.0-ring/.46),3,true)
		draw_circle(pointer,12,Color("0515268a"))
		draw_circle(pointer,9,PAPER)
		draw_circle(pointer,4,SEA)
