extends RefCounted
## Deterministic in-engine input. Runs only when a test flag is supplied.
const Rules = preload("res://rules.gd")
var frame := 0
var mode := "test"
var dest := ""
var steps := []
var checks := 0
var initial := false
var stopped := false
var chapters := []

func start(app, args) -> void:
	initial = "--initial" in args
	if "--reel" in args:
		mode = "reel"
		app.press("audio")
		steps = [
			[35,"slot2"], [57,"slot5"], [143,"stay"], [174,"slot1"], [200,"slot6"],
			[235,"deliver"], [267,"undo"], [281,"undo"], [309,"map"], [342,"travel1"],
			[375,"slot2"], [397,"slot5"], [481,"accept"], [516,"hint"]]
	elif "--stills" in args:
		mode = "stills"
		dest = args[args.find("--stills")+1]
		steps = ["@west","slot2","@pick","slot5","@warn","stay","slot1","slot6","@ready","deliver","@delivered","undo","undo",
			"map","@map","travel1","slot2","slot5","@free","accept","hint","@tip","help","@guide","close","lang","@english"]
	else:
		dest = args[args.find("--scene-test")+1]
		steps = ["@west","slot2","slot5","@warn","!Q","!SPACE","!Z","!TAB","!R","@unchanged","!ESCAPE","@kept","slot1","slot6",
			"@ready","!SPACE","@delivered","!Z","!Z","@restored","map","travel1","slot2","slot5","@free","accept","@committed",
			"slot5","!S","@split","undo","undo","@restored","!TAB","travel2","@start","slot0","slot1","reset","close","@preserved","reset","accept",
			"@start","!H","@hint","help","!Q","!SPACE","@help","close","lang","motion","audio","audio","@switch","lang","motion"]
		for i in range(9):
			steps.append("~" + str(i))

func check(app, ok: bool, what: String) -> bool:
	if stopped:
		return false
	checks += 1
	if not ok:
		stopped = true
		printerr("Scene check failed: ", what, "  frame ", frame)
		app.get_tree().quit(4)
	return ok

func tap(app, code: String) -> void:
	if code.begins_with("!"):
		var keys = {"!Q": KEY_Q, "!Z": KEY_Z, "!R": KEY_R, "!S": KEY_S, "!H": KEY_H, "!ESCAPE":KEY_ESCAPE, "!SPACE":KEY_SPACE, "!TAB":KEY_TAB}
		var event = InputEventKey.new()
		event.keycode = keys[code]
		event.pressed = true
		app._input(event)
	else:
		if not check(app, app.zones.has(code), "no visible control " + code):
			return
		var e = InputEventMouseButton.new()
		e.button_index = MOUSE_BUTTON_LEFT
		e.pressed = true
		if not initial and code.begins_with("slot"):
			# Independent layout contract, expressed in the 1440 × 900 virtual canvas.
			# Never use the hit map itself to locate the expected numbered slot.
			e.position = Vector2(150 + 190 * int(code.substr(4)), 591)
		else:
			e.position = app.zones[code].get_center()
		app._input(e)

func verify(app, what: String) -> void:
	var w = app.w
	match what:
		"@west", "@restored":
			check(app,w.used()==0 and w.s.board==[0,6,3,5,1,3,6] and w.pending.is_empty() and w.s.sent==1,what)
			if not initial:
				for i in range(7):
					var mid = Vector2(150 + i * 190, 591)
					for offset in [Vector2.ZERO, Vector2(-66,-66), Vector2(66,66)]:
						if not check(app, app.targets(mid + offset) == "slot"+str(i), "screen position for slot "+str(i+1)):
							return
		"@pick":
			check(app,w.selected==2,what)
		"@warn","@unchanged","@free":
			check(app,not w.pending.is_empty() and w.risk().order==2 and w.risk().delta==(0 if what=="@free" else 1) and w.used()==0 and w.s.board.count(3)==2 and app.modal=="",what)
			check(app,app.zones.size()==2 and "stay" in app.zones and "accept" in app.zones,"modal controls")
		"@kept":
			check(app,w.selected==-1 and w.s.board.count(3)==2 and w.journal.is_empty() and w.pending.is_empty(),what)
		"@ready":
			check(app,Rules.ready(w.s) and "deliver" in app.zones and w.used()==1,what)
		"@delivered":
			check(app,w.s.sent==2 and w.used()==2,what)
		"@committed":
			check(app,w.s.board.count(3)==0 and w.s.board[5]==4 and w.used()==1,what)
		"@split":
			check(app,w.s.board.count(3)==2 and w.used()==2,what)
		"@start":
			check(app,w.s==Rules.start(0) and w.used()==0,what)
		"@preserved":
			check(app,w.s.board[1]==2 and w.used()==1,what)
		"@hint":
			check(app,w.tip==["pair",0,1] and w.used()==0,what)
		"@help":
			check(app,app.modal=="help" and w.used()==0,what)
		"@switch":
			check(app,not app.audio and not app.motion and app.en,what)
		"@win":
			check(app,w.s.sent==3 and w.used()==w.optimal and w.s.board.count(0)==7,what)
			chapters.append([w.mode, w.used(), w.journal.size()])

func save_picture(app, code: String) -> void:
	var frame_image = app.get_viewport().get_texture().get_image()
	if not check(app, frame_image.get_size().x > 0, "no rendered pixels"):
		return
	var error = frame_image.save_png(dest.path_join(code.substr(1)+".png"))
	check(app,error==OK,"save "+code)

func finish(app) -> void:
	if stopped:
		return
	stopped = true
	var report = {"mode":mode,"checks":checks,"frames":frame,"chapters":chapters,
		"narrowest_scale":snapped(app.worst_label,.01),"overflow_px":app.max_overflow}
	print("Scene result ",JSON.stringify(report))
	if mode=="test":
		var file = FileAccess.open(dest, FileAccess.WRITE)
		file.store_line(JSON.stringify(report))
		file.close()
	app.get_tree().quit()

func replay(app) -> void:
	for item in steps:
		if item[0] >= frame and item[0]-frame <= 14 and app.zones.has(item[1]):
			var goal = app.zones[item[1]].get_center()
			if app.pointer.x < 0:
				app.pointer = goal + Vector2(120,75)
			app.pointer = app.pointer.lerp(goal, minf(1.0, 2.5/(item[0]-frame+1.0)))
			app.hover = app.targets(app.pointer)
		if item[0]==frame:
			app.ring = 0.0
			tap(app,item[1])
			if item[1] in ["stay","accept","map","travel1"]:
				app.pointer = Vector2(-200,-200)
	if frame == 548 and app.audio:
		app.press("audio")
	if frame > 560:
		finish(app)

# Each operation waits a frame so hit testing uses the buttons drawn by the previous frame.
func tick(app) -> void:
	if stopped:
		return
	frame += 1
	if frame < 4 or app.zones.is_empty():
		if frame > 45:
			check(app,false,"first frame missing")
		return
	if mode == "reel":
		replay(app)
		return
	if mode == "stills" and frame % 5:
		return
	if steps.is_empty():
		if not check(app,app.max_overflow < .1,"overflow"):
			return
		if mode=="test" and not check(app,chapters.size()==9,"chapter count"):
			return
		finish(app)
		return
	var code: String = steps.pop_front()
	if code.begins_with("@"):
		verify(app,code)
		if mode=="stills":
			save_picture(app,code)
	elif code.begins_with("~"):
		app.open_chapter(int(code.substr(1)))
		steps.push_front("auto")
	elif code=="auto":
		var w=app.w
		if w.s.sent==3:
			steps.push_front("@win")
			return
		if not check(app,w.journal.size()<50,"completion bound"):
			return
		var a = w.graph.hint(w.s)
		var todo = []
		if not check(app,not a.is_empty(),"missing hint"):
			return
		match a[0]:
			"deliver":
				todo.append("deliver")
			"ship":
				todo.append("ship"+str(a[1]))
			"pair":
				todo = ["slot"+str(a[1]), "slot"+str(a[2])]
				if Rules.warning(w.s,a,Rules.step(w.s,a)):
					todo.append("accept")
			"split":
				todo = ["slot"+str(a[1]), "split"]
		steps = todo+["auto"]+steps
	else:
		tap(app,code)
		if mode=="stills":
			app.transition=1.0
			app.spark=1.0
