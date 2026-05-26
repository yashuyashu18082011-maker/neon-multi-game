const http = require('http');
const fs = require('fs');
const path = require('path');
const { Server } = require("socket.io");

let transactions = {};

const server = http.createServer((req, res) => {
    // Basic CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    
    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        return res.end();
    }

    // 1. Client submits a payment claim
    if (req.url === '/api/pay' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk.toString());
        req.on('end', () => {
            let data = JSON.parse(body);
            transactions[data.txnId] = {
                txnId: data.txnId,
                amount: data.amount,
                nickname: data.nickname,
                status: 'pending',
                time: Date.now()
            };
            console.log(`[API] New payment claim received from ${data.nickname} for ${data.amount} Credits.`);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true }));
        });
        return;
    }

    // 2. Client checks if payment was approved
    if (req.url.startsWith('/api/status') && req.method === 'GET') {
        const url = new URL(req.url, `http://${req.headers.host}`);
        const txnId = url.searchParams.get('txnId');
        let txn = transactions[txnId];
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: txn ? txn.status : 'not_found' }));
        return;
    }

    // 3. Admin gets all transactions
    if (req.url === '/api/transactions' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(Object.values(transactions).sort((a,b) => b.time - a.time)));
        return;
    }

    // 4. Admin Approves
    if (req.url === '/api/approve' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk.toString());
        req.on('end', () => {
            let data = JSON.parse(body);
            if(transactions[data.txnId]) {
                transactions[data.txnId].status = 'approved';
                console.log(`[API] Approved payment ${data.txnId}`);
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true }));
        });
        return;
    }

    // 5. Admin Rejects
    if (req.url === '/api/reject' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk.toString());
        req.on('end', () => {
            let data = JSON.parse(body);
            if(transactions[data.txnId]) {
                transactions[data.txnId].status = 'rejected';
                console.log(`[API] Rejected payment ${data.txnId}`);
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true }));
        });
        return;
    }

    // 6. Serve static files (index.html, admin.html)
    let filePath = '.' + req.url;
    if (filePath === './') filePath = './index.html';
    
    let extname = path.extname(filePath);
    let contentType = 'text/html';
    if (extname === '.js') contentType = 'text/javascript';
    else if (extname === '.css') contentType = 'text/css';
    else if (extname === '.json') contentType = 'application/json';
    
    fs.readFile(filePath, (error, content) => {
        if (error) {
            res.writeHead(404);
            res.end('File not found');
        } else {
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content, 'utf-8');
        }
    });
});

const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Multi-Game Configuration
const gameConfigs = {
    chess: { minPlayers: 2, maxPlayers: 2, evenOnly: true },
    ludo: { minPlayers: 2, maxPlayers: 4, evenOnly: false },
    carrom: { minPlayers: 2, maxPlayers: 4, evenOnly: true }
};

let lobbies = {
    chess: {},  // socketId -> { id, name, phone, color }
    ludo: {},
    carrom: {}
};

let activeMatches = {}; // matchId -> { matchId, gameType, players, turn, state }
let playerMatches = {}; // socketId -> matchId

let timers = {
    chess: null,
    ludo: null,
    carrom: null
};

let countSeconds = {
    chess: 5,
    ludo: 5,
    carrom: 5
};

function broadcastLobbyStatus(gameType) {
    let lobbyPlayers = Object.values(lobbies[gameType]).map(p => ({ name: p.name, color: p.color }));
    let count = lobbyPlayers.length;
    let config = gameConfigs[gameType];
    
    let statusText = "";
    let countdownVal = null;
    
    if (count < config.minPlayers) {
        statusText = `Waiting for more players... (${count}/${config.minPlayers})`;
    } else {
        if (config.evenOnly && count % 2 !== 0) {
            statusText = `Waiting for 1 more player to make even teams... (${count} in queue)`;
        } else {
            statusText = `Match starting in ${countSeconds[gameType]}s... (${count} players)`;
            countdownVal = countSeconds[gameType];
        }
    }
    
    // Emit only to players queueing for this specific game
    for (let id in lobbies[gameType]) {
        io.to(id).emit('lobby_status', {
            gameType: gameType,
            count: count,
            players: lobbyPlayers,
            statusText: statusText,
            countdown: countdownVal
        });
    }
}

function updateMatchmaking(gameType) {
    let count = Object.keys(lobbies[gameType]).length;
    let config = gameConfigs[gameType];
    
    if (count >= config.maxPlayers) {
        startMatch(gameType);
        return;
    }
    
    if (count < config.minPlayers || (config.evenOnly && count % 2 !== 0)) {
        if (timers[gameType]) {
            clearInterval(timers[gameType]);
            timers[gameType] = null;
        }
        countSeconds[gameType] = 5;
        broadcastLobbyStatus(gameType);
        return;
    }
    
    if (!timers[gameType]) {
        countSeconds[gameType] = 5;
        timers[gameType] = setInterval(() => {
            countSeconds[gameType]--;
            if (countSeconds[gameType] <= 0) {
                clearInterval(timers[gameType]);
                timers[gameType] = null;
                
                let currentCount = Object.keys(lobbies[gameType]).length;
                let evenCheck = !config.evenOnly || (currentCount % 2 === 0);
                if (currentCount >= config.minPlayers && evenCheck) {
                    startMatch(gameType);
                } else {
                    updateMatchmaking(gameType);
                }
            } else {
                broadcastLobbyStatus(gameType);
            }
        }, 1000);
    }
    
    broadcastLobbyStatus(gameType);
}

function startMatch(gameType) {
    if (timers[gameType]) {
        clearInterval(timers[gameType]);
        timers[gameType] = null;
    }
    countSeconds[gameType] = 5;
    
    let lobbyIds = Object.keys(lobbies[gameType]);
    let count = lobbyIds.length;
    let config = gameConfigs[gameType];
    
    if (count < config.minPlayers || (config.evenOnly && count % 2 !== 0)) {
        updateMatchmaking(gameType);
        return;
    }
    
    const matchId = Math.random().toString(36).substring(2, 11);
    console.log(`[MATCH] Starting ${gameType.toUpperCase()} match ${matchId} with ${count} players!`);
    
    let players = {};
    let turnList = [];
    
    // Assign game-specific roles / colors
    lobbyIds.forEach((id, idx) => {
        let lobbyPlayer = lobbies[gameType][id];
        let role = "";
        
        if (gameType === 'chess') {
            role = idx === 0 ? 'white' : 'black';
        } else if (gameType === 'ludo') {
            const ludoColors = ['red', 'green', 'yellow', 'blue'];
            role = ludoColors[idx];
        } else if (gameType === 'carrom') {
            role = idx % 2 === 0 ? 'white' : 'black';
        }
        
        players[id] = {
            id: id,
            name: lobbyPlayer.name,
            phone: lobbyPlayer.phone,
            color: lobbyPlayer.color,
            role: role,
            score: 0
        };
        
        turnList.push(id);
        playerMatches[id] = matchId;
    });

    // Join all players to the match Socket.io room
    // This is CRITICAL — allows io.to(matchId) broadcasts to reach everyone
    lobbyIds.forEach(id => {
        const sock = io.sockets.sockets.get(id);
        if (sock) sock.join(matchId);
    });
    
    // Clean up queue
    lobbyIds.forEach(id => {
        delete lobbies[gameType][id];
    });
    
    // Build initial game state
    let state = {};
    if (gameType === 'chess') {
        state = {
            board: null, // Client handles standard FEN or board logic. Initialize as null.
            history: []
        };
    } else if (gameType === 'ludo') {
        state = {
            tokens: {
                red: [0, 0, 0, 0],
                green: [0, 0, 0, 0],
                yellow: [0, 0, 0, 0],
                blue: [0, 0, 0, 0]
            },
            diceValue: null,
            hasRolled: false
        };
    } else if (gameType === 'carrom') {
        state = {
            pucks: [], // Synchronized coordinates
            sunkWhite: 0,
            sunkBlack: 0,
            queenOwner: null
        };
    }
    
    activeMatches[matchId] = {
        matchId: matchId,
        gameType: gameType,
        players: players,
        turnList: turnList,
        turnIndex: 0,
        prizePool: count,
        totalEntries: count,
        state: state
    };
    
    // Notify all players in match
    turnList.forEach(id => {
        io.to(id).emit('match_start', {
            matchId: matchId,
            gameType: gameType,
            players: players,
            prizePool: activeMatches[matchId].prizePool,
            totalEntries: count,
            turn: turnList[0]
        });
    });
    
    // Broadcast status to remaining lobby players
    broadcastLobbyStatus(gameType);
}

io.on('connection', (socket) => {
    console.log('Player connected: ' + socket.id);
    
    socket.on('join_lobby', (data) => {
        let gameType = data.gameType || 'chess';
        let config = gameConfigs[gameType];
        
        if (Object.keys(lobbies[gameType]).length >= config.maxPlayers) {
            socket.emit('lobby_full');
            return;
        }
        
        lobbies[gameType][socket.id] = {
            id: socket.id,
            name: data.name,
            phone: data.phone || null,
            color: data.color || '#00ff87'
        };
        
        console.log(`[LOBBY] ${data.name} joined ${gameType} lobby. Total: ${Object.keys(lobbies[gameType]).length}`);
        updateMatchmaking(gameType);
    });

    socket.on('leave_lobby', (data) => {
        let gameType = data.gameType || 'chess';
        if (lobbies[gameType] && lobbies[gameType][socket.id]) {
            console.log(`[LOBBY] Player left ${gameType} lobby: ${lobbies[gameType][socket.id].name}`);
            delete lobbies[gameType][socket.id];
            updateMatchmaking(gameType);
        }
    });

    // Chess Actions
    socket.on('chess_move', (data) => {
        let matchId = playerMatches[socket.id];
        let match = activeMatches[matchId];
        if (match && match.gameType === 'chess') {
            // Validate turn
            let currentTurnSocket = match.turnList[match.turnIndex];
            if (socket.id === currentTurnSocket) {
                // Alternate turn
                match.turnIndex = 1 - match.turnIndex;
                let nextTurn = match.turnList[match.turnIndex];
                
                // Broadcast move to opponent
                socket.broadcast.to(nextTurn).emit('chess_move_sync', {
                    move: data.move,
                    nextTurn: nextTurn
                });
            }
        }
    });

    // Ludo Actions
    socket.on('ludo_roll_dice', () => {
        let matchId = playerMatches[socket.id];
        let match = activeMatches[matchId];
        if (match && match.gameType === 'ludo') {
            let currentTurnSocket = match.turnList[match.turnIndex];
            if (socket.id === currentTurnSocket) {
                let rolledVal = Math.floor(Math.random() * 6) + 1;
                match.state.diceValue = rolledVal;
                match.state.hasRolled = true;
                
                io.to(matchId).emit('ludo_dice_rolled', {
                    value: rolledVal,
                    player: socket.id
                });
            }
        }
    });

    socket.on('ludo_move_token', (data) => {
        let matchId = playerMatches[socket.id];
        let match = activeMatches[matchId];
        if (match && match.gameType === 'ludo') {
            let currentTurnSocket = match.turnList[match.turnIndex];
            if (socket.id === currentTurnSocket && match.state.hasRolled) {
                // Synchronize token movements
                match.state.hasRolled = false;
                
                // Rotate turn (unless rolled 6)
                if (match.state.diceValue !== 6) {
                    match.turnIndex = (match.turnIndex + 1) % match.turnList.length;
                }
                
                io.to(matchId).emit('ludo_token_moved', {
                    player: socket.id,
                    tokenIndex: data.tokenIndex,
                    diceValue: match.state.diceValue,
                    nextTurn: match.turnList[match.turnIndex]
                });
            }
        }
    });

    // Carrom Actions
    socket.on('carrom_shoot', (data) => {
        let matchId = playerMatches[socket.id];
        let match = activeMatches[matchId];
        if (match && match.gameType === 'carrom') {
            // Broadcast shoot vector to all other clients for deterministic physics execution
            match.turnList.forEach(id => {
                if (id !== socket.id) {
                    io.to(id).emit('carrom_shoot_sync', data);
                }
            });
        }
    });

    socket.on('carrom_turn_end', (data) => {
        let matchId = playerMatches[socket.id];
        let match = activeMatches[matchId];
        if (match && match.gameType === 'carrom') {
            let currentTurnSocket = match.turnList[match.turnIndex];
            if (socket.id === currentTurnSocket) {
                // Pass turn to next player
                match.turnIndex = (match.turnIndex + 1) % match.turnList.length;
                
                io.to(matchId).emit('carrom_next_turn', {
                    nextTurn: match.turnList[match.turnIndex],
                    scoreState: data.scoreState
                });
            }
        }
    });

    // Win declaration
    socket.on('declare_victory', (data) => {
        let matchId = playerMatches[socket.id];
        let match = activeMatches[matchId];
        if (match) {
            let winnerSocketId = socket.id;
            let winner = match.players[winnerSocketId];
            if (winner) {
                let prizePool = match.prizePool;
                console.log(`🏆 [WINNER] ${winner.name} won ${prizePool} credits in ${match.gameType.toUpperCase()}!`);
                
                // Notify winner to add credits
                socket.emit('you_won', {
                    prizeCredits: prizePool,
                    totalEntries: match.totalEntries,
                    winnerName: winner.name,
                    gameType: match.gameType
                });
                
                // Notify all match members
                match.turnList.forEach(id => {
                    if (id !== winnerSocketId) {
                        io.to(id).emit('match_winner', {
                            winnerName: winner.name,
                            prizeCredits: prizePool,
                            totalEntries: match.totalEntries,
                            gameType: match.gameType
                        });
                    }
                });
                
                // Clean up match
                match.turnList.forEach(id => {
                    delete playerMatches[id];
                });
                delete activeMatches[matchId];
            }
        }
    });

    // BUG FIX #6: Concede match — tells the opponent the player resigned
    socket.on('concede_match', () => {
        let matchId = playerMatches[socket.id];
        let match = activeMatches[matchId];
        if (match) {
            let concedingPlayer = match.players[socket.id];
            let concedingName = concedingPlayer ? concedingPlayer.name : 'Opponent';
            console.log(`[CONCEDE] ${concedingName} resigned from ${match.gameType.toUpperCase()} match ${matchId}`);

            match.turnList.forEach(id => {
                if (id !== socket.id) {
                    // Award win to the remaining player
                    io.to(id).emit('you_won', {
                        prizeCredits: match.prizePool,
                        totalEntries: match.totalEntries,
                        winnerName: match.players[id] ? match.players[id].name : 'You',
                        gameType: match.gameType
                    });
                }
            });

            // Clean up match
            match.turnList.forEach(id => { delete playerMatches[id]; });
            delete activeMatches[matchId];
        }
    });

    // BUG FIX #4: Stalemate — clean up match room without crediting anyone
    socket.on('declare_stalemate', () => {
        let matchId = playerMatches[socket.id];
        let match = activeMatches[matchId];
        if (match) {
            console.log(`[STALEMATE] Match ${matchId} ended in a draw.`);
            // Notify all players it's a draw (no credits awarded)
            io.to(matchId).emit('match_winner', {
                winnerName: 'Draw',
                prizeCredits: 0,
                totalEntries: match.totalEntries,
                gameType: match.gameType
            });
            // Clean up match
            match.turnList.forEach(id => { delete playerMatches[id]; });
            delete activeMatches[matchId];
        }
    });

    socket.on('disconnect', () => {
        console.log('Player disconnected: ' + socket.id);
        
        // Remove from lobbies
        for (let gameType in lobbies) {
            if (lobbies[gameType][socket.id]) {
                delete lobbies[gameType][socket.id];
                updateMatchmaking(gameType);
            }
        }
        
        // Handle in-game disconnect
        let matchId = playerMatches[socket.id];
        if (matchId && activeMatches[matchId]) {
            let match = activeMatches[matchId];
            
            // Clean up players in match
            match.turnList.forEach(id => {
                delete playerMatches[id];
                if (id !== socket.id) {
                    io.to(id).emit('opponent_left', {
                        message: "Your opponent disconnected. Returning to lobby."
                    });
                }
            });
            
            delete activeMatches[matchId];
        }
    });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
    console.log(`\n==============================================`);
    console.log(`🚀 NEON MULTI-GAME SERVER RUNNING!`);
    console.log(`==============================================`);
    console.log(`🌐 Port: ${PORT}`);
    console.log(`🎮 Web App: http://localhost:${PORT}/index.html`);
    console.log(`🛡️  Admin:   http://localhost:${PORT}/admin.html`);
    console.log(`==============================================\n`);
});
