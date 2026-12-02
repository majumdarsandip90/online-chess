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

Object.values(sounds).forEach(sound => {
    if (sound) sound.volume = 0.7;
});

const board = document.querySelector(".chessboard");
const squares = Array.from(board.querySelectorAll("div"));

let selectedSquare = null;
let currentTurn = "white";
let hasMoved = new Array(64).fill(false); // Tracks pieces for castling

function playSound(soundName) {
    const sound = sounds[soundName];
    if (sound) {
        sound.currentTime = 0;
        sound.play().catch(error => console.log("Audio play failed:", error));
    }
}

function getPieceInfo(pieceChar) {
    if (!pieceChar) return null;
    const code = pieceChar.codePointAt(0);
    const map = {
        9812: { color: "white", type: "king" },
        9813: { color: "white", type: "queen" },
        9814: { color: "white", type: "rook" },
        9815: { color: "white", type: "bishop" },
        9816: { color: "white", type: "knight" },
        9817: { color: "white", type: "pawn" },
        9818: { color: "black", type: "king" },
        9819: { color: "black", type: "queen" },
        9820: { color: "black", type: "rook" },
        9821: { color: "black", type: "bishop" },
        9822: { color: "black", type: "knight" },
        9823: { color: "black", type: "pawn" }
    };
    return map[code] || null;
}

function getPieceColor(square) {
    const info = getPieceInfo(square.textContent.trim());
    return info ? info.color : null;
}

function getBoardState() {
    return squares.map(sq => sq.textContent.trim());
}

function clearSelection() {
    squares.forEach(square => {
        square.style.outline = "none";
        square.style.boxShadow = "none";
    });
}

function highlightValidMoves(fromIndex, boardState) {
    for (let i = 0; i < 64; i++) {
        if (isLegalMove(fromIndex, i, boardState)) {
            squares[i].style.boxShadow = "inset 0 0 12px 4px rgba(46, 204, 113, 0.85)";
        }
    }
}

function playMoveSound(targetSquare) {
    if (targetSquare.textContent.trim() !== "") {
        playSound("capture");
    } else {
        playSound("move");
    }
}


/*======================================================
    CHESS MOVEMENT & RULE VALIDATION ENGINE
======================================================*/
function isPathClear(from, to, boardState) {
    const fromRow = Math.floor(from / 8);
    const fromCol = from % 8;
    const toRow = Math.floor(to / 8);
    const toCol = to % 8;

    const rowStep = Math.sign(toRow - fromRow);
    const colStep = Math.sign(toCol - fromCol);

    let currRow = fromRow + rowStep;
    let currCol = fromCol + colStep;

    while (currRow !== toRow || currCol !== toCol) {
        if (boardState[currRow * 8 + currCol] !== "") {
            return false;
        }
        currRow += rowStep;
        currCol += colStep;
    }
    return true;
}

function isPseudoLegalMove(from, to, boardState, checkCastling = true) {
    if (from === to) return false;

    const piece = getPieceInfo(boardState[from]);
    if (!piece) return false;

    const target = getPieceInfo(boardState[to]);
    if (target && target.color === piece.color) return false; // Cannot capture own piece

    const fromRow = Math.floor(from / 8);
    const fromCol = from % 8;
    const toRow = Math.floor(to / 8);
    const toCol = to % 8;

    const rowDiff = toRow - fromRow;
    const colDiff = toCol - fromCol;
    const absRow = Math.abs(rowDiff);
    const absCol = Math.abs(colDiff);

    switch (piece.type) {
        case "pawn": {
            // White starts at row 1 (moves down: +1), Black starts at row 6 (moves up: -1)
            const direction = piece.color === "white" ? 1 : -1;
            const startRow = piece.color === "white" ? 1 : 6;

            // 1 step forward
            if (colDiff === 0 && rowDiff === direction && !target) {
                return true;
            }
            // 2 steps forward from starting rank
            if (colDiff === 0 && fromRow === startRow && rowDiff === 2 * direction && !target) {
                const intermediateSquare = (fromRow + direction) * 8 + fromCol;
                return boardState[intermediateSquare] === "";
            }
            // Diagonal capture
            if (absCol === 1 && rowDiff === direction && target && target.color !== piece.color) {
                return true;
            }
            return false;
        }

        case "rook":
            if (rowDiff !== 0 && colDiff !== 0) return false;
            return isPathClear(from, to, boardState);

        case "knight":
            return (absRow === 2 && absCol === 1) || (absRow === 1 && absCol === 2);

        case "bishop":
            if (absRow !== absCol) return false;
            return isPathClear(from, to, boardState);

        case "queen":
            if (rowDiff !== 0 && colDiff !== 0 && absRow !== absCol) return false;
            return isPathClear(from, to, boardState);

        case "king":
            if (absRow <= 1 && absCol <= 1) return true;

            // Castling (King on col 3 moves 2 squares left to col 1 or 2 squares right to col 5)
            if (checkCastling && rowDiff === 0 && absCol === 2 && !hasMoved[from]) {
                const rookCol = colDiff > 0 ? 7 : 0;
                const rookIndex = fromRow * 8 + rookCol;
                const rookPiece = getPieceInfo(boardState[rookIndex]);

                if (rookPiece && rookPiece.type === "rook" && rookPiece.color === piece.color && !hasMoved[rookIndex]) {
                    if (isPathClear(from, rookIndex, boardState)) {
                        const enemyColor = piece.color === "white" ? "black" : "white";
                        const stepCol = fromCol + Math.sign(colDiff);
                        // King cannot castle out of or through check
                        if (!isSquareAttacked(from, enemyColor, boardState) &&
                            !isSquareAttacked(fromRow * 8 + stepCol, enemyColor, boardState)) {
                            return true;
                        }
                    }
                }
            }
            return false;
    }
    return false;
}

function isSquareAttacked(targetIndex, attackerColor, boardState) {
    for (let i = 0; i < 64; i++) {
        const piece = getPieceInfo(boardState[i]);
        if (piece && piece.color === attackerColor) {
            if (isPseudoLegalMove(i, targetIndex, boardState, false)) {
                return true;
            }
        }
    }
    return false;
}

function isKingInCheck(color, boardState) {
    let kingIndex = -1;
    for (let i = 0; i < 64; i++) {
        const piece = getPieceInfo(boardState[i]);
        if (piece && piece.color === color && piece.type === "king") {
            kingIndex = i;
            break;
        }
    }
    if (kingIndex === -1) return false;
    const enemyColor = color === "white" ? "black" : "white";
    return isSquareAttacked(kingIndex, enemyColor, boardState);
}

function isLegalMove(from, to, boardState) {
    if (!isPseudoLegalMove(from, to, boardState, true)) return false;

    const piece = getPieceInfo(boardState[from]);
    const simulatedBoard = [...boardState];

    // Simulate move
    simulatedBoard[to] = simulatedBoard[from];
    simulatedBoard[from] = "";

    // Simulate rook movement during castling
    if (piece.type === "king" && Math.abs((to % 8) - (from % 8)) === 2) {
        const row = Math.floor(from / 8);
        if (to % 8 > from % 8) {
            simulatedBoard[row * 8 + 4] = simulatedBoard[row * 8 + 7];
            simulatedBoard[row * 8 + 7] = "";
        } else {
            simulatedBoard[row * 8 + 2] = simulatedBoard[row * 8 + 0];
            simulatedBoard[row * 8 + 0] = "";
        }
    }

    // Move is illegal if it leaves own king in check
    return !isKingInCheck(piece.color, simulatedBoard);
}

function hasAnyLegalMoves(color, boardState) {
    for (let from = 0; from < 64; from++) {
        const piece = getPieceInfo(boardState[from]);
        if (piece && piece.color === color) {
            for (let to = 0; to < 64; to++) {
                if (isLegalMove(from, to, boardState)) return true;
            }
        }
    }
    return false;
}

function applyMoveOnBoard(fromIndex, toIndex) {
    const fromSquare = squares[fromIndex];
    const toSquare = squares[toIndex];
    const movingPiece = getPieceInfo(fromSquare.textContent.trim());

    playMoveSound(toSquare);

    // Handle Castling Rook move
    if (movingPiece && movingPiece.type === "king" && Math.abs((toIndex % 8) - (fromIndex % 8)) === 2) {
        const row = Math.floor(fromIndex / 8);
        if (toIndex % 8 > fromIndex % 8) {
            squares[row * 8 + 4].textContent = squares[row * 8 + 7].textContent;
            squares[row * 8 + 7].textContent = "";
            hasMoved[row * 8 + 7] = true;
        } else {
            squares[row * 8 + 2].textContent = squares[row * 8 + 0].textContent;
            squares[row * 8 + 0].textContent = "";
            hasMoved[row * 8 + 0] = true;
        }
    }

    toSquare.textContent = fromSquare.textContent;
    fromSquare.textContent = "";

    hasMoved[fromIndex] = true;
    hasMoved[toIndex] = true;

    // Handle Pawn Promotion (auto-promotes to Queen on last rank)
    if (movingPiece && movingPiece.type === "pawn") {
        const destRow = Math.floor(toIndex / 8);
        if (movingPiece.color === "white" && destRow === 7) {
            toSquare.innerHTML = "&#9813;";
        } else if (movingPiece.color === "black" && destRow === 0) {
            toSquare.innerHTML = "&#9819;";
        }
    }
}

function checkGameStatus() {
    const boardState = getBoardState();
    const inCheck = isKingInCheck(currentTurn, boardState);
    const canMove = hasAnyLegalMoves(currentTurn, boardState);

    if (!canMove) {
        if (inCheck) {
            const winner = currentTurn === "white" ? "BLACK" : "WHITE";
            setTimeout(() => alert(`Checkmate! ${winner} wins!`), 100);
        } else {
            setTimeout(() => alert("Stalemate! The game is a draw."), 100);
        }
    } else if (inCheck) {
        console.log(`${currentTurn.toUpperCase()} is in CHECK!`);
    }
}


/*======================================================
    MAIN INTERACTION & NETWORK SYNCING
======================================================*/
squares.forEach((square, index) => {
    square.dataset.index = index;

    square.addEventListener("click", function () {
        if (currentTurn !== myColor) {
            console.log("Not your turn or color!");
            return;
        }

        const pieceColor = getPieceColor(this);

        // Select a piece
        if (selectedSquare === null) {
            if (pieceColor === currentTurn) {
                selectedSquare = this;
                this.style.outline = "3px solid red";
                highlightValidMoves(index, getBoardState());
            }
            return;
        }

        // Deselect if clicking the same square
        if (selectedSquare === this) {
            selectedSquare = null;
            clearSelection();
            return;
        }

        // Switch selection if clicking another piece of your own color
        if (pieceColor === currentTurn) {
            clearSelection();
            selectedSquare = this;
            this.style.outline = "3px solid red";
            highlightValidMoves(index, getBoardState());
            return;
        }

        // Validate move against chess rules
        const fromIndex = parseInt(selectedSquare.dataset.index);
        const toIndex = parseInt(this.dataset.index);

        if (!isLegalMove(fromIndex, toIndex, getBoardState())) {
            console.log("Illegal chess move!");
            return;
        }

        // Execute legal move locally
        applyMoveOnBoard(fromIndex, toIndex);

        clearSelection();
        selectedSquare = null;
        currentTurn = currentTurn === "white" ? "black" : "white";
        checkGameStatus();

        // Broadcast move to opponent
        socket.emit('make-move', { from: fromIndex, to: toIndex });
    });
});

// Listen for opponent's move
socket.on('opponents-move', (data) => {
    applyMoveOnBoard(data.from, data.to);

    clearSelection();
    selectedSquare = null;
    currentTurn = currentTurn === "white" ? "black" : "white";
    checkGameStatus();
});