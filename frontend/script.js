
/* CONNECT THE DOTS — multiplayer client */

const API = "";

const screens = [
  "homeScreen",
  "createScreen",
  "joinScreen",
  "waitingScreen",
  "gameScreen",
  "completeScreen"
];

const state = {
  code: "",
  token: "",
  role: "",
  name: "",
  room: null,
  selected: "",
  socket: null,
  imageUrl: "",
  questionCount: 3,
  busy: false
};

const $ = (id) => document.getElementById(id);

function showScreen(id) {
  screens.forEach((screen) => {
    $(screen).classList.toggle("active", screen === id);
  });

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function goHome() {
  showScreen("homeScreen");
}

window.goHome = goHome;

function setMessage(id, message, error = false) {
  const el = $(id);
  el.textContent = message || "";
  el.style.color = error ? "#ff9aab" : "";
}

async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(state.token ? {
        "X-Player-Token": state.token
      } : {})
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Something went wrong. Please try again.");
  }

  return data;
}

// RANDOMLY SHUFFLE ANSWER OPTIONS
function shuffleOptions(options) {
  const shuffled = [...options];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));

    [shuffled[i], shuffled[j]] = [
      shuffled[j],
      shuffled[i]
    ];
  }

  return shuffled;
}

// SOCKET CONNECTION
function connectSocket() {
  if (state.socket) {
    state.socket.disconnect();
  }

  state.socket = io();

  state.socket.on("connect", () => {
    state.socket.emit("join_game_room", {
      code: state.code,
      token: state.token
    });
  });

  state.socket.on("room_update", (room) => {
    state.room = room;
    updateLobby(room);

    if (room.status === "playing") {
      showScreen("gameScreen");

      if (state.role === "guest") {
        loadGuestQuestion(room);
      } else {
        showHostWaiting(room);
      }
    }

    if (room.status === "completed") {
      showResults(room);
    }
  });

  state.socket.on("guess_result", (result) => {
    if (state.role === "guest") {
      setMessage(
        "guessFeedback",
        result.correct
          ? "✓ Correct! A part of the picture is revealed."
          : `Not quite! The correct answer was: ${result.correct_answer}`,
        !result.correct
      );

      updateProgress(result.score, result.total);

      setTimeout(() => {
        if (result.finished) {
          showResults(result.room);
        } else {
          loadGuestQuestion(result.room);
        }
      }, 1100);

    } else {
      updateProgress(result.score, result.total);

      if (result.finished) {
        showResults(result.room);
      } else {
        setMessage(
          "guessFeedback",
          result.correct
            ? `${state.room.guest} connected a dot!`
            : `${state.room.guest} made a guess. Keep going!`
        );
      }
    }
  });

  state.socket.on("connect_error", () => {
    setMessage(
      "guessFeedback",
      "Live connection interrupted. Reconnecting…",
      true
    );
  });
}

// QUESTION EDITOR
function buildQuestionEditor() {
  const count = Number(
    $("difficulty").value === "easy"
      ? 3
      : $("difficulty").value === "medium"
      ? 5
      : 7
  );

  state.questionCount = count;

  const editor = $("questionEditor");

  editor.innerHTML =
    "<h3 class='editor-heading'>YOUR QUESTIONS</h3>";

  for (let i = 0; i < count; i++) {
    const card = document.createElement("div");

    card.className = "question-editor-card";

    card.innerHTML = `
      <strong>QUESTION ${String(i + 1).padStart(2, "0")}</strong>

      <label>QUESTION</label>
      <input
        class="host-question"
        maxlength="140"
        placeholder="e.g. What is my favourite food?"
      >

      <label>CORRECT ANSWER</label>
      <input
        class="host-answer"
        maxlength="80"
        placeholder="Enter the correct answer"
      >

      <label>OTHER OPTIONS (comma separated)</label>
      <input
        class="host-distractors"
        maxlength="180"
        placeholder="Option 2, Option 3, Option 4"
      >
    `;

    editor.appendChild(card);
  }
}

$("difficulty").addEventListener("change", buildQuestionEditor);

buildQuestionEditor();

// HOME BUTTONS
$("createBtn").addEventListener("click", () => {
  showScreen("createScreen");
});

$("joinBtn").addEventListener("click", () => {
  showScreen("joinScreen");
});

// CREATE ROOM
$("generateBtn").addEventListener("click", async () => {
  const name = $("playerName").value.trim();
  const file = $("hiddenImage").files[0];

  setMessage("createError", "");

  if (!name) {
    return setMessage("createError", "Please enter your name.", true);
  }

  if (!file) {
    return setMessage("createError", "Please choose a hidden picture.", true);
  }

  const questions = [...document.querySelectorAll(".question-editor-card")]
    .map((card) => {
      const question = card.querySelector(".host-question").value.trim();

      const answer = card.querySelector(".host-answer").value.trim();

      const wrongOptions = card
        .querySelector(".host-distractors")
        .value
        .split(",")
        .map(v => v.trim())
        .filter(Boolean);

      // Add correct answer and wrong options
      const options = shuffleOptions([
        answer,
        ...wrongOptions
      ]);

      return {
        question,
        answer,
        options
      };
    });

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];

    if (!q.question || !q.answer) {
      return setMessage(
        "createError",
        `Complete the question and correct answer for Question ${i + 1}.`,
        true
      );
    }

    if (
      q.options.length !== 4 ||
      new Set(q.options.map(x => x.toLowerCase())).size !== 4
    ) {
      return setMessage(
        "createError",
        `Question ${i + 1} needs exactly three different wrong options, separated by commas.`,
        true
      );
    }
  }

  const form = new FormData();

  form.append("host_name", name);
  form.append("questions", JSON.stringify(questions));
  form.append("image", file);

  const btn = $("generateBtn");
  btn.disabled = true;

  try {
    const result = await api("/api/create-room", {
      method: "POST",
      body: form
    });

    state.code = result.code;
    state.token = result.token;
    state.role = "host";
    state.name = name;

    $("displayRoomCode").textContent = state.code;
    $("hostName").textContent = name;
    $("guestName").textContent = "Waiting...";
    $("guestStatus").textContent = "● NOT CONNECTED";

    $("startGameBtn").disabled = true;
    $("startGameBtn").textContent = "Waiting for player 2…";

    connectSocket();

    showScreen("waitingScreen");

  } catch (error) {
    setMessage("createError", error.message, true);

  } finally {
    btn.disabled = false;
  }
});

// COPY ROOM CODE
$("copyBtn").addEventListener("click", async function () {
  try {
    await navigator.clipboard.writeText(state.code);
    this.textContent = "✓ COPIED!";
  } catch {
    alert(`Room code: ${state.code}`);
  }
});

// JOIN ROOM
$("joinGameBtn").addEventListener("click", async () => {
  const code = $("roomInput").value.trim().toUpperCase();
  const name = $("joinName").value.trim();

  setMessage("joinResult", "");

  if (!code || !name) {
    return setMessage(
      "joinResult",
      "Enter your name and room code.",
      true
    );
  }

  try {
    const result = await api("/api/join-room", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        code,
        guest_name: name
      })
    });

    state.code = code;
    state.token = result.token;
    state.role = "guest";
    state.name = name;
    state.room = result.room;

    connectSocket();

    $("displayRoomCode").textContent = code;

    updateLobby(result.room);

    showScreen("waitingScreen");

  } catch (error) {
    setMessage("joinResult", error.message, true);
  }
});

// UPDATE LOBBY
function updateLobby(room) {
  $("hostName").textContent = room.host;
  $("guestName").textContent = room.guest || "Waiting...";

  $("guestStatus").textContent = room.guest
    ? "● CONNECTED"
    : "● NOT CONNECTED";

  if (state.role === "host") {
    $("startGameBtn").disabled =
      !room.guest || room.status !== "waiting";

    $("startGameBtn").textContent = room.guest
      ? "Start Game ↗"
      : "Waiting for player 2…";
  }
}

// START GAME
$("startGameBtn").addEventListener("click", async () => {
  if (state.role !== "host") return;

  try {
    await api(`/api/start-game/${state.code}`, {
      method: "POST"
    });

  } catch (error) {
    alert(error.message);
  }
});

// HOST WAITING SCREEN
function showHostWaiting(room) {
  $("questionNumber").textContent = "PLAYER TWO IS PLAYING";

  $("roundLabel").textContent =
    `ROUND ${room.current_question.number} / ${room.total_questions}`;

  $("questionText").textContent =
    "Your partner is guessing your answer…";

  $("answerOptions").innerHTML = "";

  $("submitGuess").style.display = "none";

  setMessage(
    "guessFeedback",
    "Wait for your partner to make a guess."
  );

  if (room.image_url) {
    setupRevealImage(room.image_url);
  }

  updateProgress(room.score, room.total_questions);
}

// GUEST QUESTION SCREEN
function loadGuestQuestion(room) {
  if (!room.current_question) return;

  $("submitGuess").style.display = "block";
  $("submitGuess").disabled = false;
  $("submitGuess").textContent = "Lock My Answer ↗";

  $("questionNumber").textContent =
    `QUESTION ${String(room.current_question.number).padStart(2, "0")}`;

  $("roundLabel").textContent =
    `ROUND ${String(room.current_question.number).padStart(2, "0")} / ${room.total_questions}`;

  $("questionText").textContent =
    room.current_question.question;

  setMessage("guessFeedback", "");

  state.selected = "";

  const container = $("answerOptions");

  container.innerHTML = "";

  room.current_question.options.forEach((option, index) => {
    const button = document.createElement("button");

    button.className = "answer-btn";

    button.textContent =
      `${String.fromCharCode(65 + index)}  ${option}`;

    button.addEventListener("click", () => {
      state.selected = option;

      container.querySelectorAll("button").forEach((b) => {
        b.classList.remove("selected");
      });

      button.classList.add("selected");
    });

    container.appendChild(button);
  });

  if (room.image_url) {
    setupRevealImage(room.image_url);
  }

  updateProgress(room.score, room.total_questions);
}

// SUBMIT GUESS
$("submitGuess").addEventListener("click", async () => {
  if (!state.selected || state.busy) {
    return setMessage(
      "guessFeedback",
      "Select an option first.",
      true
    );
  }

  state.busy = true;
  $("submitGuess").disabled = true;

  try {
    await api(`/api/submit-guess/${state.code}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        guess: state.selected
      })
    });

  } catch (error) {
    setMessage("guessFeedback", error.message, true);
    $("submitGuess").disabled = false;

  } finally {
    state.busy = false;
  }
});

// IMAGE REVEAL
function setupRevealImage(url) {
  const image = $("hiddenPicture");

  if (image.dataset.url === url) return;

  image.dataset.url = url;
  image.src = url;

  const tiles = $("revealTiles");

  tiles.innerHTML = "";

  for (let i = 0; i < 25; i++) {
    const tile = document.createElement("span");

    tile.className = "reveal-tile";

    tiles.appendChild(tile);
  }

  $("puzzleOverlay").style.display = "flex";
}

// UPDATE PROGRESS
function updateProgress(score, total) {
  const pct = Math.round((score / total) * 100);

  $("progressFill").style.width = `${pct}%`;

  $("progressPercentage").textContent = `${pct}%`;

  $("progressText").textContent =
    `${score} / ${total} correct guesses`;

  const tiles = [
    ...document.querySelectorAll(".reveal-tile")
  ];

  const reveal = Math.floor(
    (score / total) * tiles.length
  );

  tiles.forEach((tile, i) => {
    tile.classList.toggle("revealed", i < reveal);
  });

  if (score >= total) {
    $("puzzleOverlay").style.display = "none";
  }
}

// RESULTS
function showResults(room) {
  if (room.image_url) {
    $("hiddenPicture").src = room.image_url;
    $("revealTiles").innerHTML = "";
    $("puzzleOverlay").style.display = "none";
  }

  $("finalCorrect").textContent =
    `${room.score} / ${room.total_questions}`;

  const title = document.querySelector(".complete-screen h2");

  const desc = document.querySelector(
    ".complete-screen .section-description"
  );

  if (room.score === room.total_questions) {
    title.innerHTML = "You connected <span>every dot!</span>";

    desc.textContent =
      "Every answer was correct. The hidden picture is completely revealed.";

  } else {
    title.innerHTML = "A connection is <span>taking shape.</span>";

    desc.textContent =
      "The game is complete. You can see how many dots you connected.";
  }

  showScreen("completeScreen");
}

// PLAY AGAIN
$("playAgainBtn").addEventListener("click", () => {
  if (state.role === "host") {
    alert("Create a new room to play again.");
    goHome();

  } else {
    alert("Ask the host to create a new room.");
    goHome();
  }
});

// INITIAL SCREEN
showScreen("homeScreen");
