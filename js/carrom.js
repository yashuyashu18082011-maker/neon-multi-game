        let carromCanvas = document.getElementById('carromView');
        let carromCtx = carromCanvas.getContext('2d');
        let carromInterval = null;
        let pucks = [];
        let striker = { x: 260, y: 440, vx: 0, vy: 0, r: 16, color: '#ffffff', isStriker: true };
        let carromFired = false;

        function initializeCarrom(data) {
            carromCanvas.style.display = 'block';
            document.getElementById('carromControlsArea').style.display = 'block';
            resetCarromBoard();
            
            if (carromInterval) clearInterval(carromInterval);
            carromInterval = setInterval(carromPhysicsUpdate, 1000 / 60);

            socket.on('carrom_shoot_sync', (shootData) => {
                CyberSynth.playStrike();
                striker.x = shootData.x; striker.y = shootData.y;
                striker.vx = shootData.vx; striker.vy = shootData.vy;
                carromFired = true;
                addLog("Opponent releases striker shot!");
            });

            socket.on('carrom_next_turn', (turnData) => {
                activeTurn = turnData.nextTurn;
                updateTurnHUD();
                
                if (playerRole === 'white') {
                    striker.x = 260; striker.y = 440;
                } else {
                    striker.x = 260; striker.y = 80;
                }
                
                // Sync position slider
                let posSlider = document.getElementById('carromPositionSlider');
                if (posSlider) posSlider.value = 260;

                // Set appropriate aiming limits
                let angleSlider = document.getElementById('carromAngleSlider');
                if (angleSlider) {
                    if (playerRole === 'black') {
                        angleSlider.min = "0"; angleSlider.max = "180"; angleSlider.value = "90";
                    } else {
                        angleSlider.min = "-180"; angleSlider.max = "0"; angleSlider.value = "-90";
                    }
                }
            });
        }

        function initializeLocalCarrom() {
            carromCanvas.style.display = 'block';
            document.getElementById('carromControlsArea').style.display = 'block';
            resetCarromBoard();
            
            if (carromInterval) clearInterval(carromInterval);
            carromInterval = setInterval(carromPhysicsUpdate, 1000 / 60);
            
            activeTurn = 'localPlayer';
            addLog("Your turn. Slide to position and aim, then strike!");
            
            // Set appropriate aiming limits
            let angleSlider = document.getElementById('carromAngleSlider');
            if (angleSlider) {
                if (playerRole === 'black') {
                    angleSlider.min = "0"; angleSlider.max = "180"; angleSlider.value = "90";
                } else {
                    angleSlider.min = "-180"; angleSlider.max = "0"; angleSlider.value = "-90";
                }
            }
        }

        function resetCarromBoard() {
            pucks = [];
            pucks.push({ x: 260, y: 260, vx: 0, vy: 0, r: 12, color: '#ff0055', type: 'queen' });
            
            let angles = 18;
            for(let i=0; i<angles; i++) {
                let ang = (i * 20) * Math.PI / 180;
                let col = i % 2 === 0 ? '#60efff' : '#333';
                let type = i % 2 === 0 ? 'white' : 'black';
                pucks.push({
                    x: 260 + Math.cos(ang) * 35,
                    y: 260 + Math.sin(ang) * 35,
                    vx: 0, vy: 0, r: 12, color: col, type: type
                });
            }
            striker.vx = 0; striker.vy = 0;
            if (playerRole === 'black') {
                striker.x = 260; striker.y = 80;
            } else {
                striker.x = 260; striker.y = 440;
            }
            carromFired = false;
            
            // Sync position slider to striker starting position
            let posSlider = document.getElementById('carromPositionSlider');
            if (posSlider) posSlider.value = 260;

            // Set appropriate aiming limits
            let angleSlider = document.getElementById('carromAngleSlider');
            if (angleSlider) {
                if (playerRole === 'black') {
                    angleSlider.min = "0"; angleSlider.max = "180"; angleSlider.value = "90";
                } else {
                    angleSlider.min = "-180"; angleSlider.max = "0"; angleSlider.value = "-90";
                }
            }
        }

        let woodTextureCanvas = null;
        let isSlingshotMode = false;
        let slingshotDragStart = { x: 0, y: 0 };
        let slingshotDragCurrent = { x: 0, y: 0 };

        function createWoodTexture() {
            if (woodTextureCanvas) return;
            woodTextureCanvas = document.createElement('canvas');
            woodTextureCanvas.width = 520;
            woodTextureCanvas.height = 520;
            let ctx = woodTextureCanvas.getContext('2d');
            
            // Draw maple/birch light board wood face
            ctx.fillStyle = '#e5c298'; // warm wood base
            ctx.fillRect(0, 0, 520, 520);
            
            // Draw wood grain lines (semi-random but fixed seed)
            let seed = 12345;
            function random() {
                let x = Math.sin(seed++) * 10000;
                return x - Math.floor(x);
            }
            
            // Horizontal wood grains
            ctx.strokeStyle = 'rgba(90, 48, 16, 0.05)';
            ctx.lineWidth = 1.2;
            for (let i = 0; i < 150; i++) {
                let y = random() * 520;
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.bezierCurveTo(
                    130, y + (random() - 0.5) * 20,
                    390, y + (random() - 0.5) * 20,
                    520, y + (random() - 0.5) * 6
                );
                ctx.stroke();
            }
            
            // Fine fiber spots
            ctx.fillStyle = 'rgba(90, 48, 16, 0.02)';
            for (let i = 0; i < 2000; i++) {
                let rx = random() * 520;
                let ry = random() * 520;
                let rw = 1 + random() * 10;
                let rh = 0.5 + random() * 0.5;
                ctx.fillRect(rx, ry, rw, rh);
            }
            
            // Board joint lines (vertical planks)
            ctx.strokeStyle = 'rgba(90, 48, 16, 0.08)';
            ctx.lineWidth = 1;
            let plankW = 520 / 6;
            for (let i = 1; i < 6; i++) {
                let px = i * plankW;
                ctx.beginPath();
                ctx.moveTo(px, 0);
                ctx.lineTo(px, 520);
                ctx.stroke();
            }
            
            // Dark Wood Outer Frame (with rounded pocket cuts if possible, or just painted frame)
            ctx.strokeStyle = '#42250f'; // Dark mahogany frame
            ctx.lineWidth = 24; // 12px on each edge inside bounds
            ctx.strokeRect(12, 12, 496, 496);
            
            // Add grain lines on the frame
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.15)';
            ctx.lineWidth = 1;
            for (let i = 0; i < 50; i++) {
                let offset = random() * 12;
                // top frame grain
                ctx.beginPath(); ctx.moveTo(0, offset); ctx.lineTo(520, offset + (random()-0.5)*2); ctx.stroke();
                // bottom frame grain
                ctx.beginPath(); ctx.moveTo(0, 520 - offset); ctx.lineTo(520, 520 - offset + (random()-0.5)*2); ctx.stroke();
                // left frame grain
                ctx.beginPath(); ctx.moveTo(offset, 0); ctx.lineTo(offset + (random()-0.5)*2, 520); ctx.stroke();
                // right frame grain
                ctx.beginPath(); ctx.moveTo(520 - offset, 0); ctx.lineTo(520 - offset + (random()-0.5)*2, 520); ctx.stroke();
            }
            
            // Corner pocket cuts
            ctx.save();
            ctx.fillStyle = '#e5c298';
            let pockets = [
                {x: 40, y: 40}, {x: 480, y: 40},
                {x: 40, y: 480}, {x: 480, y: 480}
            ];
            pockets.forEach(p => {
                ctx.beginPath();
                ctx.arc(p.x, p.y, 32, 0, Math.PI*2);
                ctx.fill();
                
                ctx.strokeStyle = 'rgba(90, 48, 16, 0.05)';
                ctx.lineWidth = 1.2;
                for (let k = 0; k < 5; k++) {
                    let y = p.y - 32 + random() * 64;
                    ctx.beginPath();
                    ctx.moveTo(p.x - 32, y);
                    ctx.lineTo(p.x + 32, y);
                    ctx.stroke();
                }
            });
            ctx.restore();
            
            // Draw classic double-line baselines & target circles
            ctx.strokeStyle = '#1a1a1a';
            ctx.lineWidth = 1.5;
            
            // Bottom baseline
            ctx.beginPath();
            ctx.moveTo(100, 428); ctx.lineTo(420, 428);
            ctx.moveTo(100, 452); ctx.lineTo(420, 452);
            // Top baseline
            ctx.moveTo(100, 68); ctx.lineTo(420, 68);
            ctx.moveTo(100, 92); ctx.lineTo(420, 92);
            // Left baseline
            ctx.moveTo(68, 100); ctx.lineTo(68, 420);
            ctx.moveTo(92, 100); ctx.lineTo(92, 420);
            // Right baseline
            ctx.moveTo(428, 100); ctx.lineTo(428, 420);
            ctx.moveTo(452, 100); ctx.lineTo(452, 420);
            ctx.stroke();
            
            // Draw baseline endpoint red circles (8 of them)
            let redCircles = [
                {x: 100, y: 440}, {x: 420, y: 440},
                {x: 100, y: 80}, {x: 420, y: 80},
                {x: 80, y: 100}, {x: 80, y: 420},
                {x: 440, y: 100}, {x: 440, y: 420}
            ];
            
            redCircles.forEach(rc => {
                ctx.beginPath();
                ctx.arc(rc.x, rc.y, 11, 0, Math.PI*2);
                ctx.fillStyle = '#b22222';
                ctx.fill();
                ctx.strokeStyle = '#1a1a1a';
                ctx.lineWidth = 1.5;
                ctx.stroke();
                
                ctx.beginPath();
                ctx.arc(rc.x, rc.y, 6, 0, Math.PI*2);
                ctx.stroke();
            });
            
            // Draw diagonal arrows
            let diagonals = [
                {x1: 55, y1: 55, x2: 180, y2: 180, dx: 1, dy: 1},
                {x1: 465, y1: 55, x2: 340, y2: 180, dx: -1, dy: 1},
                {x1: 55, y1: 465, x2: 180, y2: 340, dx: 1, dy: -1},
                {x1: 465, y1: 465, x2: 340, y2: 340, dx: -1, dy: -1}
            ];
            
            ctx.strokeStyle = '#1a1a1a';
            ctx.lineWidth = 1.2;
            diagonals.forEach(diag => {
                ctx.beginPath();
                ctx.moveTo(diag.x1, diag.y1);
                ctx.lineTo(diag.x2, diag.y2);
                ctx.stroke();
                
                ctx.beginPath();
                ctx.arc(diag.x1 + diag.dx*15, diag.y1 + diag.dy*15, 10, 0, Math.PI*2);
                ctx.stroke();
                
                let angle = Math.atan2(diag.dy, diag.dx);
                ctx.beginPath();
                ctx.moveTo(diag.x2, diag.y2);
                ctx.lineTo(diag.x2 - Math.cos(angle - 0.4)*10, diag.y2 - Math.sin(angle - 0.4)*10);
                ctx.moveTo(diag.x2, diag.y2);
                ctx.lineTo(diag.x2 - Math.cos(angle + 0.4)*10, diag.y2 - Math.sin(angle + 0.4)*10);
                ctx.stroke();
            });

            // Center markings
            ctx.strokeStyle = '#1a1a1a';
            ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.arc(260, 260, 48, 0, Math.PI*2); ctx.stroke();
            
            ctx.strokeStyle = '#b22222';
            ctx.beginPath(); ctx.arc(260, 260, 54, 0, Math.PI*2); ctx.stroke();
            
            // Draw compass rose star
            ctx.save();
            ctx.translate(260, 260);
            let starPoints = 8;
            for (let i = 0; i < starPoints; i++) {
                let angle = (i * Math.PI * 2) / starPoints;
                let halfAngle = Math.PI / starPoints;
                
                ctx.fillStyle = '#b22222';
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(Math.cos(angle) * 44, Math.sin(angle) * 44);
                ctx.lineTo(Math.cos(angle + halfAngle) * 9, Math.sin(angle + halfAngle) * 9);
                ctx.closePath();
                ctx.fill();
                
                ctx.fillStyle = '#1a1a1a';
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(Math.cos(angle + halfAngle) * 9, Math.sin(angle + halfAngle) * 9);
                ctx.lineTo(Math.cos(angle + halfAngle * 2) * 44, Math.sin(angle + halfAngle * 2) * 44);
                ctx.closePath();
                ctx.fill();

                let interAngle = angle + halfAngle;
                ctx.fillStyle = '#1a1a1a';
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(Math.cos(interAngle) * 24, Math.sin(interAngle) * 24);
                ctx.lineTo(Math.cos(interAngle + halfAngle/2) * 5, Math.sin(interAngle + halfAngle/2) * 5);
                ctx.closePath();
                ctx.fill();

                ctx.fillStyle = '#b22222';
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(Math.cos(interAngle + halfAngle/2) * 5, Math.sin(interAngle + halfAngle/2) * 5);
                ctx.lineTo(Math.cos(interAngle + halfAngle) * 24, Math.sin(interAngle + halfAngle) * 24);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
            
            ctx.beginPath();
            ctx.arc(260, 260, 10, 0, Math.PI*2);
            ctx.fillStyle = '#b22222';
            ctx.fill();
            ctx.strokeStyle = '#1a1a1a';
            ctx.lineWidth = 1;
            ctx.stroke();
        }

        function drawCarromPuck(ctx, x, y, r, type) {
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.3)';
            ctx.shadowBlur = 4;
            ctx.shadowOffsetX = 2;
            ctx.shadowOffsetY = 2;
            
            let grad;
            if (type === 'queen') {
                grad = ctx.createRadialGradient(x - r*0.3, y - r*0.3, r*0.1, x, y, r);
                grad.addColorStop(0, '#ec7063');
                grad.addColorStop(0.5, '#c0392b');
                grad.addColorStop(1, '#78281f');
                ctx.fillStyle = grad;
                ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill();
                
                ctx.shadowColor = 'transparent';
                ctx.strokeStyle = 'rgba(81, 13, 10, 0.5)';
                ctx.lineWidth = 1;
                ctx.beginPath(); ctx.arc(x, y, r * 0.75, 0, Math.PI*2); ctx.stroke();
                ctx.beginPath(); ctx.arc(x, y, r * 0.5, 0, Math.PI*2); ctx.stroke();
                ctx.beginPath(); ctx.arc(x, y, r * 0.25, 0, Math.PI*2); ctx.stroke();
                
                ctx.fillStyle = '#510d0a';
                ctx.beginPath(); ctx.arc(x, y, r * 0.12, 0, Math.PI*2); ctx.fill();
            } else if (type === 'white') {
                grad = ctx.createRadialGradient(x - r*0.3, y - r*0.3, r*0.1, x, y, r);
                grad.addColorStop(0, '#fdf6e2');
                grad.addColorStop(0.6, '#e5c298');
                grad.addColorStop(1, '#b88d5c');
                ctx.fillStyle = grad;
                ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill();
                
                ctx.shadowColor = 'transparent';
                ctx.strokeStyle = 'rgba(90, 48, 16, 0.4)';
                ctx.lineWidth = 1;
                ctx.beginPath(); ctx.arc(x, y, r * 0.75, 0, Math.PI*2); ctx.stroke();
                ctx.beginPath(); ctx.arc(x, y, r * 0.5, 0, Math.PI*2); ctx.stroke();
                ctx.beginPath(); ctx.arc(x, y, r * 0.25, 0, Math.PI*2); ctx.stroke();
                
                ctx.fillStyle = '#5a3010';
                ctx.beginPath(); ctx.arc(x, y, r * 0.12, 0, Math.PI*2); ctx.fill();
            } else if (type === 'black') {
                grad = ctx.createRadialGradient(x - r*0.3, y - r*0.3, r*0.1, x, y, r);
                grad.addColorStop(0, '#4a4a4a');
                grad.addColorStop(0.5, '#2e2e2e');
                grad.addColorStop(1, '#151515');
                ctx.fillStyle = grad;
                ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill();
                
                ctx.shadowColor = 'transparent';
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
                ctx.lineWidth = 1;
                ctx.beginPath(); ctx.arc(x, y, r * 0.75, 0, Math.PI*2); ctx.stroke();
                ctx.beginPath(); ctx.arc(x, y, r * 0.5, 0, Math.PI*2); ctx.stroke();
                ctx.beginPath(); ctx.arc(x, y, r * 0.25, 0, Math.PI*2); ctx.stroke();
                
                ctx.fillStyle = '#0a0a0a';
                ctx.beginPath(); ctx.arc(x, y, r * 0.12, 0, Math.PI*2); ctx.fill();
            } else {
                grad = ctx.createRadialGradient(x - r*0.3, y - r*0.3, r*0.1, x, y, r);
                grad.addColorStop(0, '#ffffff');
                grad.addColorStop(0.7, '#f2f4f4');
                grad.addColorStop(1, '#bdc3c7');
                ctx.fillStyle = grad;
                ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill();
                
                ctx.shadowColor = 'transparent';
                ctx.strokeStyle = '#c0392b';
                ctx.lineWidth = 2;
                ctx.beginPath(); ctx.arc(x, y, r * 0.65, 0, Math.PI*2); ctx.stroke();
                
                ctx.strokeStyle = '#2980b9';
                ctx.lineWidth = 1;
                ctx.beginPath(); ctx.arc(x, y, r * 0.35, 0, Math.PI*2); ctx.stroke();
                
                ctx.fillStyle = '#c0392b';
                ctx.beginPath(); ctx.arc(x, y, r * 0.15, 0, Math.PI*2); ctx.fill();
            }
            ctx.restore();
        }

        function drawCarromBoard() {
            createWoodTexture();
            carromCtx.clearRect(0,0,520,520);
            carromCtx.drawImage(woodTextureCanvas, 0, 0);
            
            let accentColor = getComputedStyle(document.body).getPropertyValue('--neon-accent').trim() || '#ff007f';

            // Draw pockets
            let pockets = [
                {x: 40, y: 40}, {x: 480, y: 40},
                {x: 40, y: 480}, {x: 480, y: 480}
            ];
            pockets.forEach(p => {
                carromCtx.beginPath();
                carromCtx.arc(p.x, p.y, 25, 0, Math.PI*2);
                carromCtx.fillStyle = '#0b5345'; // Green felt
                carromCtx.fill();
                
                let pocketGrad = carromCtx.createRadialGradient(p.x, p.y, 10, p.x, p.y, 25);
                pocketGrad.addColorStop(0, 'rgba(0, 0, 0, 0.95)');
                pocketGrad.addColorStop(0.6, 'rgba(0, 0, 0, 0.4)');
                pocketGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                carromCtx.fillStyle = pocketGrad;
                carromCtx.beginPath();
                carromCtx.arc(p.x, p.y, 25, 0, Math.PI*2);
                carromCtx.fill();

                carromCtx.strokeStyle = '#1a1a1a';
                carromCtx.lineWidth = 2;
                carromCtx.beginPath();
                carromCtx.arc(p.x, p.y, 25, 0, Math.PI*2);
                carromCtx.stroke();
            });
            
            // Draw all pucks (coins)
            pucks.forEach(p => {
                drawCarromPuck(carromCtx, p.x, p.y, p.r, p.type);
            });
            
            // Draw striker
            drawCarromPuck(carromCtx, striker.x, striker.y, striker.r, 'striker');

            let isMyTurn = (isAIGame || isPassAndPlay) ? (activeTurn === 'localPlayer') : (socket && activeTurn === socket.id);

            // Draw slingshot visual feedback
            if (isSlingshotMode && isMyTurn && striker.vx === 0 && striker.vy === 0) {
                // Pull-back line
                carromCtx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
                carromCtx.lineWidth = 2;
                carromCtx.beginPath();
                carromCtx.moveTo(striker.x, striker.y);
                carromCtx.lineTo(slingshotDragCurrent.x, slingshotDragCurrent.y);
                carromCtx.stroke();
                
                // Drag handle dot
                carromCtx.fillStyle = '#ffffff';
                carromCtx.beginPath();
                carromCtx.arc(slingshotDragCurrent.x, slingshotDragCurrent.y, 8, 0, Math.PI*2);
                carromCtx.fill();
                carromCtx.strokeStyle = '#2c3e50';
                carromCtx.lineWidth = 1.5;
                carromCtx.stroke();
                
                // Circular power ring around striker
                let dx = slingshotDragCurrent.x - striker.x;
                let dy = slingshotDragCurrent.y - striker.y;
                let dist = Math.sqrt(dx*dx + dy*dy);
                let pct = Math.min(1, dist / 90);
                
                carromCtx.strokeStyle = pct < 0.4 ? '#2ecc71' : (pct < 0.75 ? '#f1c40f' : '#e74c3c');
                carromCtx.lineWidth = 4;
                carromCtx.beginPath();
                carromCtx.arc(striker.x, striker.y, striker.r + 6, -Math.PI/2, -Math.PI/2 + (Math.PI*2 * pct));
                carromCtx.stroke();
            }

            // ── Trajectory Arrow ──────────────────────────────────────────────
            if (isMyTurn && striker.vx === 0 && striker.vy === 0) {
                let rad;
                if (isSlingshotMode) {
                    // During slingshot drag, derive angle from drag vector (opposite direction = shot)
                    let ddx = striker.x - slingshotDragCurrent.x;
                    let ddy = striker.y - slingshotDragCurrent.y;
                    rad = Math.atan2(ddy, ddx);
                } else {
                    let angleVal = parseFloat(document.getElementById('carromAngleSlider').value);
                    rad = angleVal * Math.PI / 180;
                }

                const TRAJ_MAX_BOUNCES = 3;
                const TRAJ_MAX_LEN = 420; // px per segment before fade
                const BOARD_MIN = 24; // wall boundary (inside the wood frame)
                const BOARD_MAX = 496;

                // Simulate the trajectory ray with wall bounces
                let tx = striker.x, ty = striker.y;
                let tvx = Math.cos(rad), tvy = Math.sin(rad);
                let segments = [{ x: tx, y: ty }]; // path points
                let hitPuck = null;
                let totalLen = 0;

                for (let bounce = 0; bounce <= TRAJ_MAX_BOUNCES; bounce++) {
                    // Step along ray until we hit a wall or a puck
                    let stepLen = 0;
                    let stepLimit = TRAJ_MAX_LEN;
                    let hitWall = false;
                    let hitAnyPuck = false;

                    while (stepLen < stepLimit) {
                        let step = 2;
                        let nx = tx + tvx * step;
                        let ny = ty + tvy * step;

                        // Check puck collisions
                        for (let pi = 0; pi < pucks.length; pi++) {
                            let pp = pucks[pi];
                            let ddx = nx - pp.x, ddy = ny - pp.y;
                            let ddist = Math.sqrt(ddx*ddx + ddy*ddy);
                            if (ddist < striker.r + pp.r - 2) {
                                hitPuck = pp;
                                segments.push({ x: nx, y: ny });
                                hitAnyPuck = true;
                                break;
                            }
                        }
                        if (hitAnyPuck) break;

                        // Check wall bounces
                        if (nx < BOARD_MIN) { nx = BOARD_MIN; tvx = Math.abs(tvx); hitWall = true; }
                        else if (nx > BOARD_MAX) { nx = BOARD_MAX; tvx = -Math.abs(tvx); hitWall = true; }
                        if (ny < BOARD_MIN) { ny = BOARD_MIN; tvy = Math.abs(tvy); hitWall = true; }
                        else if (ny > BOARD_MAX) { ny = BOARD_MAX; tvy = -Math.abs(tvy); hitWall = true; }

                        tx = nx; ty = ny;
                        stepLen += step;
                        totalLen += step;

                        if (hitWall) {
                            segments.push({ x: tx, y: ty });
                            break;
                        }
                    }
                    if (hitAnyPuck) break;
                    if (!hitWall) {
                        segments.push({ x: tx, y: ty });
                        break;
                    }
                }

                // ── Draw the trajectory path ──────────────────────────────────
                carromCtx.save();
                carromCtx.setLineDash([7, 5]);
                carromCtx.lineWidth = 2.5;
                carromCtx.lineCap = 'round';

                for (let si = 0; si < segments.length - 1; si++) {
                    let s0 = segments[si], s1 = segments[si + 1];
                    // Fade opacity per segment
                    let alpha = Math.max(0.12, 0.75 - si * 0.22);
                    carromCtx.strokeStyle = `rgba(255, 220, 60, ${alpha})`;
                    carromCtx.beginPath();
                    carromCtx.moveTo(s0.x, s0.y);
                    carromCtx.lineTo(s1.x, s1.y);
                    carromCtx.stroke();

                    // Bounce diamond marker (not on the last point)
                    if (si < segments.length - 2) {
                        carromCtx.setLineDash([]);
                        carromCtx.save();
                        carromCtx.translate(s1.x, s1.y);
                        carromCtx.rotate(Math.PI / 4);
                        carromCtx.strokeStyle = `rgba(255, 220, 60, ${alpha})`;
                        carromCtx.lineWidth = 1.5;
                        carromCtx.strokeRect(-4, -4, 8, 8);
                        carromCtx.restore();
                        carromCtx.setLineDash([7, 5]);
                    }
                }
                carromCtx.setLineDash([]);

                // ── Arrowhead at the tip ──────────────────────────────────────
                let tipSeg = segments[segments.length - 1];
                let prevSeg = segments[segments.length - 2] || segments[0];
                let arrowAngle = Math.atan2(tipSeg.y - prevSeg.y, tipSeg.x - prevSeg.x);
                let aLen = 12;
                carromCtx.beginPath();
                carromCtx.moveTo(tipSeg.x, tipSeg.y);
                carromCtx.lineTo(
                    tipSeg.x - Math.cos(arrowAngle - 0.38) * aLen,
                    tipSeg.y - Math.sin(arrowAngle - 0.38) * aLen
                );
                carromCtx.lineTo(
                    tipSeg.x - Math.cos(arrowAngle + 0.38) * aLen,
                    tipSeg.y - Math.sin(arrowAngle + 0.38) * aLen
                );
                carromCtx.closePath();
                carromCtx.fillStyle = hitPuck ? '#e74c3c' : 'rgba(255, 220, 60, 0.9)';
                carromCtx.fill();

                // ── Highlight puck that would be hit ─────────────────────────
                if (hitPuck) {
                    carromCtx.beginPath();
                    carromCtx.arc(hitPuck.x, hitPuck.y, hitPuck.r + 5, 0, Math.PI * 2);
                    carromCtx.strokeStyle = 'rgba(231, 76, 60, 0.7)';
                    carromCtx.lineWidth = 2.5;
                    carromCtx.setLineDash([4, 4]);
                    carromCtx.stroke();
                    carromCtx.setLineDash([]);
                }

                carromCtx.restore();
            }
        }

        function executeCarromStrike() {
            let isMyTurn = (isAIGame || isPassAndPlay) ? (activeTurn === 'localPlayer') : (socket && activeTurn === socket.id);
            if (!isMyTurn) {
                showCyberToast("Wait", "It's not your turn!", "warning"); return;
            }
            if (striker.vx !== 0 || striker.vy !== 0) return;
            
            CyberSynth.playStrike();
            
            let angleVal = parseFloat(document.getElementById('carromAngleSlider').value);
            let powerVal = parseFloat(document.getElementById('carromPowerSlider').value);
            let rad = angleVal * Math.PI / 180;
            
            striker.vx = Math.cos(rad) * powerVal;
            striker.vy = Math.sin(rad) * powerVal;
            carromFired = true;
            if (socket && !isAIGame && !isPassAndPlay) {
                socket.emit('carrom_shoot_sync', {
                    x: striker.x,
                    y: striker.y,
                    vx: striker.vx,
                    vy: striker.vy
                });
            }
            

            addLog("You fired the striker!");
        }

        function carromPhysicsUpdate() {
            let entities = [striker, ...pucks];
            entities.forEach(e => {
                e.x += e.vx; e.y += e.vy;
                e.vx *= 0.985; e.vy *= 0.985;
                if (Math.abs(e.vx) < 0.05) e.vx = 0;
                if (Math.abs(e.vy) < 0.05) e.vy = 0;
                
                let minBound = 10 + e.r; let maxBound = 510 - e.r;
                if (e.x < minBound) { e.x = minBound; e.vx *= -0.8; }
                if (e.x > maxBound) { e.x = maxBound; e.vx *= -0.8; }
                if (e.y < minBound) { e.y = minBound; e.vy *= -0.8; }
                if (e.y > maxBound) { e.y = maxBound; e.vy *= -0.8; }
            });
            
            for(let i=0; i<entities.length; i++) {
                for(let j=i+1; j<entities.length; j++) {
                    let e1 = entities[i]; let e2 = entities[j];
                    let dx = e2.x - e1.x; let dy = e2.y - e1.y;
                    let dist = Math.sqrt(dx*dx + dy*dy);
                    let minDist = e1.r + e2.r;
                    if (dist < minDist) {
                        let overlap = minDist - dist;
                        let pushX = (dx / dist) * overlap * 0.5;
                        let pushY = (dy / dist) * overlap * 0.5;
                        e1.x -= pushX; e1.y -= pushY;
                        e2.x += pushX; e2.y += pushY;
                        
                        let normalX = dx / dist; let normalY = dy / dist;
                        let tangentX = -normalY; let tangentY = normalX;
                        let dpNorm1 = e1.vx * normalX + e1.vy * normalY;
                        let dpTang1 = e1.vx * tangentX + e1.vy * tangentY;
                        let dpNorm2 = e2.vx * normalX + e2.vy * normalY;
                        let dpTang2 = e2.vx * tangentX + e2.vy * tangentY;
                        
                        let m1 = e1.isStriker ? 2 : 1; let m2 = e2.isStriker ? 2 : 1;
                        let newNorm1 = (dpNorm1 * (m1 - m2) + 2.0 * m2 * dpNorm2) / (m1 + m2);
                        let newNorm2 = (dpNorm2 * (m2 - m1) + 2.0 * m1 * dpNorm1) / (m1 + m2);
                        
                        e1.vx = tangentX * dpTang1 + normalX * newNorm1;
                        e1.vy = tangentY * dpTang1 + normalY * newNorm1;
                        e2.vx = tangentX * dpTang2 + normalX * newNorm2;
                        e2.vy = tangentY * dpTang2 + normalY * newNorm2;
                    }
                }
            }
            
            let pockets = [
                {x: 40, y: 40}, {x: 480, y: 40}, {x: 40, y: 480}, {x: 480, y: 480}
            ];
            
            for(let i = pucks.length - 1; i >= 0; i--) {
                let p = pucks[i];
                let sunk = false;
                for (let j = 0; j < pockets.length; j++) {
                    let pocket = pockets[j];
                    let dx = p.x - pocket.x; let dy = p.y - pocket.y;
                    let d = Math.sqrt(dx*dx + dy*dy);
                    if (d < 25) {
                        CyberSynth.playCapture();
                        addLog(`Puck sunk in pocket!`);
                        pucks.splice(i, 1);
                        sunk = true;
                        if (pucks.length === 0) {
                            if (isPassAndPlay) {
                                showMatchWinner({ youWon: true, prizeCredits: 0, winnerName: `Player ${playerRole.toUpperCase()}` });
                            } else if (isAIGame && activeTurn === 'localPlayer') {
                                awardAIVictoryCredits();
                                showMatchWinner({ youWon: true, prizeCredits: 2, winnerName: playerNickname });
                            } else if (isAIGame && activeTurn === 'aiPlayer') {
                                showMatchWinner({ youWon: false, prizeCredits: 0, winnerName: `AI [${currentAIDifficulty.toUpperCase()}]` });
                            } else {
                                socket.emit('declare_victory');
                            }
                        }
                        break;
                    }
                }
            }
            
            pockets.forEach(pocket => {
                let dx = striker.x - pocket.x; let dy = striker.y - pocket.y;
                let d = Math.sqrt(dx*dx + dy*dy);
                if (d < 25) {
                    CyberSynth.playWarning();
                    striker.vx = 0; striker.vy = 0;
                    striker.x = 260; striker.y = playerRole === 'black' ? 80 : 440;
                    addLog("Foul! Striker pocketed.");
                }
            });
            
            let isMoving = entities.some(e => e.vx !== 0 || e.vy !== 0);
            if (!isMoving && carromFired) {
                carromFired = false;
                striker.vx = 0; striker.vy = 0;
                
                if (isPassAndPlay) {
                    if (playerRole === 'white') {
                        playerRole = 'black';
                        activeTurn = 'localPlayer';
                        document.getElementById('activePlayerTag').innerText = "Player 2 (Black)";
                        document.getElementById('sidebarRoleDisplay').innerText = `Role: BLACK`;
                        striker.x = 260; striker.y = 80;
                        addLog("Black's turn. Slide, aim, and shoot!");
                    } else {
                        playerRole = 'white';
                        activeTurn = 'localPlayer';
                        document.getElementById('activePlayerTag').innerText = "Player 1 (White)";
                        document.getElementById('sidebarRoleDisplay').innerText = `Role: WHITE`;
                        striker.x = 260; striker.y = 440;
                        addLog("White's turn. Slide, aim, and shoot!");
                    }
                    
                    // Update aiming limits
                    let angleSlider = document.getElementById('carromAngleSlider');
                    if (angleSlider) {
                        if (playerRole === 'black') {
                            angleSlider.min = "0"; angleSlider.max = "180"; angleSlider.value = "90";
                        } else {
                            angleSlider.min = "-180"; angleSlider.max = "0"; angleSlider.value = "-90";
                        }
                    }
                    
                    updateTurnHUD();
                } else if (isAIGame) {
                    if (activeTurn === 'localPlayer') {
                        activeTurn = 'aiPlayer';
                        addLog("AI is aiming...");
                        updateTurnHUD();
                        setTimeout(triggerCarromAI, 1200);
                    } else {
                        activeTurn = 'localPlayer';
                        addLog("Your turn. Aim and shoot!");
                        updateTurnHUD();
                        striker.x = 260; striker.y = 440;
                    }
                } else {
                    let isMyTurn = (activeTurn === socket.id);
                    if (isMyTurn) {
                        socket.emit('carrom_turn_end', { scoreState: {} });
                    }
                }
            }
            
            drawCarromBoard();
        }

        function triggerCarromAI() {
            if (activeTurn !== 'aiPlayer' || pucks.length === 0) return;
            
            striker.x = 120 + Math.random() * 280;
            striker.y = 80;
            
            // Pick target: extreme/hard prefer closest puck, medium/easy picks random
            let target;
            if (currentAIDifficulty === 'medium' || currentAIDifficulty === 'easy') {
                target = pucks[Math.floor(Math.random() * pucks.length)];
            } else {
                // Find closest puck to striker
                let closestDist = Infinity;
                pucks.forEach(p => {
                    let d = Math.sqrt((p.x - striker.x)**2 + (p.y - striker.y)**2);
                    if (d < closestDist) { closestDist = d; target = p; }
                });
                if (!target) target = pucks[0];
            }
            
            let dx = target.x - striker.x;
            let dy = target.y - striker.y;
            let angle = Math.atan2(dy, dx) * 180 / Math.PI;
            
            // Angle error based on difficulty: extreme=±2°, hard=±8°, medium=±20°, easy=±35°
            let angleError = currentAIDifficulty === 'extreme' ? 2 : (currentAIDifficulty === 'hard' ? 8 : (currentAIDifficulty === 'medium' ? 20 : 35));
            angle += (Math.random() - 0.5) * angleError;
            
            // Power varies less for extreme
            let basePower = 14;
            let powerVariance = currentAIDifficulty === 'extreme' ? 4 : (currentAIDifficulty === 'hard' ? 8 : (currentAIDifficulty === 'medium' ? 14 : 22));
            let power = basePower + Math.random() * powerVariance;
            let rad = angle * Math.PI / 180;
            
            setTimeout(() => {
                CyberSynth.playStrike();
                striker.vx = Math.cos(rad) * power;
                striker.vy = Math.sin(rad) * power;
                carromFired = true;
                addLog(`AI [${currentAIDifficulty.toUpperCase()}] releases striker shot!`);
            }, 600);
        }

        function toggleCarromSliders() {
            let panel = document.getElementById('carromSlidersPanel');
            let btn = document.getElementById('carromSlidersToggle');
            if (panel) {
                panel.classList.toggle('expanded');
                if (btn) btn.textContent = panel.classList.contains('expanded') ? '⚙️ Manual Controls ▴' : '⚙️ Manual Controls ▾';
            }
        }

        document.getElementById('carromPositionSlider').addEventListener('input', (e) => {
            let isMyTurn = (isAIGame || isPassAndPlay) ? (activeTurn === 'localPlayer') : (socket && activeTurn === socket.id);
            if (isMyTurn && striker.vx === 0 && striker.vy === 0) {
                striker.x = parseFloat(e.target.value);
            }
        });

        // Pointer/Touch interactions for direct board control
        let isDraggingStriker = false;

        function getCarromMousePos(e) {
            let rect = carromCanvas.getBoundingClientRect();
            let scaleX = 520 / rect.width;
            let scaleY = 520 / rect.height;
            return {
                x: (e.clientX - rect.left) * scaleX,
                y: (e.clientY - rect.top) * scaleY
            };
        }

        function handleCarromPointerDown(e) {
            let isMyTurn = (isAIGame || isPassAndPlay) ? (activeTurn === 'localPlayer') : (socket && activeTurn === socket.id);
            if (!isMyTurn || striker.vx !== 0 || striker.vy !== 0) return;

            let pos = getCarromMousePos(e);
            let baselineY = playerRole === 'black' ? 80 : 440;
            let dx = pos.x - striker.x;
            let dy = pos.y - striker.y;
            let distToStriker = Math.sqrt(dx * dx + dy * dy);

            if (distToStriker < 28) {
                // Slingshot drag
                isSlingshotMode = true;
                slingshotDragStart = { x: striker.x, y: striker.y };
                slingshotDragCurrent = { x: pos.x, y: pos.y };
                drawCarromBoard();
            } else if (Math.abs(pos.y - baselineY) < 32 && pos.x >= 90 && pos.x <= 430) {
                // Horizontal slider drag
                isDraggingStriker = true;
                let clampedX = Math.max(100, Math.min(420, pos.x));
                striker.x = clampedX;
                let slider = document.getElementById('carromPositionSlider');
                if (slider) slider.value = clampedX;
                drawCarromBoard();
            } else {
                aimStrikerAt(pos.x, pos.y);
            }
        }

        function handleCarromPointerMove(e) {
            let isMyTurn = (isAIGame || isPassAndPlay) ? (activeTurn === 'localPlayer') : (socket && activeTurn === socket.id);
            if (!isMyTurn || striker.vx !== 0 || striker.vy !== 0) return;

            let pos = getCarromMousePos(e);

            if (isSlingshotMode) {
                slingshotDragCurrent = pos;
                let dx = pos.x - striker.x;
                let dy = pos.y - striker.y;
                let dist = Math.sqrt(dx * dx + dy * dy);
                
                let angle = Math.atan2(-dy, -dx) * 180 / Math.PI;
                if (playerRole === 'white' && angle > 0) angle -= 360;
                
                let angleSlider = document.getElementById('carromAngleSlider');
                if (angleSlider) {
                    let minA = parseFloat(angleSlider.min);
                    let maxA = parseFloat(angleSlider.max);
                    let clampedAngle = Math.max(minA, Math.min(maxA, angle));
                    angleSlider.value = clampedAngle;
                }
                
                let powerSlider = document.getElementById('carromPowerSlider');
                if (powerSlider) {
                    let maxP = parseFloat(powerSlider.max) || 30;
                    let minP = parseFloat(powerSlider.min) || 5;
                    let power = Math.max(minP, Math.min(maxP, (dist / 90) * maxP));
                    powerSlider.value = power;
                }
                
                drawCarromBoard();
            } else if (isDraggingStriker) {
                let clampedX = Math.max(100, Math.min(420, pos.x));
                striker.x = clampedX;
                let slider = document.getElementById('carromPositionSlider');
                if (slider) slider.value = clampedX;
                drawCarromBoard();
            } else if (e.buttons === 1) { // Left-click drag
                aimStrikerAt(pos.x, pos.y);
            }
        }

        function handleCarromPointerUp(e) {
            if (isSlingshotMode) {
                isSlingshotMode = false;
                let dx = slingshotDragCurrent.x - striker.x;
                let dy = slingshotDragCurrent.y - striker.y;
                let dist = Math.sqrt(dx * dx + dy * dy);
                
                if (dist > 12) {
                    executeCarromStrike();
                } else {
                    drawCarromBoard();
                }
            }
            isDraggingStriker = false;
        }

        function aimStrikerAt(targetX, targetY) {
            let dx = targetX - striker.x;
            let dy = targetY - striker.y;
            let angle = Math.atan2(dy, dx) * 180 / Math.PI;

            let angleSlider = document.getElementById('carromAngleSlider');
            if (angleSlider) {
                let minA = parseFloat(angleSlider.min);
                let maxA = parseFloat(angleSlider.max);

                if (playerRole === 'white' && angle > 0) {
                    angle -= 360;
                }

                let clampedAngle = Math.max(minA, Math.min(maxA, angle));
                angleSlider.value = clampedAngle;
                drawCarromBoard();
            }
        }

        carromCanvas.addEventListener('mousedown', handleCarromPointerDown);
        carromCanvas.addEventListener('mousemove', handleCarromPointerMove);
        window.addEventListener('mouseup', handleCarromPointerUp);

        carromCanvas.addEventListener('touchstart', (e) => {
            if (e.touches.length > 0) {
                handleCarromPointerDown(e.touches[0]);
                e.preventDefault();
            }
        }, { passive: false });

        carromCanvas.addEventListener('touchmove', (e) => {
            if (e.touches.length > 0) {
                handleCarromPointerMove(e.touches[0]);
                e.preventDefault();
            }
        }, { passive: false });

        carromCanvas.addEventListener('touchend', (e) => {
            handleCarromPointerUp();
        });

        // Unified PC Keyboard Shortcuts for Carrom and Ludo
        window.addEventListener('keydown', (e) => {
            // Bypass if focusing text input fields (nickname, verification number, etc.)
            if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) {
                return;
            }

            let key = e.key.toLowerCase();

            if (activeGameType === 'carrom') {
                let isMyTurn = (isAIGame || isPassAndPlay) ? (activeTurn === 'localPlayer') : (socket && activeTurn === socket.id);
                if (isMyTurn && striker.vx === 0 && striker.vy === 0) {
                    let posSlider = document.getElementById('carromPositionSlider');
                    let angSlider = document.getElementById('carromAngleSlider');
                    let pwrSlider = document.getElementById('carromPowerSlider');

                    if (key === 'arrowleft' || key === 'a') {
                        let val = parseFloat(posSlider.value) - 10;
                        posSlider.value = Math.max(parseFloat(posSlider.min), val);
                        striker.x = parseFloat(posSlider.value);
                        drawCarromBoard();
                        e.preventDefault();
                    } else if (key === 'arrowright' || key === 'd') {
                        let val = parseFloat(posSlider.value) + 10;
                        posSlider.value = Math.min(parseFloat(posSlider.max), val);
                        striker.x = parseFloat(posSlider.value);
                        drawCarromBoard();
                        e.preventDefault();
                    } else if (key === 'arrowup' || key === 'w') {
                        let val = parseFloat(angSlider.value) - 4;
                        angSlider.value = Math.max(parseFloat(angSlider.min), val);
                        drawCarromBoard();
                        e.preventDefault();
                    } else if (key === 'arrowdown' || key === 's') {
                        let val = parseFloat(angSlider.value) + 4;
                        angSlider.value = Math.min(parseFloat(angSlider.max), val);
                        drawCarromBoard();
                        e.preventDefault();
                    } else if (key === 'q') {
                        let val = parseFloat(pwrSlider.value) - 2;
                        pwrSlider.value = Math.max(parseFloat(pwrSlider.min), val);
                        e.preventDefault();
                    } else if (key === 'e') {
                        let val = parseFloat(pwrSlider.value) + 2;
                        pwrSlider.value = Math.min(parseFloat(pwrSlider.max), val);
                        e.preventDefault();
                    } else if (key === ' ' || key === 'enter') {
                        executeCarromStrike();
                        e.preventDefault();
                    }
                }
            } else if (activeGameType === 'ludo') {
                let isMyTurn = (isAIGame || isPassAndPlay) ? (activeTurn === 'localPlayer') : (socket && activeTurn === socket.id);
                if (isMyTurn) {
                    if (diceValue === null && !isRolling) {
                        if (key === ' ' || key === 'enter') {
                            rollLudoDie();
                            e.preventDefault();
                        }
                    } else if (diceValue !== null) {
                        let myColor = isPassAndPlay ? playerRole : (isAIGame ? 'red' : playerRole);
                        if (key === '1') { moveLudoToken(myColor, 0); e.preventDefault(); }
                        else if (key === '2') { moveLudoToken(myColor, 1); e.preventDefault(); }
                        else if (key === '3') { moveLudoToken(myColor, 2); e.preventDefault(); }
                        else if (key === '4') { moveLudoToken(myColor, 3); e.preventDefault(); }
                    }
                }
            }
        });

        // Initialize active arena routing
        function initializeGameArena(gameType, data) {
            if (gameType === 'chess') {
                initializeChess(data);
            } else if (gameType === 'ludo') {
                initializeLudo(data);
            } else if (gameType === 'carrom') {
                initializeCarrom(data);
            }
        }
