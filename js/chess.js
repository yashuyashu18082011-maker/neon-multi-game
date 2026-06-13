        chessClockActive = false;  // Reset chess clock state on page load
        let chessTimeP1      = 300; // seconds remaining — Player 1 / localPlayer
        let chessTimeP2      = 300; // seconds remaining — Player 2 / AI
        chessClockInterval = null;  // Reset clock interval on page load

        let playerFirstMove = null;
        let aiFirstMovePlayed = false;
        let boardEvalCache = {};
        let transpositionTable = {};

        const chessFirstMoveBook = {
            "6,4->4,4": { from: {row: 1, col: 2}, to: {row: 3, col: 2} }, // White e4 -> Sicilian c5
            "6,3->3,3": { from: {row: 0, col: 6}, to: {row: 2, col: 5} }, // White d4 -> Nf6
            "6,2->4,2": { from: {row: 1, col: 4}, to: {row: 3, col: 4} }, // White c4 -> e5
            "7,6->5,5": { from: {row: 1, col: 3}, to: {row: 3, col: 3} }, // White Reti Nf3 -> d5
            "6,6->5,6": { from: {row: 1, col: 3}, to: {row: 3, col: 3} }, // White g3 -> d5
            "6,5->4,5": { from: {row: 1, col: 3}, to: {row: 3, col: 3} }, // White f4 -> d5
            "6,1->5,1": { from: {row: 1, col: 4}, to: {row: 3, col: 4} }, // White b3 -> e5
            "7,1->5,2": { from: {row: 1, col: 3}, to: {row: 3, col: 3} }, // White Nc3 -> d5
            "6,1->4,1": { from: {row: 1, col: 3}, to: {row: 3, col: 3} }, // White b4 -> d5
            "6,3->5,3": { from: {row: 1, col: 4}, to: {row: 3, col: 4} }, // White d3 -> e5
            "6,4->5,4": { from: {row: 1, col: 3}, to: {row: 3, col: 3} }, // White e3 -> d5
            "6,0->5,0": { from: {row: 1, col: 3}, to: {row: 3, col: 3} }, // White a3 -> d5
            "6,6->4,6": { from: {row: 1, col: 3}, to: {row: 3, col: 3} }, // White Grob g4 -> d5
            "6,7->5,7": { from: {row: 1, col: 3}, to: {row: 3, col: 3} }, // White h3 -> d5
            "6,0->4,0": { from: {row: 1, col: 4}, to: {row: 3, col: 4} }, // White a4 -> e5
            "6,2->5,2": { from: {row: 1, col: 3}, to: {row: 3, col: 3} }, // White c3 -> d5
            "6,5->5,5": { from: {row: 1, col: 4}, to: {row: 3, col: 4} }, // White f3 -> e5
            "6,7->4,7": { from: {row: 1, col: 3}, to: {row: 3, col: 3} }, // White h4 -> d5
            "7,6->5,7": { from: {row: 1, col: 3}, to: {row: 3, col: 3} }, // White Nh3 -> d5
            "7,1->5,0": { from: {row: 1, col: 4}, to: {row: 3, col: 4} }, // White Na3 -> e5
            "default":  { from: {row: 1, col: 4}, to: {row: 3, col: 4} }  // Default -> e5
        };

        // Returns base chess clock seconds based on difficulty / mode
        function getChessClockSeconds() {
            if (isPassAndPlay) return 5 * 60;          // 5 min each for pass-and-play
            if (!isAIGame)    return 5 * 60;          // multiplayer default
            if (currentAIDifficulty === 'extreme') return 5 * 60;   // extreme → 5 min
            if (currentAIDifficulty === 'medium')  return 7.5 * 60; // medium → 7 min 30 sec
            if (currentAIDifficulty === 'easy')    return 10 * 60;  // easy → 10 min
            if (currentAIDifficulty === 'hard')    return 5 * 60;   // fallback → 5 min
            return 7.5 * 60;
        }

        // Returns true if it is Player 1 (White / Local human) turn to move, false otherwise
        function getChessClockP1Turn() {
            if (isPassAndPlay) {
                return (playerRole === 'white');
            } else if (isAIGame) {
                return (activeTurn === 'localPlayer');
            } else if (socket) {
                let isMyTurn = (activeTurn === socket.id);
                if (playerRole === 'white') {
                    return isMyTurn;
                } else {
                    return !isMyTurn;
                }
            }
            return true;
        }

        // Format seconds → "M:SS"
        function fmtTime(s) {
            let m = Math.floor(s / 60), sec = s % 60;
            return `${m}:${sec.toString().padStart(2,'0')}`;
        }

        // Start / restart the chess clock
        function startChessClock() {
            stopAllTimers();
            chessClockActive = true;
            let secs = getChessClockSeconds();
            chessTimeP1 = secs;
            chessTimeP2 = secs;

            let clockContainer = document.getElementById('chessClockContainer');
            if (clockContainer) clockContainer.style.display = 'flex';
            let timerEl = document.getElementById('hudTurnTimer');
            if (timerEl) timerEl.style.display = 'none';

            updateChessClockDisplay();
            tickChessClock();
        }

        function updateChessClockDisplay() {
            let p1El = document.getElementById('chessClockP1');
            let p2El = document.getElementById('chessClockP2');
            if (!p1El || !p2El) return;

            p1El.innerText = fmtTime(chessTimeP1);
            p2El.innerText = fmtTime(chessTimeP2);

            // Highlight active player's clock
            let isP1Turn = getChessClockP1Turn();

            // Active = bright, inactive = dim
            let activeStyle  = 'background:rgba(37,99,235,0.25);border-color:#2563eb;color:#fff;';
            let inactiveStyle= 'background:rgba(255,255,255,0.05);border-color:rgba(255,255,255,0.1);color:#8a8ab0;';
            // Low-time warning colours
            let activeTime = isP1Turn ? chessTimeP1 : chessTimeP2;
            if (activeTime <= 10)  activeStyle = 'background:rgba(220,38,38,0.25);border-color:#dc2626;color:#ff4444;';
            else if (activeTime <= 30) activeStyle = 'background:rgba(217,119,6,0.2);border-color:#d97706;color:#fbbf24;';

            p1El.style.cssText = p1El.style.cssText.replace(/background[^;]+;|border-color[^;]+;|color[^;]+;/g,'');
            p2El.style.cssText = p2El.style.cssText.replace(/background[^;]+;|border-color[^;]+;|color[^;]+;/g,'');
            if (isP1Turn) {
                p1El.setAttribute('style', p1El.getAttribute('style') + activeStyle);
                p2El.setAttribute('style', p2El.getAttribute('style') + inactiveStyle);
            } else {
                p2El.setAttribute('style', p2El.getAttribute('style') + activeStyle);
                p1El.setAttribute('style', p1El.getAttribute('style') + inactiveStyle);
            }
        }

        function tickChessClock() {
            if (chessClockInterval) clearInterval(chessClockInterval);
            chessClockInterval = setInterval(() => {
                if (!chessClockActive) return;

                let isP1Turn = getChessClockP1Turn();
                if (isP1Turn) { chessTimeP1--; } else { chessTimeP2--; }

                let activeTime = isP1Turn ? chessTimeP1 : chessTimeP2;

                // Beep warnings
                if (activeTime === 10 || activeTime === 5 || activeTime === 3 || activeTime === 2 || activeTime === 1) {
                    CyberSynth.playWarning();
                }

                updateChessClockDisplay();

                // Time out
                if (activeTime <= 0) {
                    stopAllTimers();
                    addLog(isP1Turn ? '⏰ Player 1 clock ran out!' : '⏰ Player 2 clock ran out!');
                    handleChessClockTimeout(isP1Turn);
                }
            }, 1000);
        }

        function handleChessClockTimeout(isP1TimeOut) {
            if (isAIGame) {
                if (isP1TimeOut) { // human ran out
                    showMatchWinner({ youWon: false, prizeCredits: 0, winnerName: `AI [${currentAIDifficulty.toUpperCase()}] (Clock Win)` });
                } else {           // AI clock (shouldn't normally happen)
                    awardAIVictoryCredits();
                    showMatchWinner({ youWon: true, prizeCredits: 2, winnerName: playerNickname + ' (Clock Win)' });
                }
            } else if (isPassAndPlay) {
                let winner = isP1TimeOut ? 'Player 2 (Black)' : 'Player 1 (White)';
                showMatchWinner({ youWon: true, prizeCredits: 0, winnerName: winner + ' (Clock Win)' });
            } else if (socket) {
                if (isP1TimeOut) socket.emit('concede_match');
            }
        }

        let chessBoard = Array(8).fill(null).map(() => Array(8).fill(""));
        let selectedSquare = null;
        let validMoves = [];
        let hasMoved = {
            whiteKing: false,
            whiteRookA: false,
            whiteRookH: false,
            blackKing: false,
            blackRookA: false,
            blackRookH: false
        };
        let enPassantTarget = null; // { row, col } of the square behind the double-stepped pawn
        let pendingPromotionMove = null; // { fr, fc, tr, tc } of the promotion move waiting for choice

        function isSquareUnderAttack(row, col, defendingColor) {
            let attackerColor = defendingColor === 'white' ? 'black' : 'white';
            
            // 1. Knight attacks
            const knightOffsets = [
                {dr: 2, dc: 1}, {dr: 2, dc: -1}, {dr: -2, dc: 1}, {dr: -2, dc: -1},
                {dr: 1, dc: 2}, {dr: 1, dc: -2}, {dr: -1, dc: 2}, {dr: -1, dc: -2}
            ];
            for (let o of knightOffsets) {
                let r = row + o.dr, c = col + o.dc;
                if (r >= 0 && r < 8 && c >= 0 && c < 8) {
                    let p = chessBoard[r][c];
                    if (p && p.toLowerCase() === 'n') {
                        let isAttacker = attackerColor === 'white' ? p === p.toUpperCase() : p === p.toLowerCase();
                        if (isAttacker) return true;
                    }
                }
            }
            
            // 2. Pawn attacks
            let pawnRow = attackerColor === 'white' ? row + 1 : row - 1;
            if (pawnRow >= 0 && pawnRow < 8) {
                for (let dc of [-1, 1]) {
                    let pawnCol = col + dc;
                    if (pawnCol >= 0 && pawnCol < 8) {
                        let p = chessBoard[pawnRow][pawnCol];
                        if (p && p.toLowerCase() === 'p') {
                            let isAttacker = attackerColor === 'white' ? p === p.toUpperCase() : p === p.toLowerCase();
                            if (isAttacker) return true;
                        }
                    }
                }
            }
            
            // 3. Sliding attacks (Rook, Queen)
            const rookDirs = [{dr: 1, dc: 0}, {dr: -1, dc: 0}, {dr: 0, dc: 1}, {dr: 0, dc: -1}];
            for (let d of rookDirs) {
                let step = 1;
                while (true) {
                    let r = row + d.dr * step, c = col + d.dc * step;
                    if (r < 0 || r >= 8 || c < 0 || c >= 8) break;
                    let p = chessBoard[r][c];
                    if (p) {
                        let pChar = p.toLowerCase();
                        let isAttacker = attackerColor === 'white' ? p === p.toUpperCase() : p === p.toLowerCase();
                        if (isAttacker && (pChar === 'r' || pChar === 'q')) {
                            return true;
                        }
                        break; // Blocked by any piece
                    }
                    step++;
                }
            }
            
            // 4. Sliding attacks (Bishop, Queen)
            const bishopDirs = [{dr: 1, dc: 1}, {dr: 1, dc: -1}, {dr: -1, dc: 1}, {dr: -1, dc: -1}];
            for (let d of bishopDirs) {
                let step = 1;
                while (true) {
                    let r = row + d.dr * step, c = col + d.dc * step;
                    if (r < 0 || r >= 8 || c < 0 || c >= 8) break;
                    let p = chessBoard[r][c];
                    if (p) {
                        let pChar = p.toLowerCase();
                        let isAttacker = attackerColor === 'white' ? p === p.toUpperCase() : p === p.toLowerCase();
                        if (isAttacker && (pChar === 'b' || pChar === 'q')) {
                            return true;
                        }
                        break; // Blocked by any piece
                    }
                    step++;
                }
            }
            
            // 5. King attacks (to avoid moving king adjacent to king)
            for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                    if (dr === 0 && dc === 0) continue;
                    let r = row + dr, c = col + dc;
                    if (r >= 0 && r < 8 && c >= 0 && c < 8) {
                        let p = chessBoard[r][c];
                        if (p && p.toLowerCase() === 'k') {
                            let isAttacker = attackerColor === 'white' ? p === p.toUpperCase() : p === p.toLowerCase();
                            if (isAttacker) return true;
                        }
                    }
                }
            }
            
            return false;
        }

        function isKingInCheck(color) {
            let targetKing = color === 'white' ? 'K' : 'k';
            let kr = -1, kc = -1;
            for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                    if (chessBoard[r][c] === targetKing) {
                        kr = r;
                        kc = c;
                        break;
                    }
                }
                if (kr !== -1) break;
            }
            if (kr === -1) return false;
            return isSquareUnderAttack(kr, kc, color);
        }

        function getLegalMoves(r, c) {
            let pseudoMoves = getValidMoves(r, c);
            let pieceChar = chessBoard[r][c];
            if (!pieceChar) return [];
            
            let isWhite = pieceChar === pieceChar.toUpperCase();
            let color = isWhite ? 'white' : 'black';
            
            let legalMoves = [];
            pseudoMoves.forEach(m => {
                let origSource = chessBoard[r][c];
                let origDest = chessBoard[m.row][m.col];
                
                chessBoard[m.row][m.col] = origSource;
                chessBoard[r][c] = "";
                
                let inCheck = isKingInCheck(color);
                
                chessBoard[r][c] = origSource;
                chessBoard[m.row][m.col] = origDest;
                
                if (!inCheck) {
                    legalMoves.push(m);
                }
            });
            return legalMoves;
        }

        function getActiveChessColor() {
            if (isPassAndPlay) {
                return playerRole;
            } else if (isAIGame) {
                return activeTurn === 'localPlayer' ? 'white' : 'black';
            } else {
                if (socket && activeTurn === socket.id) {
                    return playerRole;
                } else {
                    return playerRole === 'white' ? 'black' : 'white';
                }
            }
        }

        function hasAnyLegalMoves(color) {
            for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                    let piece = chessBoard[r][c];
                    if (piece) {
                        let isMyPiece = color === 'white' ? piece === piece.toUpperCase() : piece === piece.toLowerCase();
                        if (isMyPiece) {
                            if (getLegalMoves(r, c).length > 0) {
                                return true;
                            }
                        }
                    }
                }
            }
            return false;
        }
           function initializeChess(data) {
            document.getElementById('chessView').style.display = 'grid';
            
            // Standard Starting Board
            // uppercase: white, lowercase: black
            chessBoard[0] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
            chessBoard[1] = Array(8).fill('p');
            chessBoard[2] = Array(8).fill('');
            chessBoard[3] = Array(8).fill('');
            chessBoard[4] = Array(8).fill('');
            chessBoard[5] = Array(8).fill('');
            chessBoard[6] = Array(8).fill('P');
            chessBoard[7] = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
            
            selectedSquare = null;
            validMoves = [];
            hasMoved = {
                whiteKing: false,
                whiteRookA: false,
                whiteRookH: false,
                blackKing: false,
                blackRookA: false,
                blackRookH: false
            };
            enPassantTarget = null;
            pendingPromotionMove = null;
            playerFirstMove = null;
            aiFirstMovePlayed = false;
            boardEvalCache = {};
            transpositionTable = {};
            
            renderChessBoard();
            updateTurnHUD();
            
            // BUG FIX #1: chess_move_sync listener removed from here.
            // It is now registered once in the main socket setup block (after match_start).
        }

        function initializeLocalChess() {
            document.getElementById('chessView').style.display = 'grid';
            // Hide ludo/carrom timers, show chess clock
            let tt = document.getElementById('hudTurnTimer');
            if (tt) tt.style.display = 'none';
            
            chessBoard[0] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
            chessBoard[1] = Array(8).fill('p');
            chessBoard[2] = Array(8).fill('');
            chessBoard[3] = Array(8).fill('');
            chessBoard[4] = Array(8).fill('');
            chessBoard[5] = Array(8).fill('');
            chessBoard[6] = Array(8).fill('P');
            chessBoard[7] = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
            
            selectedSquare = null;
            validMoves = [];
            hasMoved = {
                whiteKing: false,
                whiteRookA: false,
                whiteRookH: false,
                blackKing: false,
                blackRookA: false,
                blackRookH: false
            };
            enPassantTarget = null;
            pendingPromotionMove = null;
            playerFirstMove = null;
            aiFirstMovePlayed = false;
            boardEvalCache = {};
            transpositionTable = {};
            
            renderChessBoard();
            updateTurnHUD();
            // Start chess clock after board is ready
            startChessClock();
        }

        function showPromotionSelection(fr, fc, tr, tc) {
            pendingPromotionMove = { fr, fc, tr, tc };
            let isWhitePromo = chessBoard[fr][fc] === 'P';
            
            let overlay = document.getElementById('chessPromotionOverlay');
            let btns = overlay.querySelectorAll('.promo-btn');
            
            const whiteSymbols = { 'Q': '♕', 'R': '♖', 'B': '♗', 'N': '♘' };
            const blackSymbols = { 'Q': '♛', 'R': '♜', 'B': '♝', 'N': '♞' };
            const syms = isWhitePromo ? whiteSymbols : blackSymbols;
            
            btns[0].innerHTML = `${syms['Q']}<br><span>Queen</span>`;
            btns[1].innerHTML = `${syms['R']}<br><span>Rook</span>`;
            btns[2].innerHTML = `${syms['B']}<br><span>Bishop</span>`;
            btns[3].innerHTML = `${syms['N']}<br><span>Knight</span>`;
            
            overlay.style.display = 'flex';
        }

        function selectPromotionPiece(pieceType) {
            if (!pendingPromotionMove) return;
            let { fr, fc, tr, tc } = pendingPromotionMove;
            
            // Hide overlay
            document.getElementById('chessPromotionOverlay').style.display = 'none';
            
            // Execute the move
            executeMove(fr, fc, tr, tc);
            
            // Apply the selected promotion piece type
            let isWhite = chessBoard[tr][tc] === chessBoard[tr][tc].toUpperCase();
            let targetChar = isWhite ? pieceType.toUpperCase() : pieceType.toLowerCase();
            chessBoard[tr][tc] = targetChar;
            
            // Render and log
            renderChessBoard();
            let sideLabel = isWhite ? "Player 1 (White)" : "Player 2 (Black)";
            addLog(`${sideLabel} promoted Pawn to ${pieceType}`);
            
            // Complete turn progression
            if (isPassAndPlay) {
                if (playerRole === 'white') {
                    playerRole = 'black';
                    document.getElementById('activePlayerTag').innerText = "Player 2 (Black)";
                    document.getElementById('sidebarRoleDisplay').innerText = `Role: BLACK`;
                } else {
                    playerRole = 'white';
                    document.getElementById('activePlayerTag').innerText = "Player 1 (White)";
                    document.getElementById('sidebarRoleDisplay').innerText = `Role: WHITE`;
                }
                renderChessBoard();
                updateTurnHUD();
            } else if (isAIGame) {
                activeTurn = 'aiPlayer';
                updateTurnHUD();
                addLog("AI is thinking...");
                setTimeout(triggerChessAI, 1000);
            } else if (socket) {
                socket.emit('chess_move', {
                    move: { from: { row: fr, col: fc }, to: { row: tr, col: tc } },
                    promotion: pieceType
                });
            }
            
            pendingPromotionMove = null;
        }

        // BUG FIX #5: White pieces (uppercase) now use the hollow/outline Unicode chess symbols
        // so both players can distinguish pieces visually even without CSS colour.
        const piecesUnicode = {
            'R': '♖', 'N': '♘', 'B': '♗', 'Q': '♕', 'K': '♔', 'P': '♙',
            'r': '♜', 'n': '♞', 'b': '♝', 'q': '♛', 'k': '♚', 'p': '♟'
        };

        function renderChessBoard() {
            let container = document.getElementById('chessView');
            let squares = container.querySelectorAll('.chess-square');
            squares.forEach(s => s.remove());
            
            // Render from White's perspective if playerRole === 'white', otherwise flip
            let isWhite = playerRole === 'white';
            
            for (let r = 0; r < 8; r++) {
                let rowIdx = isWhite ? r : 7 - r;
                for (let c = 0; c < 8; c++) {
                    let colIdx = isWhite ? c : 7 - c;
                    
                    let sq = document.createElement('div');
                    sq.className = `chess-square ${(rowIdx + colIdx) % 2 === 0 ? 'light' : 'dark'}`;
                    sq.dataset.row = rowIdx;
                    sq.dataset.col = colIdx;
                    
                    let piece = chessBoard[rowIdx][colIdx];
                    if (piece) {
                        let span = document.createElement('span');
                        span.className = `chess-piece ${piece === piece.toUpperCase() ? 'white-piece' : 'black-piece'}`;
                        span.innerText = piecesUnicode[piece];
                        sq.appendChild(span);
                    }
                    
                    // Selected state
                    if (selectedSquare && selectedSquare.row === rowIdx && selectedSquare.col === colIdx) {
                        sq.classList.add('selected');
                    }
                    
                    // Move hints
                    let isHint = validMoves.some(m => m.row === rowIdx && m.col === colIdx);
                    if (isHint) {
                        if (piece) {
                            sq.classList.add('capture-hint');
                        } else {
                            sq.classList.add('valid-dot');
                        }
                    }
                    
                    sq.onclick = () => onChessSquareClick(rowIdx, colIdx);
                    container.appendChild(sq);
                }
            }
        }

        function onChessSquareClick(r, c) {
            if (isAIGame || isPassAndPlay) {
                if (activeTurn !== 'localPlayer') return;
            } else {
                if (activeTurn !== socket.id) return;
            }
            
            let piece = chessBoard[r][c];
            let isMyPiece = piece && (playerRole === 'white' ? piece === piece.toUpperCase() : piece === piece.toLowerCase());
            
            if (selectedSquare) {
                let isMove = validMoves.some(m => m.row === r && m.col === c);
                if (isMove) {
                    let selectedPiece = chessBoard[selectedSquare.row][selectedSquare.col];
                    let isPawn = selectedPiece && selectedPiece.toLowerCase() === 'p';
                    let isPromo = isPawn && (r === 0 || r === 7);
                    
                    if (isPassAndPlay) {
                        if (isPromo) {
                            showPromotionSelection(selectedSquare.row, selectedSquare.col, r, c);
                            selectedSquare = null;
                            validMoves = [];
                            return;
                        }
                        executeMove(selectedSquare.row, selectedSquare.col, r, c);
                        addLog(`${playerRole.toUpperCase()} Player moved piece to row ${r + 1}, col ${c + 1}`);
                        
                        selectedSquare = null;
                        validMoves = [];
                        
                        let hasWhiteKing = false;
                        let hasBlackKing = false;
                        for(let row=0; row<8; row++) {
                            for(let col=0; col<8; col++) {
                                if (chessBoard[row][col] === 'K') hasWhiteKing = true;
                                if (chessBoard[row][col] === 'k') hasBlackKing = true;
                            }
                        }
                        if (!hasWhiteKing) {
                            showMatchWinner({ youWon: (playerRole === 'black'), prizeCredits: 0, winnerName: "Player 2 (Black)" });
                            return;
                        }
                        if (!hasBlackKing) {
                            showMatchWinner({ youWon: (playerRole === 'white'), prizeCredits: 0, winnerName: "Player 1 (White)" });
                            return;
                        }
                        
                        if (playerRole === 'white') {
                            playerRole = 'black';
                            document.getElementById('activePlayerTag').innerText = "Player 2 (Black)";
                            document.getElementById('sidebarRoleDisplay').innerText = `Role: BLACK`;
                        } else {
                            playerRole = 'white';
                            document.getElementById('activePlayerTag').innerText = "Player 1 (White)";
                            document.getElementById('sidebarRoleDisplay').innerText = `Role: WHITE`;
                        }
                        
                        renderChessBoard();
                        updateTurnHUD();
                    } else if (isAIGame) {
                        if (isPromo) {
                            showPromotionSelection(selectedSquare.row, selectedSquare.col, r, c);
                            selectedSquare = null;
                            validMoves = [];
                            return;
                        }
                        executeMove(selectedSquare.row, selectedSquare.col, r, c);
                        addLog(`You moved piece to row ${r + 1}, col ${c + 1}`);
                        
                        selectedSquare = null;
                        validMoves = [];
                        renderChessBoard();
                        
                        let hasBlackKing = false;
                        for(let row=0; row<8; row++) {
                            for(let col=0; col<8; col++) {
                                if (chessBoard[row][col] === 'k') hasBlackKing = true;
                            }
                        }
                        if (!hasBlackKing) {
                            showMatchWinner({ youWon: true, prizeCredits: 0, winnerName: playerNickname });
                            return;
                        }
                        
                        activeTurn = 'aiPlayer';
                        updateTurnHUD();
                        addLog("AI is thinking...");
                        setTimeout(triggerChessAI, 1000);
                    } else {
                        if (isPromo) {
                            showPromotionSelection(selectedSquare.row, selectedSquare.col, r, c);
                            selectedSquare = null;
                            validMoves = [];
                            return;
                        }
                        // Send to server
                        socket.emit('chess_move', {
                            move: { from: selectedSquare, to: { row: r, col: c } }
                        });
                        
                        executeMove(selectedSquare.row, selectedSquare.col, r, c);
                        addLog(`You moved piece to row ${r + 1}, col ${c + 1}`);
                        
                        selectedSquare = null;
                        validMoves = [];
                        renderChessBoard();
                        
                        // Alternate turn locally (optimistic update)
                        let oppSocketId = Object.keys(myTeamList).find(id => id !== socket.id);
                        if (oppSocketId) {
                            activeTurn = oppSocketId;
                        }
                        updateTurnHUD();
                    }
                    return;
                }
            }
            
            if (isMyPiece) {
                selectedSquare = { row: r, col: c };
                validMoves = getLegalMoves(r, c);
                renderChessBoard();
            } else {
                selectedSquare = null;
                validMoves = [];
                renderChessBoard();
            }
        }

        function executeMove(fr, fc, tr, tc) {
            let piece = chessBoard[fr][fc];
            if (!piece) return;
            
            // Track human player's first move for opening book response
            if (isAIGame && !playerFirstMove) {
                playerFirstMove = `${fr},${fc}->${tr},${tc}`;
            }
            
            let isCapture = (chessBoard[tr][tc] !== "");
            
            // Check if this is an en passant capture
            let isPawn = piece.toLowerCase() === 'p';
            let isEnPassant = isPawn && !isCapture && enPassantTarget && tr === enPassantTarget.row && tc === enPassantTarget.col;
            if (isEnPassant) {
                isCapture = true;
                // Clear the captured pawn
                chessBoard[fr][tc] = "";
            }
            
            if (isCapture) {
                CyberSynth.playCapture();
            } else {
                CyberSynth.playMove();
            }
            
            // 1. Handle Castling rook movement internally
            if (piece.toLowerCase() === 'k' && Math.abs(fc - tc) === 2) {
                let rank = fr;
                if (tc === 6) { // King-side castling
                    let rookPiece = chessBoard[rank][7];
                    chessBoard[rank][5] = rookPiece;
                    chessBoard[rank][7] = "";
                } else if (tc === 2) { // Queen-side castling
                    let rookPiece = chessBoard[rank][0];
                    chessBoard[rank][3] = rookPiece;
                    chessBoard[rank][0] = "";
                }
            }
            
            // 2. Perform the actual move
            chessBoard[tr][tc] = piece;
            chessBoard[fr][fc] = "";
            
            // 3. Update hasMoved flags when King or Rooks move
            if (fr === 7 && fc === 4) hasMoved.whiteKing = true;
            if (fr === 7 && fc === 7) hasMoved.whiteRookH = true;
            if (fr === 7 && fc === 0) hasMoved.whiteRookA = true;
            if (fr === 0 && fc === 4) hasMoved.blackKing = true;
            if (fr === 0 && fc === 7) hasMoved.blackRookH = true;
            if (fr === 0 && fc === 0) hasMoved.blackRookA = true;
            
            // 4. Update enPassantTarget for the next turn
            if (isPawn && Math.abs(fr - tr) === 2) {
                enPassantTarget = { row: (fr + tr) / 2, col: fc };
            } else {
                enPassantTarget = null;
            }
            
            // 5. Pawn Promotion (to Queen - default/AI)
            if (piece === 'P' && tr === 0) {
                chessBoard[tr][tc] = 'Q';
            } else if (piece === 'p' && tr === 7) {
                chessBoard[tr][tc] = 'q';
            }
            
            // 5. Keep standard victory conditions or checkmate declarations
            let hasWhiteKing = false;
            let hasBlackKing = false;
            for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                    if (chessBoard[r][c] === 'K') hasWhiteKing = true;
                    if (chessBoard[r][c] === 'k') hasBlackKing = true;
                }
            }
            
            renderChessBoard();
            
            if (!isAIGame) {
                // BUG FIX #2: Guard prevents double emission when both executeMove
                // and updateTurnHUD detect victory in the same turn.
                if (!matchEnded) {
                    if (!hasWhiteKing && playerRole === 'black') {
                        matchEnded = true;
                        socket.emit('declare_victory');
                    } else if (!hasBlackKing && playerRole === 'white') {
                        matchEnded = true;
                        socket.emit('declare_victory');
                    }
                }
            }
        }

        const pawnEval = [
            [0.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0],
            [5.0,  5.0,  5.0,  5.0,  5.0,  5.0,  5.0,  5.0],
            [1.0,  1.0,  2.0,  3.0,  3.0,  2.0,  1.0,  1.0],
            [0.5,  0.5,  1.0,  2.5,  2.5,  1.0,  0.5,  0.5],
            [0.0,  0.0,  0.0,  2.0,  2.0,  0.0,  0.0,  0.0],
            [0.5, -0.5, -1.0,  0.0,  0.0, -1.0, -0.5,  0.5],
            [0.5,  1.0, 1.0,  -2.0, -2.0,  1.0,  1.0,  0.5],
            [0.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0]
        ];

        const knightEval = [
            [-5.0, -4.0, -3.0, -3.0, -3.0, -3.0, -4.0, -5.0],
            [-4.0, -2.0,  0.0,  0.0,  0.0,  0.0, -2.0, -4.0],
            [-3.0,  0.0,  1.0,  1.5,  1.5,  1.0,  0.0, -3.0],
            [-3.0,  0.5,  1.5,  2.0,  2.0,  1.5,  0.5, -3.0],
            [-3.0,  0.0,  1.5,  2.0,  2.0,  1.5,  0.0, -3.0],
            [-3.0,  0.5,  1.0,  1.5,  1.5,  1.0,  0.5, -3.0],
            [-4.0, -2.0,  0.0,  0.5,  0.5,  0.0, -2.0, -4.0],
            [-5.0, -4.0, -3.0, -3.0, -3.0, -3.0, -4.0, -5.0]
        ];

        const bishopEval = [
            [-2.0, -1.0, -1.0, -1.0, -1.0, -1.0, -1.0, -2.0],
            [-1.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0, -1.0],
            [-1.0,  0.0,  0.5,  1.0,  1.0,  0.5,  0.0, -1.0],
            [-1.0,  0.5,  0.5,  1.0,  1.0,  0.5,  0.5, -1.0],
            [-1.0,  0.0,  1.0,  1.0,  1.0,  1.0,  0.0, -1.0],
            [-1.0,  1.0,  1.0,  1.0,  1.0,  1.0,  1.0, -1.0],
            [-1.0,  0.5,  0.0,  0.0,  0.0,  0.0,  0.5, -1.0],
            [-2.0, -1.0, -1.0, -1.0, -1.0, -1.0, -1.0, -2.0]
        ];

        const rookEval = [
            [0.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0],
            [0.5,  1.0,  1.0,  1.0,  1.0,  1.0,  1.0,  0.5],
            [-0.5,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0, -0.5],
            [-0.5,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0, -0.5],
            [-0.5,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0, -0.5],
            [-0.5,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0, -0.5],
            [-0.5,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0, -0.5],
            [0.0,   0.0,  0.0,  0.5,  0.5,  0.0,  0.0,  0.0]
        ];

        const queenEval = [
            [-2.0, -1.0, -1.0, -0.5, -0.5, -1.0, -1.0, -2.0],
            [-1.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0, -1.0],
            [-1.0,  0.0,  0.5,  0.5,  0.5,  0.5,  0.0, -1.0],
            [-0.5,  0.0,  0.5,  0.5,  0.5,  0.5,  0.0, -0.5],
            [0.0,   0.0,  0.5,  0.5,  0.5,  0.5,  0.0, -0.5],
            [-1.0,  0.5,  0.5,  0.5,  0.5,  0.5,  0.0, -1.0],
            [-1.0,  0.0,  0.5,  0.0,  0.0,  0.5,  0.0, -1.0],
            [-2.0, -1.0, -1.0, -0.5, -0.5, -1.0, -1.0, -2.0]
        ];

        const kingEval = [
            [-3.0, -4.0, -4.0, -5.0, -5.0, -4.0, -4.0, -3.0],
            [-3.0, -4.0, -4.0, -5.0, -5.0, -4.0, -4.0, -3.0],
            [-3.0, -4.0, -4.0, -5.0, -5.0, -4.0, -4.0, -3.0],
            [-3.0, -4.0, -4.0, -5.0, -5.0, -4.0, -4.0, -3.0],
            [-2.0, -3.0, -3.0, -4.0, -4.0, -3.0, -3.0, -2.0],
            [-1.0, -2.0, -2.0, -2.0, -2.0, -2.0, -2.0, -1.0],
            [ 2.0,  2.0,  0.0,  0.0,  0.0,  0.0,  2.0,  2.0],
            [ 2.0,  3.0,  1.0,  0.0,  0.0,  1.0,  3.0,  2.0]
        ];

        function getPieceValue(piece, r, c) {
            if (!piece) return 0;
            let isWhite = piece === piece.toUpperCase();
            let type = piece.toLowerCase();
            
            let baseValue = 0;
            let table = null;
            
            switch (type) {
                case 'p': baseValue = 100; table = pawnEval; break;
                case 'n': baseValue = 320; table = knightEval; break;
                case 'b': baseValue = 330; table = bishopEval; break;
                case 'r': baseValue = 500; table = rookEval; break;
                case 'q': baseValue = 900; table = queenEval; break;
                case 'k': baseValue = 20000; table = kingEval; break;
            }
            
            if (!table) return baseValue;
            
            let tableRow = isWhite ? r : 7 - r;
            let tableCol = isWhite ? c : 7 - c;
            
            let positionalValue = table[tableRow][tableCol] * 10;
            let total = baseValue + positionalValue;
            
            return isWhite ? total : -total;
        }

        function getBoardHash() {
            let hash = "";
            for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                    hash += chessBoard[r][c] || ".";
                }
            }
            return hash;
        }

        function evaluateBoard() {
            let hash = getBoardHash();
            if (boardEvalCache[hash] !== undefined) {
                return boardEvalCache[hash];
            }
            let score = 0;
            for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                    let piece = chessBoard[r][c];
                    if (piece) {
                        score += getPieceValue(piece, r, c);
                    }
                }
            }
            boardEvalCache[hash] = score;
            return score; // Positive favors White, Negative favors Black
        }

        function getPieceValueBase(piece) {
            if (!piece) return 0;
            switch(piece.toLowerCase()) {
                case 'p': return 100;
                case 'n': return 320;
                case 'b': return 330;
                case 'r': return 500;
                case 'q': return 900;
                case 'k': return 20000;
                default: return 0;
            }
        }

        function orderMoves(possibleMoves) {
            return possibleMoves.map(move => {
                let score = 0;
                let attacker = chessBoard[move.from.row][move.from.col];
                let victim = chessBoard[move.to.row][move.to.col];
                
                if (victim) {
                    // MVV-LVA (Most Valuable Victim - Least Valuable Attacker)
                    score = 1000 + getPieceValueBase(victim) - getPieceValueBase(attacker) / 100;
                }
                
                // Promote pawn score high
                if (attacker && attacker.toLowerCase() === 'p' && (move.to.row === 0 || move.to.row === 7)) {
                    score += 900;
                }
                
                return { move, score };
            })
            .sort((a, b) => b.score - a.score)
            .map(x => x.move);
        }

        function minimax(depth, isMaximizing, alpha, beta) {
            let hash = getBoardHash() + "_" + depth + "_" + isMaximizing;
            if (transpositionTable[hash] !== undefined) {
                return transpositionTable[hash];
            }
            if (depth === 0) {
                let evalVal = evaluateBoard();
                transpositionTable[hash] = evalVal;
                return evalVal;
            }
            
            let activeColor = isMaximizing ? 'white' : 'black';
            let possibleMoves = [];
            
            for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                    let piece = chessBoard[r][c];
                    if (piece) {
                        let isMyPiece = activeColor === 'white' ? piece === piece.toUpperCase() : piece === piece.toLowerCase();
                        if (isMyPiece) {
                            let moves = getLegalMoves(r, c);
                            moves.forEach(m => {
                                possibleMoves.push({ from: {row: r, col: c}, to: m });
                            });
                        }
                    }
                }
            }
            
            if (possibleMoves.length === 0) {
                let finalVal;
                if (isKingInCheck(activeColor)) {
                    finalVal = isMaximizing ? -99999 + (2 - depth) : 99999 - (2 - depth);
                } else {
                    finalVal = 0;
                }
                transpositionTable[hash] = finalVal;
                return finalVal;
            }
            
            // Order moves to optimize Alpha-Beta pruning speed
            let orderedMoves = orderMoves(possibleMoves);
            
            if (isMaximizing) {
                let maxEval = -Infinity;
                for (let i = 0; i < orderedMoves.length; i++) {
                    let move = orderedMoves[i];
                    let origSrc = chessBoard[move.from.row][move.from.col];
                    let origDst = chessBoard[move.to.row][move.to.col];
                    
                    // Simulate En Passant pawn clearing
                    let isEP = origSrc.toLowerCase() === 'p' && origDst === "" && move.from.col !== move.to.col;
                    let epRow = move.from.row;
                    let epCol = move.to.col;
                    let epPiece = null;
                    if (isEP) {
                        epPiece = chessBoard[epRow][epCol];
                        chessBoard[epRow][epCol] = "";
                    }
                    
                    chessBoard[move.to.row][move.to.col] = origSrc;
                    chessBoard[move.from.row][move.from.col] = "";
                    
                    let evaluation = minimax(depth - 1, false, alpha, beta);
                    
                    chessBoard[move.from.row][move.from.col] = origSrc;
                    chessBoard[move.to.row][move.to.col] = origDst;
                    if (isEP) {
                        chessBoard[epRow][epCol] = epPiece;
                    }
                    
                    maxEval = Math.max(maxEval, evaluation);
                    alpha = Math.max(alpha, evaluation);
                    if (beta <= alpha) break;
                }
                transpositionTable[hash] = maxEval;
                return maxEval;
            } else {
                let minEval = Infinity;
                for (let i = 0; i < orderedMoves.length; i++) {
                    let move = orderedMoves[i];
                    let origSrc = chessBoard[move.from.row][move.from.col];
                    let origDst = chessBoard[move.to.row][move.to.col];
                    
                    // Simulate En Passant pawn clearing
                    let isEP = origSrc.toLowerCase() === 'p' && origDst === "" && move.from.col !== move.to.col;
                    let epRow = move.from.row;
                    let epCol = move.to.col;
                    let epPiece = null;
                    if (isEP) {
                        epPiece = chessBoard[epRow][epCol];
                        chessBoard[epRow][epCol] = "";
                    }
                    
                    chessBoard[move.to.row][move.to.col] = origSrc;
                    chessBoard[move.from.row][move.from.col] = "";
                    
                    let evaluation = minimax(depth - 1, true, alpha, beta);
                    
                    chessBoard[move.from.row][move.from.col] = origSrc;
                    chessBoard[move.to.row][move.to.col] = origDst;
                    if (isEP) {
                        chessBoard[epRow][epCol] = epPiece;
                    }
                    
                    minEval = Math.min(minEval, evaluation);
                    beta = Math.min(beta, evaluation);
                    if (beta <= alpha) break;
                }
                transpositionTable[hash] = minEval;
                return minEval;
            }
        }

        function triggerChessAI() {
            if (activeTurn !== 'aiPlayer') return;

            // Clear cache and tables for this search turn
            boardEvalCache = {};
            transpositionTable = {};

            // 1. Coded response for player's first move (Opening Book)
            if (playerFirstMove && !aiFirstMovePlayed) {
                aiFirstMovePlayed = true;
                const bookMove = chessFirstMoveBook[playerFirstMove] || chessFirstMoveBook["default"];
                if (bookMove) {
                    let fr = bookMove.from.row;
                    let fc = bookMove.from.col;
                    let tr = bookMove.to.row;
                    let tc = bookMove.to.col;
                    
                    // Verify if this book move is legal
                    let legal = getLegalMoves(fr, fc).some(m => m.row === tr && m.col === tc);
                    if (legal) {
                        executeMove(fr, fc, tr, tc);
                        addLog(`AI moved piece to row ${tr + 1}, col ${tc + 1} (Book Response)`);
                        renderChessBoard();
                        
                        // Checkmate/stalemate checks for human player (White)
                        let oppColor = 'white';
                        let hasMoves = hasAnyLegalMoves(oppColor);
                        let inCheck = isKingInCheck(oppColor);
                        
                        if (!hasMoves) {
                            if (inCheck) {
                                showMatchWinner({ youWon: false, prizeCredits: 0, winnerName: "Practice Cyber AI" });
                            } else {
                                showMatchWinner({ youWon: false, prizeCredits: 0, winnerName: "Draw (Stalemate)" });
                            }
                            return;
                        }
                        
                        activeTurn = 'localPlayer';
                        updateTurnHUD();
                        return;
                    }
                }
            }

            // Mark first move as played (even if no book move was executed due to custom setups)
            aiFirstMovePlayed = true;
            
            let possibleMoves = [];
            for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                    let piece = chessBoard[r][c];
                    if (piece && piece === piece.toLowerCase()) {
                        let moves = getLegalMoves(r, c);
                        moves.forEach(m => {
                            possibleMoves.push({ from: {row: r, col: c}, to: m });
                        });
                    }
                }
            }
            
            if (possibleMoves.length === 0) {
                let inCheck = isKingInCheck('black');
                if (inCheck) {
                    awardAIVictoryCredits();
                    showMatchWinner({ youWon: true, prizeCredits: 2, winnerName: playerNickname });
                } else {
                    showMatchWinner({ youWon: false, prizeCredits: 0, winnerName: "Draw (Stalemate)" });
                }
                return;
            }
            
            // Randomize moves of equal evaluation to keep play dynamic
            possibleMoves.sort(() => Math.random() - 0.5);
            
            let bestMove = null;
            let bestValue = Infinity; // Black wants to minimize
            
            // Depth based on AI difficulty: extreme=4, hard=3, medium=2, easy=1
            let aiDepth = currentAIDifficulty === 'extreme' ? 4 : 
                          (currentAIDifficulty === 'hard' ? 3 : 
                          (currentAIDifficulty === 'medium' ? 2 : 1));
            // Easy AI: 45% chance of random move. Medium: 25% chance.
            let playRandomMove = (currentAIDifficulty === 'easy' && Math.random() < 0.45) ||
                                 (currentAIDifficulty === 'medium' && Math.random() < 0.25);

            possibleMoves.forEach(move => {
                let origSrc = chessBoard[move.from.row][move.from.col];
                let origDst = chessBoard[move.to.row][move.to.col];
                
                // Simulate castling rook relocation in minimax if it is a castle move
                let isCastle = origSrc.toLowerCase() === 'k' && Math.abs(move.from.col - move.to.col) === 2;
                let rookSrcCol, rookDstCol;
                let origRookPiece;
                if (isCastle) {
                    if (move.to.col === 6) {
                        rookSrcCol = 7; rookDstCol = 5;
                    } else {
                        rookSrcCol = 0; rookDstCol = 3;
                    }
                    origRookPiece = chessBoard[move.from.row][rookSrcCol];
                    chessBoard[move.from.row][rookDstCol] = origRookPiece;
                    chessBoard[move.from.row][rookSrcCol] = "";
                }
                
                chessBoard[move.to.row][move.to.col] = origSrc;
                chessBoard[move.from.row][move.from.col] = "";
                
                // Add a small random perturbation (+/- 15 points) to the minimax score to play differently every time
                let val = playRandomMove
                    ? (Math.random() * 1000 - 500)
                    : minimax(aiDepth, true, -Infinity, Infinity) + (Math.random() * 30 - 15);
                
                chessBoard[move.from.row][move.from.col] = origSrc;
                chessBoard[move.to.row][move.to.col] = origDst;
                if (isCastle) {
                    chessBoard[move.from.row][rookSrcCol] = origRookPiece;
                    chessBoard[move.from.row][rookDstCol] = "";
                }
                
                if (val < bestValue) {
                    bestValue = val;
                    bestMove = move;
                }
            });
            
            if (bestMove) {
                let fr = bestMove.from.row;
                let fc = bestMove.from.col;
                let tr = bestMove.to.row;
                let tc = bestMove.to.col;
                
                executeMove(fr, fc, tr, tc);
                addLog(`AI moved piece to row ${tr + 1}, col ${tc + 1}`);
                
                renderChessBoard();
                
                // Checkmate/stalemate checks for human player (White)
                let oppColor = 'white';
                let hasMoves = hasAnyLegalMoves(oppColor);
                let inCheck = isKingInCheck(oppColor);
                
                if (!hasMoves) {
                    if (inCheck) {
                        showMatchWinner({ youWon: false, prizeCredits: 0, winnerName: "Practice Cyber AI" });
                    } else {
                        showMatchWinner({ youWon: false, prizeCredits: 0, winnerName: "Draw (Stalemate)" });
                    }
                    return;
                }
                
                activeTurn = 'localPlayer';
                updateTurnHUD();
            }
        }

        function getValidMoves(r, c, skipCastling = false) {
            let moves = [];
            let pieceChar = chessBoard[r][c];
            if (!pieceChar) return moves;
            
            let piece = pieceChar.toLowerCase();
            let isWhite = pieceChar === pieceChar.toUpperCase();
            let selfColor = isWhite ? 'white' : 'black';
            
            // Sliding pieces directions
            const rookDirs = [
                {dr: 1, dc: 0}, {dr: -1, dc: 0}, {dr: 0, dc: 1}, {dr: 0, dc: -1}
            ];
            const bishopDirs = [
                {dr: 1, dc: 1}, {dr: 1, dc: -1}, {dr: -1, dc: 1}, {dr: -1, dc: -1}
            ];
            
            if (piece === 'r' || piece === 'q') {
                rookDirs.forEach(d => {
                    let step = 1;
                    while (true) {
                        let nr = r + d.dr * step;
                        let nc = c + d.dc * step;
                        if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) break;
                        
                        let target = chessBoard[nr][nc];
                        if (!target) {
                            moves.push({ row: nr, col: nc });
                        } else {
                            let targetColor = target === target.toUpperCase() ? 'white' : 'black';
                            if (targetColor !== selfColor) {
                                moves.push({ row: nr, col: nc });
                            }
                            break; // Blocked by this piece (cannot jump)
                        }
                        step++;
                    }
                });
            }
            
            if (piece === 'b' || piece === 'q') {
                bishopDirs.forEach(d => {
                    let step = 1;
                    while (true) {
                        let nr = r + d.dr * step;
                        let nc = c + d.dc * step;
                        if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) break;
                        
                        let target = chessBoard[nr][nc];
                        if (!target) {
                            moves.push({ row: nr, col: nc });
                        } else {
                            let targetColor = target === target.toUpperCase() ? 'white' : 'black';
                            if (targetColor !== selfColor) {
                                moves.push({ row: nr, col: nc });
                            }
                            break; // Blocked by this piece (cannot jump)
                        }
                        step++;
                    }
                });
            }
            
            if (piece === 'n') {
                const knightOffsets = [
                    {dr: 2, dc: 1}, {dr: 2, dc: -1}, {dr: -2, dc: 1}, {dr: -2, dc: -1},
                    {dr: 1, dc: 2}, {dr: 1, dc: -2}, {dr: -1, dc: 2}, {dr: -1, dc: -2}
                ];
                knightOffsets.forEach(o => {
                    let nr = r + o.dr;
                    let nc = c + o.dc;
                    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
                        let target = chessBoard[nr][nc];
                        if (!target) {
                            moves.push({ row: nr, col: nc });
                        } else {
                            let targetColor = target === target.toUpperCase() ? 'white' : 'black';
                            if (targetColor !== selfColor) {
                                moves.push({ row: nr, col: nc });
                            }
                        }
                    }
                });
            }
            
            if (piece === 'k') {
                for (let dr = -1; dr <= 1; dr++) {
                    for (let dc = -1; dc <= 1; dc++) {
                        if (dr === 0 && dc === 0) continue;
                        let nr = r + dr;
                        let nc = c + dc;
                        if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
                            let target = chessBoard[nr][nc];
                            if (!target) {
                                moves.push({ row: nr, col: nc });
                            } else {
                                let targetColor = target === target.toUpperCase() ? 'white' : 'black';
                                if (targetColor !== selfColor) {
                                    moves.push({ row: nr, col: nc });
                                }
                            }
                        }
                    }
                }
                
                // Add Castling moves
                if (!skipCastling) {
                    let color = selfColor;
                    let kingMoved = color === 'white' ? hasMoved.whiteKing : hasMoved.blackKing;
                    if (!kingMoved && !isKingInCheck(color)) {
                        let rank = color === 'white' ? 7 : 0;
                        let rookPiece = color === 'white' ? 'R' : 'r';
                        
                        // King-side Castling (short)
                        let rookHMoved = color === 'white' ? hasMoved.whiteRookH : hasMoved.blackRookH;
                        if (!rookHMoved && chessBoard[rank][7] === rookPiece) {
                            if (chessBoard[rank][5] === "" && chessBoard[rank][6] === "") {
                                if (!isSquareUnderAttack(rank, 5, color) && !isSquareUnderAttack(rank, 6, color)) {
                                    moves.push({ row: rank, col: 6 });
                                }
                            }
                        }
                        
                        // Queen-side Castling (long)
                        let rookAMoved = color === 'white' ? hasMoved.whiteRookA : hasMoved.blackRookA;
                        if (!rookAMoved && chessBoard[rank][0] === rookPiece) {
                            if (chessBoard[rank][1] === "" && chessBoard[rank][2] === "" && chessBoard[rank][3] === "") {
                                if (!isSquareUnderAttack(rank, 3, color) && !isSquareUnderAttack(rank, 2, color)) {
                                    moves.push({ row: rank, col: 2 });
                                }
                            }
                        }
                    }
                }
            }
            
            if (piece === 'p') {
                let dir = isWhite ? -1 : 1;
                // Single step forward
                let nr = r + dir;
                if (nr >= 0 && nr < 8) {
                    if (!chessBoard[nr][c]) {
                        moves.push({ row: nr, col: c });
                        // Double step forward from starting rank
                        let startRank = isWhite ? 6 : 1;
                        if (r === startRank) {
                            let nnr = r + 2 * dir;
                            if (!chessBoard[nnr][c]) {
                                moves.push({ row: nnr, col: c });
                            }
                        }
                    }
                    // Diagonal captures & En Passant
                    for (let dc of [-1, 1]) {
                        let nc = c + dc;
                        if (nc >= 0 && nc < 8) {
                            let target = chessBoard[nr][nc];
                            if (target) {
                                let targetColor = target === target.toUpperCase() ? 'white' : 'black';
                                if (targetColor !== selfColor) {
                                    moves.push({ row: nr, col: nc });
                                }
                            } else if (enPassantTarget && enPassantTarget.row === nr && enPassantTarget.col === nc) {
                                // Check that our pawn is on the correct rank (row 3 for white, row 4 for black)
                                let requiredRank = isWhite ? 3 : 4;
                                if (r === requiredRank) {
                                    moves.push({ row: nr, col: nc });
                                }
                            }
                        }
                    }
                }
            }
            
            return moves;
        }



        // ==========================================
        // 2. LUDO MULTIPLAYER & AI CLIENT
        // ==========================================
