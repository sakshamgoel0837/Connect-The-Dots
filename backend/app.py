import json
import os
import secrets
import sqlite3
import string
from pathlib import Path
from werkzeug.utils import secure_filename
from flask import Flask, jsonify, request, send_from_directory, url_for
from flask_socketio import SocketIO, join_room as socket_join_room

BASE_DIR = Path(__file__).resolve().parent
PROJECT_DIR = BASE_DIR.parent
FRONTEND_DIR = PROJECT_DIR / "frontend"
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)
DATABASE = BASE_DIR / "connect_dots_v2.db"
ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}
app = Flask(__name__, static_folder=str(FRONTEND_DIR), static_url_path="")
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", secrets.token_hex(32))
app.config["MAX_CONTENT_LENGTH"] = 8 * 1024 * 1024
socketio = SocketIO(app, cors_allowed_origins="*")


def db_conn():
    conn = sqlite3.connect(DATABASE, timeout=10)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with db_conn() as db:
        db.execute("""CREATE TABLE IF NOT EXISTS rooms (
            code TEXT PRIMARY KEY, host TEXT NOT NULL, guest TEXT,
            host_token TEXT NOT NULL, guest_token TEXT,
            questions TEXT NOT NULL, image_name TEXT NOT NULL,
            current_question INTEGER NOT NULL DEFAULT 0,
            score INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'waiting'
        )""")

init_db()


def get_room(code):
    with db_conn() as db:
        return db.execute("SELECT * FROM rooms WHERE code=?", (str(code).upper(),)).fetchone()


def player_role(room, token):
    if not token:
        return None
    if secrets.compare_digest(token, room["host_token"]):
        return "host"
    guest_token = room["guest_token"]
    if guest_token and secrets.compare_digest(token, guest_token):
        return "guest"
    return None


def require_room_and_role(code):
    room = get_room(code)
    if not room:
        return None, None, (jsonify(error="Room not found"), 404)
    role = player_role(room, request.headers.get("X-Player-Token"))
    if not role:
        return room, None, (jsonify(error="You are not authorised for this room"), 403)
    return room, role, None


def image_url(room):
    return url_for("uploaded_image", filename=room["image_name"])


def public_room(room, role=None):
    questions = json.loads(room["questions"])
    idx = room["current_question"]
    current = None
    if idx < len(questions) and room["status"] == "playing":
        q = questions[idx]
        current = {"question": q["question"], "number": idx + 1, "total": len(questions)}
        if role == "guest":
            current["options"] = q["options"]
    return {"code": room["code"], "host": room["host"], "guest": room["guest"],
            "status": room["status"], "score": room["score"],
            "current_question": current, "total_questions": len(questions),
            "image_url": image_url(room) if room["status"] in ("playing", "completed") else None}


def broadcast_room(code):
    room = get_room(code)
    if room:
        socketio.emit("room_update", public_room(room, "guest"), to=code)


@app.route("/")
def home():
    return send_from_directory(FRONTEND_DIR, "index.html")

@app.route("/uploads/<path:filename>")
def uploaded_image(filename):
    return send_from_directory(UPLOAD_DIR, filename)

@app.get("/api/health")
def health():
    return jsonify(success=True, message="Connect The Dots backend is running")

@app.post("/api/create-room")
def create_room():
    host = request.form.get("host_name", "").strip()[:20]
    try:
        questions = json.loads(request.form.get("questions", "[]"))
    except json.JSONDecodeError:
        return jsonify(error="Questions data is invalid"), 400
    image = request.files.get("image")
    if not host:
        return jsonify(error="Host name is required"), 400
    if not isinstance(questions, list) or len(questions) not in (3, 5, 7):
        return jsonify(error="Choose a difficulty with 3, 5 or 7 questions"), 400
    for item in questions:
        if not isinstance(item, dict) or not str(item.get("question", "")).strip() or not str(item.get("answer", "")).strip():
            return jsonify(error="Every question needs a question and correct answer"), 400
        options = item.get("options")
        if not isinstance(options, list) or len(options) != 4 or len({str(x).strip().casefold() for x in options}) != 4:
            return jsonify(error="Each question must have four different answer options"), 400
        if str(item["answer"]).strip().casefold() not in {str(x).strip().casefold() for x in options}:
            return jsonify(error="Correct answer must be one of the four options"), 400
    if not image or not image.filename:
        return jsonify(error="Please upload a hidden picture"), 400
    ext = image.filename.rsplit(".", 1)[-1].lower() if "." in image.filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        return jsonify(error="Use a PNG, JPG or WEBP image"), 400
    code = "".join(secrets.choice(string.ascii_uppercase + string.digits) for _ in range(6))
    while get_room(code):
        code = "".join(secrets.choice(string.ascii_uppercase + string.digits) for _ in range(6))
    image_name = f"{code}_{secrets.token_hex(5)}.{ext}"
    image.save(UPLOAD_DIR / secure_filename(image_name))
    host_token = secrets.token_urlsafe(32)
    with db_conn() as db:
        db.execute("INSERT INTO rooms(code,host,host_token,questions,image_name) VALUES(?,?,?,?,?)",
                   (code, host, host_token, json.dumps(questions), image_name))
    return jsonify(success=True, code=code, token=host_token, message="Room created")

@app.post("/api/join-room")
def join_room():
    data = request.get_json(silent=True) or {}
    code = str(data.get("code", "")).strip().upper()
    guest = str(data.get("guest_name", "")).strip()[:20]
    if not code or not guest:
        return jsonify(error="Room code and name are required"), 400
    room = get_room(code)
    if not room:
        return jsonify(error="Room not found. Check the code."), 404
    if room["guest"] or room["status"] != "waiting":
        return jsonify(error="This room is already full or the game has started"), 409
    token = secrets.token_urlsafe(32)
    with db_conn() as db:
        db.execute("UPDATE rooms SET guest=?, guest_token=? WHERE code=? AND guest IS NULL", (guest, token, code))
    room = get_room(code)
    broadcast_room(code)
    return jsonify(success=True, token=token, room=public_room(room, "guest"))

@app.get("/api/room/<code>")
def room_details(code):
    room, role, error = require_room_and_role(code)
    if error: return error
    return jsonify(public_room(room, role))

@app.post("/api/start-game/<code>")
def start_game(code):
    room, role, error = require_room_and_role(code)
    if error: return error
    if role != "host": return jsonify(error="Only the host can start the game"), 403
    if not room["guest"]: return jsonify(error="Waiting for the second player"), 400
    if room["status"] != "waiting": return jsonify(error="Game has already started"), 409
    with db_conn() as db: db.execute("UPDATE rooms SET status='playing' WHERE code=?", (code.upper(),))
    broadcast_room(code.upper())
    return jsonify(success=True)

@app.post("/api/submit-guess/<code>")
def submit_guess(code):
    room, role, error = require_room_and_role(code)
    if error: return error
    if role != "guest": return jsonify(error="Only the guest can submit guesses"), 403
    if room["status"] != "playing": return jsonify(error="Game is not active"), 400
    data = request.get_json(silent=True) or {}
    guess = str(data.get("guess", "")).strip()
    if not guess: return jsonify(error="Select an answer"), 400
    questions = json.loads(room["questions"]); idx = room["current_question"]
    if idx >= len(questions): return jsonify(error="Game is complete"), 409
    correct_answer = str(questions[idx]["answer"]).strip()
    correct = secrets.compare_digest(guess.casefold(), correct_answer.casefold())
    score = room["score"] + int(correct); next_idx = idx + 1
    finished = next_idx >= len(questions)
    status = "completed" if finished else "playing"
    with db_conn() as db:
        db.execute("UPDATE rooms SET current_question=?, score=?, status=? WHERE code=? AND current_question=?",
                   (next_idx, score, status, code.upper(), idx))
    updated = get_room(code)
    result = {"correct": correct, "correct_answer": correct_answer, "score": score,
              "total": len(questions), "finished": finished, "room": public_room(updated, "guest")}
    socketio.emit("guess_result", result, to=code.upper())
    return jsonify(success=True, **result)

@socketio.on("join_game_room")
def handle_socket_join(data):
    code = str((data or {}).get("code", "")).strip().upper()
    token = str((data or {}).get("token", ""))
    room = get_room(code)
    if room and player_role(room, token):
        socket_join_room(code)
        socketio.emit("room_update", public_room(room, player_role(room, token)), to=request.sid)

@app.errorhandler(413)
def too_large(_error):
    return jsonify(error="Image is too large. Maximum size is 8 MB."), 413

if __name__ == "__main__":
    print("Connect The Dots: http://127.0.0.1:5000")
    socketio.run(app, host="0.0.0.0", port=5000, debug=False, allow_unsafe_werkzeug=True)
