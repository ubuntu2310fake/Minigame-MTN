# -*- coding: utf-8 -*-
import json
import os
import random
import threading
import time
from flask import Flask, jsonify, render_template, request, send_from_directory
from flask_socketio import SocketIO, emit, join_room

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
QUESTIONS_PATH = os.path.join(BASE_DIR, "data", "questions.json")

app = Flask(__name__, static_folder="static", template_folder="templates")
app.config["SECRET_KEY"] = "me-thien-nhien-2026-secret"
socketio = SocketIO(app, cors_allowed_origins="*", async_mode="threading")

# Tải bộ 500 câu hỏi JSON
with open(QUESTIONS_PATH, "r", encoding="utf-8") as f:
    QUESTIONS_DATA = json.load(f)
ALL_QUESTIONS = QUESTIONS_DATA["questions"]
QUESTIONS_BY_ID = {q["id"]: q for q in ALL_QUESTIONS}

# Trạng thái game toàn cục
WORLD_SIZE = 44  # -22..22
NPC_POS = {"x": 0.0, "y": 0.0, "z": 0.0}

state_lock = threading.Lock()
game_state = {
    "phase": "waiting",  # waiting | intro | playing | paused | ended
    "duration_sec": 300,
    "remaining_sec": 300,
    "sapling_cost": 10,
    "bone_meal_cost": 10,
    "reward_map": {"NB": 20, "TH": 30, "VD": 45, "VDC": 60},
    "intro_started_at": None,
    "intro_skip_requested": False,
    "world_seed": 2026,
    "players": {},       # sid -> dict
    "trees": {},         # "x,z" -> {x, z, stage: 1 (sapling) | 2 (tree), owner_sid, owner_name, planted_at, grown_at}
    "events_log": []
}

timer_thread_started = False


def log_event(msg):
    ts = time.strftime("%H:%M:%S")
    game_state["events_log"].insert(0, {"ts": ts, "msg": msg})
    if len(game_state["events_log"]) > 40:
        game_state["events_log"].pop()


def get_leaderboard():
    players_list = list(game_state["players"].values())
    players_list.sort(
        key=lambda p: (p["trees_grown"], p["saplings_planted"], p["correct_count"], p["money"]),
        reverse=True
    )
    out = []
    for idx, p in enumerate(players_list, 1):
        out.append({
            "rank": idx,
            "sid": p["sid"],
            "name": p["name"],
            "gender": p["gender"],
            "trees_grown": p["trees_grown"],
            "saplings_planted": p["saplings_planted"],
            "money": p["money"],
            "saplings": p["saplings"],
            "bone_meals": p["bone_meals"],
            "correct_count": p["correct_count"],
            "wrong_count": p["wrong_count"],
            "x": round(p["x"], 2),
            "z": round(p["z"], 2),
            "yaw": round(p["yaw"], 2),
            "online": True
        })
    return out


def get_public_snapshot():
    lb = get_leaderboard()
    trees_list = list(game_state["trees"].values())
    grown_count = sum(1 for t in trees_list if t["stage"] == 2)
    sapling_count = sum(1 for t in trees_list if t["stage"] == 1)
    return {
        "phase": game_state["phase"],
        "duration_sec": game_state["duration_sec"],
        "remaining_sec": game_state["remaining_sec"],
        "sapling_cost": game_state["sapling_cost"],
        "bone_meal_cost": game_state["bone_meal_cost"],
        "reward_map": game_state["reward_map"],
        "npc_pos": NPC_POS,
        "world_size": WORLD_SIZE,
        "player_count": len(game_state["players"]),
        "leaderboard": lb,
        "top3": lb[:3],
        "trees": trees_list,
        "stats": {
            "total_trees": grown_count,
            "total_saplings": sapling_count,
            "green_percent": min(100, round((grown_count / 120.0) * 100, 1))
        },
        "events_log": game_state["events_log"][:15]
    }


def broadcast_state():
    snap = get_public_snapshot()
    socketio.emit("state_update", snap)


def timer_loop():
    while True:
        time.sleep(1.0)
        changed = False
        with state_lock:
            if game_state["phase"] == "playing":
                if game_state["remaining_sec"] > 0:
                    game_state["remaining_sec"] -= 1
                    changed = True
                if game_state["remaining_sec"] <= 0:
                    game_state["remaining_sec"] = 0
                    game_state["phase"] = "ended"
                    log_event("Trò chơi đã kết thúc! Đã chốt bảng xếp hạng.")
                    changed = True
        if changed:
            socketio.emit("timer_tick", {
                "phase": game_state["phase"],
                "remaining_sec": game_state["remaining_sec"],
                "duration_sec": game_state["duration_sec"]
            })
            if game_state["phase"] == "ended":
                broadcast_state()


def ensure_timer_thread():
    global timer_thread_started
    if not timer_thread_started:
        timer_thread_started = True
        t = threading.Thread(target=timer_loop, daemon=True)
        t.start()


def pick_question_for_player(player):
    used = player.setdefault("used_qids", set())
    available = [q for q in ALL_QUESTIONS if q["id"] not in used]
    if not available:
        used.clear()
        available = list(ALL_QUESTIONS)
    # Ưu tiên giữ tỷ lệ phân bố tự nhiên từ pool 500 câu
    q = random.choice(available)
    used.add(q["id"])
    return q


def serialize_player_private(p):
    return {
        "sid": p["sid"],
        "name": p["name"],
        "gender": p["gender"],
        "money": p["money"],
        "saplings": p["saplings"],
        "bone_meals": p["bone_meals"],
        "saplings_planted": p["saplings_planted"],
        "trees_grown": p["trees_grown"],
        "correct_count": p["correct_count"],
        "wrong_count": p["wrong_count"],
        "x": round(p["x"], 2),
        "z": round(p["z"], 2)
    }


# ==================== ROUTES ====================

@app.route("/")
def index_page():
    return render_template("player.html")


@app.route("/tv")
def tv_page():
    return render_template("tv.html")


@app.route("/admin")
def admin_page():
    return render_template("admin.html")


@app.route("/favicon.ico")
def favicon():
    return ("", 204)


@app.route("/api/assets_manifest")
def assets_manifest():
    assets_dir = os.path.join(app.static_folder, "assets")
    fonts_dir = os.path.join(app.static_folder, "fonts")
    audio_dir = os.path.join(app.static_folder, "audio")
    images = [f"/static/assets/{fn}" for fn in sorted(os.listdir(assets_dir)) if fn.lower().endswith(".png")]
    fonts = [f"/static/fonts/{fn}" for fn in sorted(os.listdir(fonts_dir))]
    audio = [f"/static/audio/{fn}" for fn in sorted(os.listdir(audio_dir)) if fn.lower().endswith(".mp3")]
    return jsonify({
        "images": images,
        "fonts": fonts,
        "audio": audio,
        "questions_meta": QUESTIONS_DATA["meta"]
    })


@app.route("/api/state")
def api_state():
    with state_lock:
        return jsonify(get_public_snapshot())


@app.route("/api/questions/summary")
def api_questions_summary():
    return jsonify(QUESTIONS_DATA["meta"])


# ==================== SOCKET.IO EVENTS ====================

@socketio.on("connect")
def on_connect():
    ensure_timer_thread()
    join_room(request.sid)
    with state_lock:
        snap = get_public_snapshot()
    emit("state_update", snap)


@socketio.on("disconnect")
def on_disconnect():
    sid = request.sid
    removed_name = None
    with state_lock:
        p = game_state["players"].pop(sid, None)
        if p:
            removed_name = p["name"]
            log_event(f"{removed_name} đã rời khỏi thế giới.")
    if removed_name:
        broadcast_state()


@socketio.on("register_player")
def on_register_player(data):
    sid = request.sid
    name = (data.get("name") or "Người chơi").strip()[:18]
    if not name:
        name = "Người chơi"
    gender = data.get("gender", "steve")
    if gender not in ("steve", "alex"):
        gender = "steve"

    # Spawn ngẫu nhiên quanh NPC Mẹ Thiên Nhiên nhưng không đè lên NPC
    angle = random.uniform(0, 2 * 3.1415926)
    dist = random.uniform(4.5, 8.0)
    sx = round(dist * (random.choice([-1, 1]) if False else 1) * __import__("math").cos(angle), 2)
    sz = round(dist * __import__("math").sin(angle), 2)

    with state_lock:
        player = {
            "sid": sid,
            "name": name,
            "gender": gender,
            "x": sx,
            "z": sz,
            "yaw": 0.0,
            "money": 20,          # Vốn khởi đầu đủ mua 1 mầm + 1 bột xương
            "saplings": 3,        # Có sẵn 3 mầm cây để thử ngay
            "bone_meals": 3,      # Có sẵn 3 bột xương
            "saplings_planted": 0,
            "trees_grown": 0,
            "correct_count": 0,
            "wrong_count": 0,
            "active_qid": None,
            "used_qids": set()
        }
        game_state["players"][sid] = player
        log_event(f"{name} ({'Steve' if gender == 'steve' else 'Alex'}) đã vào phòng.")
        priv = serialize_player_private(player)
        snap = get_public_snapshot()

    emit("player_joined", {"player": priv, "state": snap}, room=sid)
    socketio.emit("state_update", snap)


@socketio.on("player_move")
def on_player_move(data):
    sid = request.sid
    with state_lock:
        p = game_state["players"].get(sid)
        if not p:
            return
        x = max(-WORLD_SIZE / 2 + 1, min(WORLD_SIZE / 2 - 1, float(data.get("x", p["x"]))))
        z = max(-WORLD_SIZE / 2 + 1, min(WORLD_SIZE / 2 - 1, float(data.get("z", p["z"]))))
        yaw = float(data.get("yaw", p["yaw"]))
        p["x"] = x
        p["z"] = z
        p["yaw"] = yaw
        payload = {
            "sid": sid,
            "name": p["name"],
            "gender": p["gender"],
            "x": round(x, 2),
            "z": round(z, 2),
            "yaw": round(yaw, 2),
            "trees_grown": p["trees_grown"]
        }
    socketio.emit("player_moved", payload, include_self=False)


@socketio.on("request_question")
def on_request_question():
    sid = request.sid
    with state_lock:
        p = game_state["players"].get(sid)
        if not p:
            emit("action_error", {"message": "Bạn chưa đăng ký nhân vật."}, room=sid)
            return
        if game_state["phase"] not in ("playing",):
            emit("action_error", {"message": "Hiện chưa trong thời gian chơi. Hãy chờ Admin bấm Bắt đầu!"}, room=sid)
            return
        q = pick_question_for_player(p)
        p["active_qid"] = q["id"]
        # Chỉ gửi câu hỏi RIÊNG cho websocket của người chơi này (không broadcast!)
        payload = {
            "id": q["id"],
            "level": q["level"],
            "topic": q["topic"],
            "question": q["question"],
            "options": q["options"],
            "reward": game_state["reward_map"].get(q["level"], 20)
        }
    emit("question_prompt", payload, room=sid)


@socketio.on("submit_answer")
def on_submit_answer(data):
    sid = request.sid
    try:
        answer_idx = int(data.get("answer", -1))
    except Exception:
        answer_idx = -1

    with state_lock:
        p = game_state["players"].get(sid)
        if not p or not p.get("active_qid"):
            return
        qid = p["active_qid"]
        q = QUESTIONS_BY_ID.get(qid)
        p["active_qid"] = None
        if not q:
            return
        correct = (answer_idx == q["answer"])
        reward = 0
        if correct:
            reward = game_state["reward_map"].get(q["level"], 20)
            p["money"] += reward
            p["correct_count"] += 1
        else:
            p["wrong_count"] += 1
        priv = serialize_player_private(p)
        result = {
            "correct": correct,
            "correct_index": q["answer"],
            "correct_text": q["options"][q["answer"]],
            "explanation": q.get("explanation", ""),
            "reward": reward,
            "level": q["level"],
            "player": priv
        }

    # Kết quả & câu hỏi chỉ gửi riêng cho người chơi đó
    emit("answer_result", result, room=sid)
    # Cập nhật BXH top 3 cho mọi người nếu điểm/tiền thay đổi
    broadcast_state()


@socketio.on("buy_item")
def on_buy_item(data):
    sid = request.sid
    item = data.get("item")  # sapling | bone_meal | bundle
    qty = max(1, min(20, int(data.get("qty", 1))))
    with state_lock:
        p = game_state["players"].get(sid)
        if not p:
            return
        if item == "sapling":
            cost = game_state["sapling_cost"] * qty
            if p["money"] < cost:
                emit("action_error", {"message": f"Không đủ tiền! Cần {cost} xu."}, room=sid)
                return
            p["money"] -= cost
            p["saplings"] += qty
            msg = f"Đã mua {qty} Mầm cây sồi (-{cost} xu)."
        elif item == "bone_meal":
            cost = game_state["bone_meal_cost"] * qty
            if p["money"] < cost:
                emit("action_error", {"message": f"Không đủ tiền! Cần {cost} xu."}, room=sid)
                return
            p["money"] -= cost
            p["bone_meals"] += qty
            msg = f"Đã mua {qty} Bột xương (-{cost} xu)."
        elif item == "bundle":
            cost = (game_state["sapling_cost"] + game_state["bone_meal_cost"]) * qty
            if p["money"] < cost:
                emit("action_error", {"message": f"Không đủ tiền! Cần {cost} xu."}, room=sid)
                return
            p["money"] -= cost
            p["saplings"] += qty
            p["bone_meals"] += qty
            msg = f"Đã mua combo {qty} Mầm + {qty} Bột xương (-{cost} xu)."
        else:
            return
        priv = serialize_player_private(p)
    emit("shop_result", {"ok": True, "message": msg, "player": priv}, room=sid)
    broadcast_state()


@socketio.on("plant_sapling")
def on_plant_sapling(data):
    sid = request.sid
    with state_lock:
        if game_state["phase"] != "playing":
            emit("action_error", {"message": "Trò chơi chưa bắt đầu hoặc đã kết thúc."}, room=sid)
            return
        p = game_state["players"].get(sid)
        if not p:
            return
        if p["saplings"] <= 0:
            emit("action_error", {"message": "Hết Mầm cây! Hãy lại gặp Mẹ Thiên Nhiên trả lời câu hỏi."}, room=sid)
            return
        gx = int(round(float(data.get("x", 0))))
        gz = int(round(float(data.get("z", 0))))
        half = int(WORLD_SIZE / 2) - 2
        if abs(gx) > half or abs(gz) > half:
            emit("action_error", {"message": "Ngoài khu vực trồng rừng!"}, room=sid)
            return
        # Không trồng sát bệ đứng Mẹ Thiên Nhiên
        if abs(gx) <= 2 and abs(gz) <= 2:
            emit("action_error", {"message": "Không được trồng đè lên bệ đứng Mẹ Thiên Nhiên!"}, room=sid)
            return
        key = f"{gx},{gz}"
        if key in game_state["trees"]:
            emit("action_error", {"message": "Ô đất này đã có cây rồi!"}, room=sid)
            return
        p["saplings"] -= 1
        p["saplings_planted"] += 1
        tree = {
            "key": key,
            "x": gx,
            "z": gz,
            "stage": 1,
            "owner_sid": sid,
            "owner_name": p["name"],
            "planted_at": time.time(),
            "grown_at": None
        }
        game_state["trees"][key] = tree
        priv = serialize_player_private(p)
        snap_stats = {
            "total_trees": sum(1 for t in game_state["trees"].values() if t["stage"] == 2),
            "total_saplings": sum(1 for t in game_state["trees"].values() if t["stage"] == 1)
        }
        snap_stats["green_percent"] = min(100, round((snap_stats["total_trees"] / 120.0) * 100, 1))
        lb = get_leaderboard()

    emit("player_sync", {"player": priv}, room=sid)
    socketio.emit("tree_updated", {
        "tree": tree,
        "stats": snap_stats,
        "top3": lb[:3],
        "leaderboard": lb
    })


@socketio.on("use_bone_meal")
def on_use_bone_meal(data):
    sid = request.sid
    with state_lock:
        if game_state["phase"] != "playing":
            emit("action_error", {"message": "Trò chơi chưa bắt đầu hoặc đã kết thúc."}, room=sid)
            return
        p = game_state["players"].get(sid)
        if not p:
            return
        if p["bone_meals"] <= 0:
            emit("action_error", {"message": "Hết Bột xương! Hãy gặp Mẹ Thiên Nhiên để kiếm thêm xu."}, room=sid)
            return
        gx = int(round(float(data.get("x", 0))))
        gz = int(round(float(data.get("z", 0))))
        # Tìm mầm cây gần nhất trong bán kính 1.5 ô nếu chưa trúng chính xác
        key = f"{gx},{gz}"
        tree = game_state["trees"].get(key)
        if not tree or tree["stage"] != 1:
            best = None
            best_d = 999
            for k, t in game_state["trees"].items():
                if t["stage"] == 1:
                    d = ((t["x"] - gx) ** 2 + (t["z"] - gz) ** 2) ** 0.5
                    if d <= 2.2 and d < best_d:
                        best_d = d
                        best = t
            tree = best
        if not tree:
            emit("action_error", {"message": "Hãy đứng gần một mầm cây để bón Bột xương!"}, room=sid)
            return

        p["bone_meals"] -= 1
        tree["stage"] = 2
        tree["grown_at"] = time.time()
        tree["grown_by"] = p["name"]
        # Cộng điểm cây lớn cho người bón bột xương (người hoàn thành trồng cây!)
        p["trees_grown"] += 1
        priv = serialize_player_private(p)
        snap_stats = {
            "total_trees": sum(1 for t in game_state["trees"].values() if t["stage"] == 2),
            "total_saplings": sum(1 for t in game_state["trees"].values() if t["stage"] == 1)
        }
        snap_stats["green_percent"] = min(100, round((snap_stats["total_trees"] / 120.0) * 100, 1))
        lb = get_leaderboard()
        log_event(f"{p['name']} vừa bón xương tạo nên cây sồi thứ {snap_stats['total_trees']}!")

    emit("player_sync", {"player": priv}, room=sid)
    socketio.emit("tree_updated", {
        "tree": tree,
        "stats": snap_stats,
        "top3": lb[:3],
        "leaderboard": lb,
        "bonus_effect": {"x": tree["x"], "z": tree["z"], "owner": p["name"]}
    })


# ==================== ADMIN SOCKET EVENTS ====================

@socketio.on("admin_action")
def on_admin_action(data):
    action = data.get("action")
    with state_lock:
        if action == "start_game":
            dur = int(data.get("duration_sec", game_state["duration_sec"]))
            dur = max(30, min(3600, dur))
            game_state["duration_sec"] = dur
            game_state["remaining_sec"] = dur
            skip_intro = bool(data.get("skip_intro", False))
            if skip_intro:
                game_state["phase"] = "playing"
                log_event(f"Admin bắt đầu ngay ván đấu ({dur}s).")
            else:
                game_state["phase"] = "intro"
                game_state["intro_started_at"] = time.time()
                log_event("Admin kích hoạt đoạn phim mở đầu Mẹ Thiên Nhiên!")
        elif action == "finish_intro":
            if game_state["phase"] == "intro":
                game_state["phase"] = "playing"
                log_event("Đoạn phim kết thúc — CÁC CON, HÀNH ĐỘNG!")
        elif action == "pause_game":
            if game_state["phase"] == "playing":
                game_state["phase"] = "paused"
                log_event("Admin tạm dừng ván đấu.")
        elif action == "resume_game":
            if game_state["phase"] == "paused":
                game_state["phase"] = "playing"
                log_event("Admin tiếp tục ván đấu.")
        elif action == "end_game":
            game_state["phase"] = "ended"
            log_event("Admin kết thúc ván đấu sớm.")
        elif action == "reset_world":
            game_state["phase"] = "waiting"
            game_state["remaining_sec"] = game_state["duration_sec"]
            game_state["trees"] = {}
            for p in game_state["players"].values():
                p["money"] = 20
                p["saplings"] = 3
                p["bone_meals"] = 3
                p["saplings_planted"] = 0
                p["trees_grown"] = 0
                p["correct_count"] = 0
                p["wrong_count"] = 0
                p["active_qid"] = None
            log_event("Admin đã đặt lại toàn bộ khu rừng và điểm số.")
        elif action == "update_settings":
            if "duration_sec" in data:
                d = max(30, min(3600, int(data["duration_sec"])))
                game_state["duration_sec"] = d
                if game_state["phase"] == "waiting":
                    game_state["remaining_sec"] = d
            if "sapling_cost" in data:
                game_state["sapling_cost"] = max(1, int(data["sapling_cost"]))
            if "bone_meal_cost" in data:
                game_state["bone_meal_cost"] = max(1, int(data["bone_meal_cost"]))
            if "reward_nb" in data:
                game_state["reward_map"]["NB"] = max(5, int(data["reward_nb"]))
            if "reward_th" in data:
                game_state["reward_map"]["TH"] = max(5, int(data["reward_th"]))
            if "reward_vd" in data:
                game_state["reward_map"]["VD"] = max(5, int(data["reward_vd"]))
            if "reward_vdc" in data:
                game_state["reward_map"]["VDC"] = max(5, int(data["reward_vdc"]))
            log_event("Admin đã cập nhật cấu hình trò chơi.")
        elif action == "kick_player":
            target_sid = data.get("sid")
            p = game_state["players"].pop(target_sid, None)
            if p:
                log_event(f"Admin đã mời {p['name']} rời phòng.")
                socketio.emit("kicked", {"message": "Bạn đã bị Admin mời rời khỏi phòng chơi."}, room=target_sid)

        snap = get_public_snapshot()

    if action == "start_game" and not bool(data.get("skip_intro", False)):
        socketio.emit("play_intro", {"started_at": game_state["intro_started_at"]})
    socketio.emit("state_update", snap)
    if action == "reset_world":
        for psid, p in list(game_state["players"].items()):
            socketio.emit("player_sync", {"player": serialize_player_private(p)}, room=psid)


@socketio.on("intro_finished_by_client")
def on_intro_finished_by_client():
    # Chỉ chuyển sang playing nếu đang ở intro (an toàn nếu TV hoặc Admin báo xong)
    changed = False
    with state_lock:
        if game_state["phase"] == "intro":
            game_state["phase"] = "playing"
            log_event("Bắt đầu trồng rừng — CÁC CON, HÀNH ĐỘNG!")
            changed = True
    if changed:
        broadcast_state()


if __name__ == "__main__":
    ensure_timer_thread()
    print("=" * 60)
    print("  HÀNH ĐỘNG BẢO VỆ MÔI TRƯỜNG (MULTIPLAYER 3D)")
    print("  Người chơi : http://localhost:5000/")
    print("  Màn chiếu  : http://localhost:5000/tv")
    print("  Admin WinUI: http://localhost:5000/admin")
    print("=" * 60)
    socketio.run(app, host="0.0.0.0", port=5000, debug=False, allow_unsafe_werkzeug=True)
