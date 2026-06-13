        let ludoCanvas = document.getElementById('ludoView');
        let ludoCtx = ludoCanvas.getContext('2d');
        let diceValue = null;
        let ludoTokens = {
            red: [-1, -1, -1, -1], green: [-1, -1, -1, -1], yellow: [-1, -1, -1, -1], blue: [-1, -1, -1, -1]
        };
        const tokenColors = {
            red: '#ff0055', green: '#00ff87', yellow: '#ffcc00', blue: '#00b8ff'
        };

        const ludoTrack = [
            {r:6, c:1}, {r:6, c:2}, {r:6, c:3}, {r:6, c:4}, {r:6, c:5},
            {r:5, c:6}, {r:4, c:6}, {r:3, c:6}, {r:2, c:6}, {r:1, c:6}, {r:0, c:6},
            {r:0, c:7},
            {r:0, c:8}, {r:1, c:8}, {r:2, c:8}, {r:3, c:8}, {r:4, c:8}, {r:5, c:8},
            {r:6, c:9}, {r:6, c:10}, {r:6, c:11}, {r:6, c:12}, {r:6, c:13}, {r:6, c:14},
            {r:7, c:14},
            {r:8, c:14}, {r:8, c:13}, {r:8, c:12}, {r:8, c:11}, {r:8, c:10}, {r:8, c:9},
            {r:9, c:8}, {r:10, c:8}, {r:11, c:8}, {r:12, c:8}, {r:13, c:8}, {r:14, c:8},
            {r:14, c:7},
            {r:14, c:6}, {r:13, c:6}, {r:12, c:6}, {r:11, c:6}, {r:10, c:6}, {r:9, c:6},
            {r:8, c:5}, {r:8, c:4}, {r:8, c:3}, {r:8, c:2}, {r:8, c:1}, {r:8, c:0},
            {r:7, c:0},
            {r:6, c:0}
        ];

        function initializeLudo(data) {
            ludoCanvas.style.display = 'block';
            
            ludoTokens = {
                red: [-1, -1, -1, -1],
                green: [-1, -1, -1, -1],
                yellow: [-1, -1, -1, -1],
                blue: [-1, -1, -1, -1]
            };
            diceValue = null;
            drawLudoBoard();
            addLog("Ludo Arena initialized. Roll die to advance tokens!");
            
            socket.on('ludo_dice_rolled', (data) => {
                CyberSynth.playDice();
                diceValue = data.value;
                drawLudoBoard();
                addLog(`${myTeamList[data.player].name} rolled a ${data.value}!`);
                
                if (data.player === socket.id) {
                    let color = playerRole;
                    if (!hasLudoLegalMoves(color, diceValue)) {
                        addLog("No legal moves! Passing turn.");
                        setTimeout(() => {
                            socket.emit('ludo_move_token', { tokenIndex: -1 });
                        }, 1200);
                    }
                }
            });
            
            socket.on('ludo_token_moved', (data) => {
                let color = myTeamList[data.player].role;
                if (data.tokenIndex !== -1) {
                    CyberSynth.playMove();
                    let idx = data.tokenIndex;
                    let val = data.diceValue;
                    
                    let pos = ludoTokens[color][idx];
                    if (pos === -1 && val === 6) {
                        ludoTokens[color][idx] = 0;
                        addLog(`${myTeamList[data.player].name} released token ${idx + 1}!`);
                    } else {
                        ludoTokens[color][idx] += val;
                        addLog(`${myTeamList[data.player].name} moved token ${idx + 1} by ${val} spaces.`);
                    }
                    checkLudoCapture(color, ludoTokens[color][idx]);
                } else {
                    addLog(`${myTeamList[data.player].name} passed turn.`);
                }
                
                drawLudoBoard();
                diceValue = null;
                activeTurn = data.nextTurn;
                updateTurnHUD();
                
                if (ludoTokens[color] && ludoTokens[color].every(p => p === 57)) {
                    if (data.player === socket.id) {
                        socket.emit('declare_victory');
                    }
                }
            });
        }

        function initializeLocalLudo() {
            ludoCanvas.style.display = 'block';
            // AI mode: 1 human (red) vs 1 AI (green). Pass & Play: use ludoActivePlayers.
            let activeColors = isAIGame ? ['red', 'green'] : ludoActivePlayers;
            ludoTokens = {
                red:    activeColors.includes('red')    ? [-1, -1, -1, -1] : null,
                green:  activeColors.includes('green')  ? [-1, -1, -1, -1] : null,
                yellow: activeColors.includes('yellow') ? [-1, -1, -1, -1] : null,
                blue:   activeColors.includes('blue')   ? [-1, -1, -1, -1] : null
            };
            diceValue = null;
            activeTurn = 'localPlayer';
            drawLudoBoard();
            if (isAIGame) {
                addLog(`You play as RED. AI plays as GREEN [${currentAIDifficulty.toUpperCase()}]. Roll the die!`);
            } else {
                let names = activeColors.map(c => c.toUpperCase()).join(', ');
                addLog(`${ludoPlayerCount}-Player Ludo: ${names}. RED goes first. Roll the die!`);
            }
        }

        function drawLudoBoard() {
            ludoCtx.clearRect(0,0,520,520);
            let S = 520 / 15;

            // ── BACKGROUND ─────────────────────────────────────
            ludoCtx.fillStyle = '#ffffff';
            ludoCtx.fillRect(0, 0, 520, 520);

            // ── HOME QUADRANTS (Corner houses with thick borders) ──
            // Red (top-left)
            ludoCtx.fillStyle = '#e8002d';
            ludoCtx.fillRect(0, 0, S*6, S*6);
            ludoCtx.fillStyle = '#ffffff';
            ludoCtx.fillRect(S*1, S*1, S*4, S*4);

            // Green (top-right)
            ludoCtx.fillStyle = '#00a550';
            ludoCtx.fillRect(S*9, 0, S*6, S*6);
            ludoCtx.fillStyle = '#ffffff';
            ludoCtx.fillRect(S*10, S*1, S*4, S*4);

            // Yellow (bottom-right)
            ludoCtx.fillStyle = '#ffd700';
            ludoCtx.fillRect(S*9, S*9, S*6, S*6);
            ludoCtx.fillStyle = '#ffffff';
            ludoCtx.fillRect(S*10, S*10, S*4, S*4);

            // Blue (bottom-left)
            ludoCtx.fillStyle = '#0057b8';
            ludoCtx.fillRect(0, S*9, S*6, S*6);
            ludoCtx.fillStyle = '#ffffff';
            ludoCtx.fillRect(S*1, S*10, S*4, S*4);

            // ── TOKEN YARD CIRCLES inside each house white square ──
            const yardPositions = {
                red:    [{cx:S*2,cy:S*2},{cx:S*4,cy:S*2},{cx:S*2,cy:S*4},{cx:S*4,cy:S*4}],
                green:  [{cx:S*11,cy:S*2},{cx:S*13,cy:S*2},{cx:S*11,cy:S*4},{cx:S*13,cy:S*4}],
                yellow: [{cx:S*11,cy:S*11},{cx:S*13,cy:S*11},{cx:S*11,cy:S*13},{cx:S*13,cy:S*13}],
                blue:   [{cx:S*2,cy:S*11},{cx:S*4,cy:S*11},{cx:S*2,cy:S*13},{cx:S*4,cy:S*13}]
            };
            const yardColors = { red:'#e8002d', green:'#00a550', yellow:'#ffd700', blue:'#0057b8' };
            for (let col in yardPositions) {
                yardPositions[col].forEach(p => {
                    ludoCtx.beginPath();
                    ludoCtx.arc(p.cx, p.cy, S*0.55, 0, Math.PI*2);
                    ludoCtx.fillStyle = yardColors[col];
                    ludoCtx.fill();
                    ludoCtx.strokeStyle = '#000000';
                    ludoCtx.lineWidth = 1.5;
                    ludoCtx.stroke();
                });
            }

            // ── PATH CELLS (the cross area) ──────────────
            ludoCtx.fillStyle = '#ffffff';
            for(let r=0; r<15; r++) {
                for(let c=0; c<15; c++) {
                    if ((r>=6 && r<=8) || (c>=6 && c<=8)) {
                        if (r>=6 && r<=8 && c>=6 && c<=8) continue; // center home space
                        ludoCtx.fillRect(c*S, r*S, S, S);
                    }
                }
            }

            // ── COLORED HOME COLUMNS (leads straight to center) ──
            // Red home column (left)
            for(let c=1;c<=5;c++) { ludoCtx.fillStyle='#e8002d'; ludoCtx.fillRect(c*S,7*S,S,S); }
            // Green home column (top)
            for(let r=1;r<=5;r++) { ludoCtx.fillStyle='#00a550'; ludoCtx.fillRect(7*S,r*S,S,S); }
            // Yellow home column (right)
            for(let c=9;c<=13;c++) { ludoCtx.fillStyle='#ffd700'; ludoCtx.fillRect(c*S,7*S,S,S); }
            // Blue home column (bottom)
            for(let r=9;r<=13;r++) { ludoCtx.fillStyle='#0057b8'; ludoCtx.fillRect(7*S,r*S,S,S); }

            // ── STARTING CELLS (solid color entry cells) ──────────
            ludoCtx.fillStyle='#e8002d'; ludoCtx.fillRect(1*S,6*S,S,S); // Red start
            ludoCtx.fillStyle='#00a550'; ludoCtx.fillRect(8*S,1*S,S,S); // Green start
            ludoCtx.fillStyle='#ffd700'; ludoCtx.fillRect(13*S,8*S,S,S); // Yellow start
            ludoCtx.fillStyle='#0057b8'; ludoCtx.fillRect(6*S,13*S,S,S); // Blue start

            // ── SAFE STAR CELLS (relocated to match reference image) ──
            const safeStars = [
                {r:8, c:2, color:'#0057b8'},  // Blue star in red quadrant
                {r:2, c:6, color:'#e8002d'},  // Red star in green quadrant
                {r:6, c:12, color:'#00a550'}, // Green star in yellow quadrant
                {r:12, c:8, color:'#ffd700'}  // Yellow star in blue quadrant
            ];
            safeStars.forEach(star => {
                let cx = (star.c + 0.5)*S, cy = (star.r + 0.5)*S;
                ludoCtx.save();
                ludoCtx.translate(cx, cy);
                ludoCtx.fillStyle = star.color;
                ludoCtx.font = `bold ${Math.round(S*0.75)}px sans-serif`;
                ludoCtx.textAlign = 'center';
                ludoCtx.textBaseline = 'middle';
                ludoCtx.fillText('★', 0, 0);
                ludoCtx.restore();
            });

            // ── HOME ENTRY ARROWS (colored arrows pointing to home paths) ──
            const homeArrows = [
                {r:7, c:0, color:'#e8002d', text:'→'},
                {r:0, c:7, color:'#00a550', text:'↓'},
                {r:7, c:14, color:'#ffd700', text:'←'},
                {r:14, c:7, color:'#0057b8', text:'↑'}
            ];
            homeArrows.forEach(arr => {
                let cx = (arr.c + 0.5)*S, cy = (arr.r + 0.5)*S;
                ludoCtx.save();
                ludoCtx.translate(cx, cy);
                ludoCtx.fillStyle = arr.color;
                ludoCtx.font = `bold ${Math.round(S*0.8)}px sans-serif`;
                ludoCtx.textAlign = 'center';
                ludoCtx.textBaseline = 'middle';
                ludoCtx.fillText(arr.text, 0, 0);
                ludoCtx.restore();
            });

            // ── CENTER HOME TRIANGLES ────────────────────────────
            ludoCtx.lineWidth = 1.5; ludoCtx.strokeStyle = '#000000';
            // Green (top)
            ludoCtx.beginPath(); ludoCtx.moveTo(S*6,S*6); ludoCtx.lineTo(S*9,S*6); ludoCtx.lineTo(S*7.5,S*7.5); ludoCtx.closePath();
            ludoCtx.fillStyle='#00a550'; ludoCtx.fill(); ludoCtx.stroke();
            // Yellow (right)
            ludoCtx.beginPath(); ludoCtx.moveTo(S*9,S*6); ludoCtx.lineTo(S*9,S*9); ludoCtx.lineTo(S*7.5,S*7.5); ludoCtx.closePath();
            ludoCtx.fillStyle='#ffd700'; ludoCtx.fill(); ludoCtx.stroke();
            // Blue (bottom)
            ludoCtx.beginPath(); ludoCtx.moveTo(S*9,S*9); ludoCtx.lineTo(S*6,S*9); ludoCtx.lineTo(S*7.5,S*7.5); ludoCtx.closePath();
            ludoCtx.fillStyle='#0057b8'; ludoCtx.fill(); ludoCtx.stroke();
            // Red (left)
            ludoCtx.beginPath(); ludoCtx.moveTo(S*6,S*9); ludoCtx.lineTo(S*6,S*6); ludoCtx.lineTo(S*7.5,S*7.5); ludoCtx.closePath();
            ludoCtx.fillStyle='#e8002d'; ludoCtx.fill(); ludoCtx.stroke();

            // ── GRID LINES ───────────────────────────────────────
            ludoCtx.strokeStyle = 'rgba(0,0,0,0.3)';
            ludoCtx.lineWidth = 1;
            for(let r=0; r<15; r++) {
                for(let c=0; c<15; c++) {
                    if ((r>=6 && r<=8) || (c>=6 && c<=8)) {
                        if (r>=6 && r<=8 && c>=6 && c<=8) continue;
                        ludoCtx.strokeRect(c*S, r*S, S, S);
                    }
                }
            }

            // ── OUTER THICK BORDER ────────────────────────────────────
            ludoCtx.strokeStyle = '#000000';
            ludoCtx.lineWidth = 6;
            // Home quadrant borders
            ludoCtx.strokeRect(0, 0, S*6, S*6);
            ludoCtx.strokeRect(S*9, 0, S*6, S*6);
            ludoCtx.strokeRect(S*9, S*9, S*6, S*6);
            ludoCtx.strokeRect(0, S*9, S*6, S*6);
            // Cross borders
            ludoCtx.strokeRect(S*6, 0, S*3, S*6);
            ludoCtx.strokeRect(S*9, S*6, S*6, S*3);
            ludoCtx.strokeRect(S*6, S*9, S*3, S*6);
            ludoCtx.strokeRect(0, S*6, S*6, S*3);

            // Full outer frame
            ludoCtx.lineWidth = 8;
            ludoCtx.strokeRect(0, 0, 520, 520);

            drawLudoDice(S);
            drawLudoTokens(S);
        }



        function getActiveLudoColor() {
            if (isAIGame) {
                if (activeTurn === 'localPlayer') return 'red';
                if (activeTurn === 'aiPlayerGreen') return 'green';
                if (activeTurn === 'aiPlayerYellow') return 'yellow';
                if (activeTurn === 'aiPlayerBlue') return 'blue';
            } else {
                if (myTeamList && myTeamList[activeTurn]) {
                    return myTeamList[activeTurn].role;
                }
            }
            return 'red';
        }

        function drawLudoDice(S) {
            ludoCtx.save();
            let dx = S * 6.5; let dy = S * 6.5; let dSize = S * 2;
            
            let activeColor = getActiveLudoColor();
            if (activeColor === 'green') {
                ludoCtx.fillStyle = '#00ff87'; // Green background for Green chance
                ludoCtx.strokeStyle = '#ffffff';
            } else if (activeColor === 'red') {
                ludoCtx.fillStyle = '#ff0055';
                ludoCtx.strokeStyle = '#ffffff';
            } else if (activeColor === 'yellow') {
                ludoCtx.fillStyle = '#ffcc00';
                ludoCtx.strokeStyle = '#ffffff';
            } else if (activeColor === 'blue') {
                ludoCtx.fillStyle = '#00b8ff';
                ludoCtx.strokeStyle = '#ffffff';
            } else {
                ludoCtx.fillStyle = '#1e1a3a';
                ludoCtx.strokeStyle = '#00ff87';
            }
            ludoCtx.lineWidth = 3;
            let isMyTurn = (isAIGame || isPassAndPlay) ? (activeTurn === 'localPlayer') : (socket && activeTurn === socket.id);
            if (diceValue === null && !isRolling && isMyTurn) {
                ludoCtx.shadowColor = activeColor === 'green' ? '#00ff87' : (activeColor === 'red' ? '#ff0055' : (activeColor === 'yellow' ? '#ffcc00' : '#00b8ff'));
                ludoCtx.shadowBlur = 15;
            }
            ludoCtx.beginPath(); ludoCtx.roundRect(dx, dy, dSize, dSize, 12); ludoCtx.fill(); ludoCtx.stroke();
            ludoCtx.shadowBlur = 0;
            
            // Draw dots or roll prompt with high contrast
            let isLightBg = (activeColor === 'green' || activeColor === 'yellow');
            if (diceValue !== null) {
                ludoCtx.fillStyle = isLightBg ? '#0a0915' : '#ffffff';
                let cx = dx + dSize/2; let cy = dy + dSize/2; let r = 5;
                if (diceValue === 1) { drawDot(cx, cy, r); }
                else if (diceValue === 2) { drawDot(cx - 15, cy - 15, r); drawDot(cx + 15, cy + 15, r); }
                else if (diceValue === 3) { drawDot(cx - 15, cy - 15, r); drawDot(cx, cy, r); drawDot(cx + 15, cy + 15, r); }
                else if (diceValue === 4) { drawDot(cx - 15, cy - 15, r); drawDot(cx + 15, cy - 15, r); drawDot(cx - 15, cy + 15, r); drawDot(cx + 15, cy + 15, r); }
                else if (diceValue === 5) { drawDot(cx - 15, cy - 15, r); drawDot(cx + 15, cy - 15, r); drawDot(cx, cy, r); drawDot(cx - 15, cy + 15, r); drawDot(cx + 15, cy + 15, r); }
                else if (diceValue === 6) { drawDot(cx - 15, cy - 15, r); drawDot(cx + 15, cy - 15, r); drawDot(cx - 15, cy, r); drawDot(cx + 15, cy, r); drawDot(cx - 15, cy + 15, r); drawDot(cx + 15, cy + 15, r); }
            } else {
                ludoCtx.fillStyle = isLightBg ? '#0a0915' : 'rgba(255,255,255,0.8)';
                ludoCtx.font = 'bold 11px inherit'; ludoCtx.textAlign = 'center';
                ludoCtx.fillText("CLICK", dx + dSize/2, dy + dSize/2 - 6);
                ludoCtx.fillText("TO ROLL", dx + dSize/2, dy + dSize/2 + 10);
            }
            ludoCtx.restore();
        }

        function drawDot(x, y, r) {
            ludoCtx.beginPath(); ludoCtx.arc(x, y, r, 0, Math.PI*2); ludoCtx.fill();
        }

        function drawLudoTokens(S) {
            // Collect all tokens that are currently active
            let activeTokensList = [];
            for (let color in ludoTokens) {
                if (!ludoTokens[color]) continue;
                let positions = ludoTokens[color];
                let baseColor = tokenColors[color];
                
                positions.forEach((pos, idx) => {
                    let coords = getLudoTokenCoords(color, idx, pos);
                    activeTokensList.push({
                        color: color,
                        idx: idx,
                        pos: pos,
                        cx: coords.x,
                        cy: coords.y,
                        key: `${Math.round(coords.x)},${Math.round(coords.y)}`
                    });
                });
            }

            // Group by key (cell center) to offset overlapping tokens on the track (pos >= 0)
            let groups = {};
            activeTokensList.forEach(t => {
                if (t.pos === -1) {
                    // In yard: no grouping, draw exactly in center of its yard circle
                    t.finalX = t.cx;
                    t.finalY = t.cy;
                    t.scale = 1.0;
                } else {
                    if (!groups[t.key]) groups[t.key] = [];
                    groups[t.key].push(t);
                }
            });

            // Calculate offsets for grouped tokens on cells
            for (let key in groups) {
                let list = groups[key];
                let count = list.length;
                if (count === 1) {
                    list[0].finalX = list[0].cx;
                    list[0].finalY = list[0].cy;
                    list[0].scale = 1.0;
                } else {
                    // Symmetrical placement: scale down slightly and position in a circle
                    let radiusOffset = count <= 2 ? 6 : (count <= 4 ? 8 : 10);
                    let pawnScale = count <= 2 ? 0.9 : (count <= 4 ? 0.75 : 0.6);
                    list.forEach((t, i) => {
                        let angle = (i * 2 * Math.PI / count) - Math.PI / 2;
                        t.finalX = t.cx + Math.cos(angle) * radiusOffset;
                        t.finalY = t.cy + Math.sin(angle) * radiusOffset;
                        t.scale = pawnScale;
                    });
                }
            }

            // Draw each token at its final position and scale
            activeTokensList.forEach(t => {
                let baseColor = tokenColors[t.color];
                let radius = 14 * t.scale;
                let innerRadius = 5 * t.scale;

                ludoCtx.save();
                ludoCtx.shadowBlur = 10;
                ludoCtx.shadowColor = baseColor;
                ludoCtx.fillStyle = baseColor;
                ludoCtx.strokeStyle = '#ffffff';
                ludoCtx.lineWidth = 2.5 * t.scale;

                ludoCtx.beginPath();
                ludoCtx.arc(t.finalX, t.finalY, radius, 0, Math.PI * 2);
                ludoCtx.fill();
                ludoCtx.stroke();

                ludoCtx.fillStyle = '#ffffff';
                ludoCtx.beginPath();
                ludoCtx.arc(t.finalX, t.finalY, innerRadius, 0, Math.PI * 2);
                ludoCtx.fill();

                ludoCtx.restore();
            });
        }

        function getLudoTokenCoords(color, idx, pos) {
            let S = 520 / 15;
            if (pos === -1) {
                let offsets = [
                    {x: S*2, y: S*2}, {x: S*4, y: S*2},
                    {x: S*2, y: S*4}, {x: S*4, y: S*4}
                ];
                let base = {x: 0, y: 0};
                if (color === 'red') { base.x = 0; base.y = 0; }
                else if (color === 'green') { base.x = S*9; base.y = 0; }
                else if (color === 'yellow') { base.x = S*9; base.y = S*9; }
                else if (color === 'blue') { base.x = 0; base.y = S*9; }
                return { x: base.x + offsets[idx].x, y: base.y + offsets[idx].y };
            }
            if (pos === 57) return { x: 260, y: 260 };
            if (pos >= 51 && pos <= 56) {
                let step = pos - 51;
                let r, c;
                if (color === 'red') { r = 7; c = 1 + step; }
                else if (color === 'green') { r = 1 + step; c = 7; }
                else if (color === 'yellow') { r = 7; c = 13 - step; }
                else if (color === 'blue') { r = 13 - step; c = 7; }
                return { x: c*S + S/2, y: r*S + S/2 };
            }
            let startIdx = 0;
            if (color === 'red') startIdx = 0;
            else if (color === 'green') startIdx = 13;
            else if (color === 'yellow') startIdx = 26;
            else if (color === 'blue') startIdx = 39;
            
            let trackIdx = (startIdx + pos) % 52;
            let cell = ludoTrack[trackIdx];
            return { x: cell.c*S + S/2, y: cell.r*S + S/2 };
        }

        ludoCanvas.onclick = function(e) {
            let rect = ludoCanvas.getBoundingClientRect();
            let scaleX = 520 / rect.width;
            let scaleY = 520 / rect.height;
            let x = (e.clientX - rect.left) * scaleX;
            let y = (e.clientY - rect.top) * scaleY;
            let S = 520 / 15;
            
            let dx = S * 6.5; let dy = S * 6.5; let dSize = S * 2;
            if (x >= dx && x <= dx + dSize && y >= dy && y <= dy + dSize) {
                rollLudoDie();
                return;
            }
            
            let isMyTurn = (isAIGame || isPassAndPlay) ? (activeTurn === 'localPlayer') : (socket && activeTurn === socket.id);
            if (!isMyTurn || diceValue === null) return;
            
            let myColor = isPassAndPlay ? playerRole : (isAIGame ? 'red' : playerRole);
            let positions = ludoTokens[myColor];
            
            // Touch/Click tolerance: find closest token within 30 pixels (up from 18)
            let bestIdx = -1;
            let bestD = Infinity;
            
            for(let i=0; i<4; i++) {
                let coords = getLudoTokenCoords(myColor, i, positions[i]);
                let d = Math.sqrt((x - coords.x)**2 + (y - coords.y)**2);
                if (d < 30) {
                    if (d < bestD) {
                        bestD = d;
                        bestIdx = i;
                    }
                }
            }
            
            if (bestIdx !== -1) {
                moveLudoToken(myColor, bestIdx);
            }
        };

        // Bypass mobile touch delay for Ludo canvas
        ludoCanvas.addEventListener('touchstart', (e) => {
            if (e.touches.length > 0) {
                let touch = e.touches[0];
                let mockEvent = {
                    clientX: touch.clientX,
                    clientY: touch.clientY
                };
                ludoCanvas.onclick(mockEvent);
                e.preventDefault();
            }
        }, { passive: false });

        let isRolling = false;
        function rollLudoDie() {
            if (isRolling) return;
            let isMyTurn = (isAIGame || isPassAndPlay) ? (activeTurn === 'localPlayer') : (socket && activeTurn === socket.id);
            if (!isMyTurn || diceValue !== null) return;
            
            CyberSynth.playDice();
            isRolling = true;
            let count = 0;
            let interval = setInterval(() => {
                diceValue = Math.floor(1 + Math.random() * 6);
                drawLudoBoard();
                count++;
                if (count > 6) {
                    clearInterval(interval);
                    isRolling = false;
                    
                    if (isPassAndPlay) {
                        diceValue = Math.floor(1 + Math.random() * 6);
                        drawLudoBoard();
                        addLog(`${playerRole.toUpperCase()} Player rolled a ${diceValue}!`);
                        
                        if (!hasLudoLegalMoves(playerRole, diceValue)) {
                            addLog("No legal moves! Turn passes.");
                            setTimeout(() => {
                                diceValue = null;
                                passLudoTurn();
                            }, 1200);
                        }
                    } else if (isAIGame) {
                        diceValue = Math.floor(1 + Math.random() * 6);
                        drawLudoBoard();
                        addLog(`You rolled a ${diceValue}!`);
                        
                        let myColor = 'red';
                        if (!hasLudoLegalMoves(myColor, diceValue)) {
                            addLog("No legal moves! Turn passes.");
                            setTimeout(() => {
                                diceValue = null;
                                passLudoTurn();
                            }, 1200);
                        }
                    } else {
                        socket.emit('ludo_roll_dice');
                    }
                }
            }, 80);
        }

        function hasLudoLegalMoves(color, val) {
            let positions = ludoTokens[color];
            return positions.some((pos) => {
                if (pos === -1 && val === 6) return true;
                if (pos !== -1 && pos + val <= 57) return true;
                return false;
            });
        }

        function moveLudoToken(color, idx) {
            let pos = ludoTokens[color][idx];
            let val = diceValue;
            if (pos === -1 && val !== 6) return;
            if (pos !== -1 && pos + val > 57) return;
            
            CyberSynth.playMove();
            
            if (isPassAndPlay) {
                if (pos === -1 && val === 6) {
                    ludoTokens[color][idx] = 0;
                    addLog(`${color.toUpperCase()} released token ${idx + 1}!`);
                } else {
                    ludoTokens[color][idx] += val;
                    addLog(`${color.toUpperCase()} advanced token ${idx + 1} by ${val} spaces.`);
                }
                
                checkLudoCapture(color, ludoTokens[color][idx]);
                drawLudoBoard();
                diceValue = null;
                
                if (ludoTokens[color].every(p => p === 57)) {
                    showMatchWinner({ youWon: true, prizeCredits: 0, winnerName: `Player ${color.toUpperCase()}` });
                    return;
                }
                
                if (val === 6) {
                    addLog(`${color.toUpperCase()} rolled a 6! Roll again.`);
                    updateTurnHUD();
                } else {
                    passLudoTurn();
                }
            } else if (isAIGame) {
                if (pos === -1 && val === 6) {
                    ludoTokens[color][idx] = 0;
                    addLog(`Token ${idx + 1} entered the arena!`);
                } else {
                    ludoTokens[color][idx] += val;
                    addLog(`Token ${idx + 1} advanced ${val} spaces.`);
                }
                
                checkLudoCapture(color, ludoTokens[color][idx]);
                drawLudoBoard();
                diceValue = null;
                
                if (ludoTokens[color].every(p => p === 57)) {
                    awardAIVictoryCredits();
                    showMatchWinner({ youWon: true, prizeCredits: 2, winnerName: playerNickname });
                    return;
                }
                
                if (val === 6) {
                    addLog("You rolled a 6! Roll again.");
                    updateTurnHUD();
                } else {
                    passLudoTurn();
                }
            } else {
                socket.emit('ludo_move_token', { tokenIndex: idx });
            }
        }

        function checkLudoCapture(color, targetPos) {
            if (targetPos === -1 || targetPos === 57 || targetPos >= 51) return;
            
            let startIdx = (color === 'red') ? 0 : (color === 'green' ? 13 : (color === 'yellow' ? 26 : 39));
            let targetTrackCell = (startIdx + targetPos) % 52;
            let cellCoords = ludoTrack[targetTrackCell];
            
            const safeCells = [
                {r: 6, c: 1}, {r: 2, c: 6}, {r: 1, c: 8}, {r: 6, c: 12},
                {r: 8, c: 13}, {r: 12, c: 8}, {r: 13, c: 6}, {r: 8, c: 2}
            ];
            let isSafe = safeCells.some(sc => sc.r === cellCoords.r && sc.c === cellCoords.c);
            if (isSafe) return;
            
            for (let oppColor in ludoTokens) {
                if (oppColor === color || ludoTokens[oppColor] === null) continue;
                let oppStart = (oppColor === 'red') ? 0 : (oppColor === 'green' ? 13 : (oppColor === 'yellow' ? 26 : 39));
                ludoTokens[oppColor].forEach((pos, idx) => {
                    if (pos !== -1 && pos < 51) {
                        let oppTrackCell = (oppStart + pos) % 52;
                        if (oppTrackCell === targetTrackCell) {
                            ludoTokens[oppColor][idx] = -1;
                            addLog(`💥 Captured ${oppColor.toUpperCase()} token ${idx + 1}! Sent back to yard.`);
                            CyberSynth.playCapture();
                        }
                    }
                });
            }
        }

        function passLudoTurn() {
            if (isPassAndPlay) {
                // Use only active players for turn cycling
                let currentIdx = ludoActivePlayers.indexOf(playerRole);
                let nextColor = ludoActivePlayers[(currentIdx + 1) % ludoActivePlayers.length];
                
                playerRole = nextColor;
                activeTurn = 'localPlayer';
                document.getElementById('activePlayerTag').innerText = `Player ${nextColor.toUpperCase()}`;
                document.getElementById('sidebarRoleDisplay').innerText = `Role: ${nextColor.toUpperCase()}`;
                addLog(`It is now ${nextColor.toUpperCase()}'s turn.`);
                
                updateTurnHUD();
                drawLudoBoard();
            } else {
                if (!isAIGame) return;
                // AI mode: only 2 players — red (human) and green (AI)
                if (activeTurn === 'localPlayer') {
                    // Human just went → AI (green) goes next
                    activeTurn = 'aiPlayerGreen';
                    addLog(`AI GREEN [${currentAIDifficulty.toUpperCase()}] is thinking...`);
                    setTimeout(() => runLudoAI('green'), 1000);
                } else {
                    // AI just went → human (red) goes next
                    activeTurn = 'localPlayer';
                    addLog("Your turn (RED). Roll the die!");
                }
                updateTurnHUD();
                drawLudoBoard();
            }
        }

        function runLudoAI(color) {
            let roll = Math.floor(1 + Math.random() * 6);
            CyberSynth.playDice();
            diceValue = roll;
            drawLudoBoard();
            addLog(`AI ${color.toUpperCase()} rolled a ${roll}.`);
            
            setTimeout(() => {
                let positions = ludoTokens[color];
                let movableTokens = [];
                positions.forEach((pos, idx) => {
                    if (pos === -1 && roll === 6) movableTokens.push(idx);
                    else if (pos !== -1 && pos + roll <= 57) movableTokens.push(idx);
                });
                
                if (movableTokens.length === 0) {
                    addLog(`AI ${color.toUpperCase()} has no legal moves.`);
                    diceValue = null;
                    passLudoTurn();
                    return;
                }
                
                let bestTokenIdx = movableTokens[0];
                let highestPriority = -999;

                // Easy AI: 65% chance of random move. Medium AI: 40% chance. Hard: 15% chance. Extreme: always optimal.
                let playRandom = (currentAIDifficulty === 'easy' && Math.random() < 0.65) ||
                                 (currentAIDifficulty === 'medium' && Math.random() < 0.4) ||
                                 (currentAIDifficulty === 'hard' && Math.random() < 0.15);
                if (playRandom) {
                    bestTokenIdx = movableTokens[Math.floor(Math.random() * movableTokens.length)];
                } else {
                    movableTokens.forEach(idx => {
                        let pos = positions[idx];
                        let priority = 0;
                        if (pos === -1 && roll === 6) {
                            priority = 10;
                        } else {
                            let targetPos = pos + roll;
                            let startIdx = (color === 'red') ? 0 : (color === 'green' ? 13 : (color === 'yellow' ? 26 : 39));
                            let targetTrackCell = (startIdx + targetPos) % 52;
                            let capturesOpponent = false;
                            
                            for (let oppColor in ludoTokens) {
                                if (oppColor === color) continue;
                                let oppStart = (oppColor === 'red') ? 0 : (oppColor === 'green' ? 13 : (oppColor === 'yellow' ? 26 : 39));
                                ludoTokens[oppColor].forEach((oppPos) => {
                                    if (oppPos !== -1 && oppPos < 51) {
                                        let oppTrackCell = (oppStart + oppPos) % 52;
                                        if (oppTrackCell === targetTrackCell) capturesOpponent = true;
                                    }
                                });
                            }
                            
                            if (capturesOpponent) priority = 100;
                            else priority = pos;
                        }
                        if (priority > highestPriority) {
                            highestPriority = priority;
                            bestTokenIdx = idx;
                        }
                    });
                }
                
                let pos = positions[bestTokenIdx];
                CyberSynth.playMove();
                if (pos === -1 && roll === 6) {
                    ludoTokens[color][bestTokenIdx] = 0;
                    addLog(`AI ${color.toUpperCase()} released token ${bestTokenIdx + 1}!`);
                } else {
                    ludoTokens[color][bestTokenIdx] += roll;
                    addLog(`AI ${color.toUpperCase()} advanced token ${bestTokenIdx + 1} by ${roll}.`);
                }
                
                checkLudoCapture(color, ludoTokens[color][bestTokenIdx]);
                drawLudoBoard();
                diceValue = null;
                
                if (ludoTokens[color].every(p => p === 57)) {
                    showMatchWinner({ youWon: false, prizeCredits: 0, winnerName: `AI ${color.toUpperCase()} (${currentAIDifficulty.toUpperCase()})` });
                    return;
                }
                
                if (roll === 6) {
                    addLog(`AI ${color.toUpperCase()} gets another roll!`);
                    setTimeout(() => runLudoAI(color), 1000);
                } else {
                    passLudoTurn();
                }
            }, 1000);
        }

        // ==========================================
        // 3. CYBER CARROM DYNAMICS & CLIENT PHYSICS
        // ==========================================
