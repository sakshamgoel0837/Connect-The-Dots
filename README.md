# Connect The Dots 🎯

A two-player multiplayer guessing game where personal questions bring friends closer and every correct answer reveals a hidden picture.

## 🌐 Live Demo

[Play Connect The Dots](https://connecting-the-dots-ywxw.onrender.com/)

## 🎮 About the Project

Connect The Dots is a browser-based multiplayer game designed for two players.

The host creates personal questions, sets the correct answers, and uploads a hidden picture. The second player joins using a unique room code and tries to guess the answers.

With every correct guess, a part of the hidden picture is revealed!

## ✨ Features

- Two-player multiplayer gameplay
- Create and join rooms using unique room codes
- Custom personal questions and answer options
- Randomized multiple-choice options
- Three difficulty levels: Easy, Medium and Hard
- Hidden picture reveal system
- Live multiplayer updates
- Score tracking and results screen

## 🛠️ Technologies Used

**Frontend**
- HTML
- CSS
- JavaScript

**Backend**
- Python
- Flask
- Flask-SocketIO
- SQLite

## 🚀 Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/sakshamgoel0837/Connecting-The-Dots.git
```

### 2. Open the project folder

```bash
cd Connecting-The-Dots
```

### 3. Create a virtual environment

```bash
python -m venv .venv
```

### 4. Activate the virtual environment

Windows PowerShell:

```powershell
.venv\Scripts\Activate.ps1
```

### 5. Install dependencies

```bash
pip install -r backend/requirements.txt
```

### 6. Run the application

```bash
python backend/app.py
```

### 7. Open the game

Visit:

http://127.0.0.1:5000

## 🎯 How to Play

1. One player creates a room.
2. The host enters personal questions and correct answers.
3. The host uploads a hidden picture.
4. The second player joins using the room code.
5. The guest answers the multiple-choice questions.
6. Correct answers progressively reveal the hidden picture.
7. Both players can see the game progress.

## 👨‍💻 Developer

**Saksham Goel**

GitHub: [@sakshamgoel0837](https://github.com/sakshamgoel0837)

---

*Built as a multiplayer web development project.*
## 📸 Screenshots

### Home Screen
![Home Screen](home.png)

### Create Room
![Create Room](create-room.png)

### Gameplay
![Gameplay](gameplay.png)

### Results
![Results](results.png)
