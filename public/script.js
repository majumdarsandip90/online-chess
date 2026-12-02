/*======================================================
    SOCKET.IO CONNECTION & ROLE SETUP
======================================================*/
const socket = io();

let myColor = null; // Assigned by server ("white" or "black")

socket.on('player-role', (color) => {
    myColor = color;
    console.log(`You are playing as: ${myColor}`);
    document.title = `Chess - Playing as ${myColor.toUpperCase()}`;
});

socket.on('room-full', () => {
    alert("The game room is full! Two players are already connected.");
});


/*======================================================
    CHESS SOUND EFFECTS & DOM INITIALIZATION
======================================================*/
const sounds = {
    move: document.getElementById("moveSound"),
    capture: document.getElementById("captureSound")
};

// Set sound volume safely
Object.values(sounds).forEach(sound => {
    if (sound) sound.volume = 0.7;
});

const board = document.querySelector(".chessboard");
const squares = Array.from(board.querySelectorAll("div"));

let selectedSquare = null;
let currentTurn = "white";

function playSound(soundName) {
    const sound = sounds[soundName];
    if (sound) {
        sound.currentTime = 0;
        sound.play().catch(error => console.log("Audio play failed:", error));
    }
}

function getPieceColor(square) {
    const piece = square.textContent.trim();
    if (!piece) return null;
    const code = piece.codePointAt(0);
    // White pieces range
    if (code >= 9812 && code <= 9817) return "white";
    // Black pieces range
    if (code >= 9818 && code <= 9823) return "black";
    return null;
}

function showTurn() {
    console.log("Current turn:", currentTurn);
}

function clearSelection() {
    squares.forEach(square => {
        square.style.outline = "none";
    });
}

function playMoveSound(targetSquare) {
    if (targetSquare.textContent.trim() !== "") {
        playSound("capture");
    } else {
        playSound("move");
    }
}


/*======================================================
    MAIN INTERACTION & NETWORK SYNCING
======================================================*/
squares.forEach((square, index) => {
    square.dataset.index = index;

    square.addEventListener("click", function () {
        // Enforce turn and color check
        if (currentTurn !== myColor) {
            console.log("Not your turn or color!");
            return;
        }

        const pieceColor = getPieceColor(this);

        if (selectedSquare === null) {
            if (pieceColor === currentTurn) {
                selectedSquare = this;
                this.style.outline = "3px solid red";
            }
            return;
        }

        if (selectedSquare === this) {
            selectedSquare = null;
            clearSelection();
            return;
        }

        if (pieceColor === currentTurn) {
            clearSelection();
            selectedSquare = this;
            this.style.outline = "3px solid red";
            return;
        }

        // --- EXECUTE MOVE LOCALLY ---
        const fromIndex = parseInt(selectedSquare.dataset.index);
        const toIndex = parseInt(this.dataset.index);

        playMoveSound(this);
        this.textContent = selectedSquare.textContent;
        selectedSquare.textContent = "";

        clearSelection();
        selectedSquare = null;
        currentTurn = currentTurn === "white" ? "black" : "white";
        showTurn();

        // --- BROADCAST MOVE TO OPPONENT ---
        socket.emit('make-move', { from: fromIndex, to: toIndex });
    });
});

// Listen for opponent's move
socket.on('opponents-move', (data) => {
    const fromSquare = squares[data.from];
    const toSquare = squares[data.to];

    playMoveSound(toSquare);
    toSquare.textContent = fromSquare.textContent;
    fromSquare.textContent = "";

    clearSelection();
    selectedSquare = null;
    currentTurn = currentTurn === "white" ? "black" : "white";
    showTurn();
});

showTurn();