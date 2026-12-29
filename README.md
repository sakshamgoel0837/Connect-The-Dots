# Connect The Dots

A two-player personal guessing game built with HTML, CSS, JavaScript, Flask, SQLite and Flask-SocketIO. The host creates personal questions and uploads a hidden picture. The guest joins with a room code and guesses the answers; correct answers progressively reveal the picture.

## Requirements
- Python 3.10+
- pip

## Run locally
1. Open a terminal in the project root.
2. Create and activate a virtual environment:
   - Windows: `py -m venv .venv` then `.venv\Scripts\activate`
   - macOS/Linux: `python3 -m venv .venv` then `source .venv/bin/activate`
3. Install dependencies: `pip install -r backend/requirements.txt`
4. Start the server: `python backend/app.py`
5. Open `http://127.0.0.1:5000`.

For two devices on the same Wi-Fi, run the server on a computer reachable on the local network and open `http://YOUR-COMPUTER-LAN-IP:5000` on the second device. Both devices must use the same server address. Internet deployment needs HTTPS, a production server, persistent storage and a configured SECRET_KEY.

## Notes
- Difficulty selects 3, 5 or 7 custom questions.
- Each question has one correct answer and three wrong options.
- Image uploads are limited to 8 MB and PNG/JPG/WEBP.
- This is a student-project MVP, not a production-secure service.
