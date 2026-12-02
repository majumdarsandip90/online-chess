const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Serve all static files from the 'public' folder
app.use(express.static(path.join(__dirname, 'public')));

let playersCount = 0;

io.on('connection', (socket) => {
    if (playersCount >= 2) {
        socket.emit('room-full');
        socket.disconnect();
        return;
    }

    playersCount++;
    const playerColor = playersCount === 1 ? 'white' : 'black';
    socket.emit('player-role', playerColor);
    console.log(`Player connected: ${socket.id} as ${playerColor}`);

    socket.on('make-move', (moveData) => {
        socket.broadcast.emit('opponents-move', moveData);
    });

    socket.on('disconnect', () => {
        playersCount = Math.max(0, playersCount - 1);
        console.log(`Player disconnected: ${socket.id}`);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Chess server running at http://localhost:${PORT}`);
});