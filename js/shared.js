        // Placeholder to prevent ReferenceError during script load. Overridden by page-specific scripts.
        if (typeof window.updateProfileUI === 'undefined') {
            window.updateProfileUI = function() {};
        }

        // Firebase configuration
        const firebaseConfig = {
            apiKey: "AIzaSyD0et5XhzuWHEBoWD4p8Kk3jKDboWPAwpM",
            authDomain: "neonslitherauth.firebaseapp.com",
            projectId: "neonslitherauth",
            storageBucket: "neonslitherauth.firebasestorage.app",
            messagingSenderId: "753963497188",
            appId: "1:753963497188:web:b9379cf7fe29f9f9bf1ef1",
            measurementId: "G-MMMZ7ZYWC9"
        };

        let useRealSMS = false;
        let db = null;
        let serverUrl = "";
        let userUnsubscribe = null;
        window.upiId = "9120556319@fam";
        window.upiName = "Cyber Arena Games";

        // Custom synthesizer engine
        const CyberSynth = {
            ctx: null,
            isSFXEnabled: true,
            isMusicPlaying: false,
            musicTimer: null,
            musicStep: 0,
            init() {
                if (!this.ctx) {
                    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
                }
                if (this.ctx.state === 'suspended') {
                    this.ctx.resume();
                }
            },
            playTone(freq, type, duration, slideToFreq = null, isMusic = false) {
                if (!isMusic && !this.isSFXEnabled) return;
                try {
                    this.init();
                    let osc = this.ctx.createOscillator();
                    let gain = this.ctx.createGain();
                    
                    osc.type = type;
                    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
                    if (slideToFreq) {
                        osc.frequency.exponentialRampToValueAtTime(slideToFreq, this.ctx.currentTime + duration);
                    }
                    
                    let vol = isMusic ? 0.04 : 0.15;
                    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
                    
                    osc.connect(gain);
                    gain.connect(this.ctx.destination);
                    
                    osc.start();
                    osc.stop(this.ctx.currentTime + duration);
                } catch (e) {
                    console.warn("Synth audio error:", e);
                }
            },
            playDice() {
                this.playTone(200, 'sawtooth', 0.25, 800);
            },
            playMove() {
                this.playTone(600, 'sine', 0.08, 400);
            },
            playCapture() {
                this.playTone(400, 'triangle', 0.15, 150);
            },
            playStrike() {
                this.playTone(800, 'square', 0.18, 50);
            },
            playWarning() {
                this.playTone(150, 'sawtooth', 0.35, 120);
            },
            playVictory() {
                let notes = [261.63, 329.63, 392.00, 523.25]; // C major arpeggio
                notes.forEach((note, idx) => {
                    setTimeout(() => {
                        this.playTone(note, 'triangle', 0.25);
                    }, idx * 120);
                });
            },
            startMusic() {
                if (this.isMusicPlaying) return;
                this.init();
                this.isMusicPlaying = true;
                this.musicStep = 0;
                
                // Synthwave scheduler loops every 250ms (16th notes at 120 BPM)
                const bassline = [110, 110, 130.81, 98, 110, 110, 130.81, 98, 87.31, 87.31, 110, 98, 82.41, 82.41, 98, 73.42]; // Bass in A minor / G / F / E
                const leadMelody = [
                    440, 0, 523.25, 0, 659.25, 0, 493.88, 0,
                    523.25, 0, 440, 0, 392, 0, 493.88, 0
                ];

                this.musicTimer = setInterval(() => {
                    if (!this.isMusicPlaying) return;
                    
                    let step = this.musicStep % 16;
                    
                    // Play bass pluck on 8th notes (steps 0, 2, 4, etc.)
                    if (step % 2 === 0) {
                        let bassFreq = bassline[Math.floor(step / 2) % bassline.length] / 2; // drop octave
                        this.playTone(bassFreq, 'sawtooth', 0.2, null, true);
                    }
                    
                    // Play lead arpeggio notes on selected beats
                    let leadFreq = leadMelody[step];
                    if (leadFreq > 0 && Math.random() > 0.15) {
                        this.playTone(leadFreq, 'sine', 0.35, null, true);
                    }
                    
                    this.musicStep++;
                }, 250);
            },
            stopMusic() {
                this.isMusicPlaying = false;
                if (this.musicTimer) {
                    clearInterval(this.musicTimer);
                    this.musicTimer = null;
                }
            }
        };

        function toggleSynthMusic() {
            let btn = document.getElementById('musicToggleBtn');
            if (CyberSynth.isMusicPlaying) {
                CyberSynth.stopMusic();
                btn.innerText = "🎵 Play Music";
                btn.classList.remove('active');
            } else {
                CyberSynth.startMusic();
                btn.innerText = "⏸ Pause Music";
                btn.classList.add('active');
            }
        }

        function toggleSFX() {
            let btn = document.getElementById('sfxToggleBtn');
            CyberSynth.isSFXEnabled = !CyberSynth.isSFXEnabled;
            if (CyberSynth.isSFXEnabled) {
                btn.innerText = "🔊 SFX On";
                btn.classList.remove('muted');
            } else {
                btn.innerText = "🔇 SFX Off";
                btn.classList.add('muted');
            }
        }

        // ─────────────────────────────────────────────────────
        //  TIMER SYSTEM
        //  • Chess  → real chess clock (per-player budget by difficulty)
        //  • Ludo / Carrom → 60-second turn timer
        // ─────────────────────────────────────────────────────
        let turnTimerInterval = null;
        let turnTimerValue    = 60;

        // Chess clock state — declared here as safe fallbacks so ludo/carrom pages
        // don't throw ReferenceError. chess.js will assign real values on chess pages.
        let chessClockInterval = null;
        let chessClockActive   = false;

        // Chess clock state
        // Start 60s turn timer (Ludo & Carrom)
        function startTurnTimer() {
            stopAllTimers();
            turnTimerValue = 60;
            let timerEl = document.getElementById('hudTurnTimer');
            if (timerEl) { timerEl.style.display = 'block'; timerEl.innerText = '60s'; timerEl.style.color = '#60efff'; }
            let clockContainer = document.getElementById('chessClockContainer');
            if (clockContainer) clockContainer.style.display = 'none';

            turnTimerInterval = setInterval(() => {
                turnTimerValue--;
                if (timerEl) timerEl.innerText = `${turnTimerValue}s`;

                if (turnTimerValue <= 10) {
                    if (timerEl) timerEl.style.color = '#dc2626';
                    CyberSynth.playWarning(); // beep every second in last 10s
                }
                if (turnTimerValue <= 5) {
                    CyberSynth.playWarning(); // double-beep in last 5s
                }

                if (turnTimerValue <= 0) {
                    stopAllTimers();
                    let isMyTurn = isAIGame ? (activeTurn === 'localPlayer') : true;
                    handleTurnTimeout(isMyTurn);
                }
            }, 1000);
        }

        // Stop ALL timer intervals
        function stopAllTimers() {
            if (turnTimerInterval)  { clearInterval(turnTimerInterval);  turnTimerInterval  = null; }
            if (chessClockInterval) { clearInterval(chessClockInterval); chessClockInterval = null; }
            chessClockActive = false;
        }

        // Called by updateTurnHUD and game start functions
        function resetTurnTimer() {
            if (activeGameType === 'chess') {
                // Chess clock ticks continuously — just update display
                // Guard with typeof in case chess.js hasn't loaded (e.g. dev tools)
                if (chessClockActive) {
                    if (typeof updateChessClockDisplay === 'function') updateChessClockDisplay();
                } else {
                    if (typeof startChessClock === 'function') startChessClock();
                }
            } else {
                // Ludo / Carrom — 60s per turn
                startTurnTimer();
            }
        }

        function handleTurnTimeout(isMyTurn) {
            if (isPassAndPlay) {
                addLog("Time ran out!");
                if (activeGameType === 'chess') {
                    let winner = playerRole === 'white' ? "Player 2 (Black)" : "Player 1 (White)";
                    showMatchWinner({ youWon: true, prizeCredits: 0, winnerName: winner + " (Time Out)" });
                } else if (activeGameType === 'ludo') {
                    diceValue = null;
                    passLudoTurn();
                } else if (activeGameType === 'carrom') {
                    carromFired = false;
                    striker.vx = 0; striker.vy = 0;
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
                    updateTurnHUD();
                }
            } else {
                addLog(isMyTurn ? "You ran out of time!" : "Opponent ran out of time!");
                if (isAIGame) {
                    if (activeGameType === 'chess') {
                        if (isMyTurn) {
                            showMatchWinner({ youWon: false, prizeCredits: 0, winnerName: "Practice Cyber AI (Time Out)" });
                        } else {
                            showMatchWinner({ youWon: true, prizeCredits: 0, winnerName: playerNickname + " (Time Out)" });
                        }
                    } else if (activeGameType === 'ludo') {
                        diceValue = null;
                        passLudoTurn();
                    } else if (activeGameType === 'carrom') {
                        carromFired = false;
                        striker.vx = 0; striker.vy = 0;
                        if (activeTurn === 'localPlayer') {
                            activeTurn = 'aiPlayer';
                            updateTurnHUD();
                            setTimeout(triggerCarromAI, 1000);
                        } else {
                            activeTurn = 'localPlayer';
                            updateTurnHUD();
                        }
                    }
                } else {
                    if (isMyTurn) {
                        if (activeGameType === 'chess') {
                            if (socket) socket.emit('concede_match');
                            returnToMainMenu();
                        } else if (activeGameType === 'ludo') {
                            if (socket) socket.emit('ludo_move_token', { tokenIndex: -1 });
                        } else if (activeGameType === 'carrom') {
                            if (socket) socket.emit('carrom_turn_end', { scoreState: {} });
                        }
                    }
                }
            }
        }

        // Leaderboard logic
        function loadLeaderboard() {
            let list = document.getElementById('leaderboardList');
            if (!list) return;
            
            if (db) {
                db.collection('users').orderBy('credits', 'desc').limit(5).get().then(snapshot => {
                    list.innerHTML = '';
                    let idx = 1;
                    snapshot.forEach(doc => {
                        let u = doc.data();
                        let row = document.createElement('div');
                        row.style.display = 'flex';
                        row.style.justify = 'space-between';
                        row.style.alignItems = 'center';
                        row.style.padding = '8px 16px';
                        row.style.background = 'rgba(255,255,255,0.02)';
                        row.style.borderRadius = '30px';
                        row.style.border = '1px solid rgba(255,255,255,0.05)';
                        
                        let rankColor = idx === 1 ? '#ffcc00' : (idx === 2 ? '#cccccc' : (idx === 3 ? '#cd7f32' : '#8a8ab0'));
                        let badge = idx === 1 ? '🥇' : (idx === 2 ? '🥈' : (idx === 3 ? '🥉' : `#${idx}`));
                        
                        let userDisplayName = u.username || u.phone || u.email || 'Player';
                        let isMe = u.phone === loggedInPhone || u.email === loggedInUser || u.username === loggedInUser || doc.id === loggedInUser;
                        let maskedName = isMe ? (userDisplayName + ' (You)') : (userDisplayName.length > 6 ? userDisplayName.substring(0, 6) + '****' : userDisplayName + '***');

                        row.innerHTML = `
                            <div style="display:flex; align-items:center; gap:12px;">
                                <span style="font-weight:800; color:${rankColor}; font-size:16px;">${badge}</span>
                                <span style="font-weight:600; color:#fff;">${maskedName}</span>
                            </div>
                            <span style="font-weight:800; color:var(--neon-primary);">${u.credits || 0} Credits</span>
                        `;
                        list.appendChild(row);
                        idx++;
                    });
                    if (snapshot.empty) {
                        list.innerHTML = '<div style="text-align:center; color:#8a8ab0; font-size:13px;">No standings recorded yet.</div>';
                    }
                }).catch(err => {
                    console.log("Firestore leaderboard err:", err);
                    loadMockLeaderboard();
                });
            } else {
                loadMockLeaderboard();
            }
        }

        function loadMockLeaderboard() {
            let list = document.getElementById('leaderboardList');
            if (!list) return;
            
            let mockUsers = [
                { name: "Neon_Rider_481", credits: 245 },
                { name: "Volt_Shadow_192", credits: 180 },
                { name: "Cyber_Ghost_883", credits: 125 },
                { name: "Glitch_Hunter_294", credits: 95 },
                { name: "Byte_Phantom_604", credits: 60 }
            ];
            
            list.innerHTML = '';
            mockUsers.forEach((u, idx) => {
                let row = document.createElement('div');
                row.style.display = 'flex';
                row.style.justify = 'space-between';
                row.style.alignItems = 'center';
                row.style.padding = '8px 16px';
                row.style.background = 'rgba(255,255,255,0.02)';
                row.style.borderRadius = '30px';
                row.style.border = '1px solid rgba(255,255,255,0.05)';
                
                let rankColor = idx === 0 ? '#ffcc00' : (idx === 1 ? '#cccccc' : (idx === 2 ? '#cd7f32' : '#8a8ab0'));
                let badge = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : `#${idx+1}`));
                
                row.innerHTML = `
                    <div style="display:flex; align-items:center; gap:12px;">
                        <span style="font-weight:800; color:${rankColor}; font-size:16px;">${badge}</span>
                        <span style="font-weight:600; color:#fff;">${u.name}</span>
                    </div>
                    <span style="font-weight:800; color:var(--neon-primary);">${u.credits} Credits</span>
                `;
                list.appendChild(row);
            });
        }

        // Theme switching logic — only Light and Dark
        let currentTheme = localStorage.getItem('cyberTheme') || 'dark';
        
        function applyTheme(themeName) {
            document.body.className = '';
            if (themeName === 'dark') {
                document.body.classList.add('theme-dark');
            }
            // light theme = no class (uses :root defaults)
            
            let btn = document.getElementById('themeToggleBtn');
            if (btn) {
                btn.innerText = themeName === 'light' ? '☀️ Light' : '🌙 Dark';
            }
            localStorage.setItem('cyberTheme', themeName);
            currentTheme = themeName;
            
            // Redraw canvases on theme change
            if (activeGameType === 'ludo' && typeof ludoCanvas !== 'undefined' && ludoCanvas && ludoCanvas.style.display === 'block') {
                drawLudoBoard();
            } else if (activeGameType === 'carrom' && typeof carromCanvas !== 'undefined' && carromCanvas && carromCanvas.style.display === 'block') {
                drawCarromBoard();
            }
        }
        
        function toggleTheme() {
            CyberSynth.playMove();
            applyTheme(currentTheme === 'light' ? 'dark' : 'light');
        }

        // Emotes transmission
        function sendEmote(emote) {
            CyberSynth.playMove();
            addLog(`You: ${emote}`);
            if (isAIGame) {
                setTimeout(() => {
                    const aiEmotes = ['👍', '🔥', '🎮', '👑', '😱', '😭', '😮', '🧠'];
                    let reply = aiEmotes[Math.floor(Math.random() * aiEmotes.length)];
                    addLog(`AI: ${reply}`);
                    CyberSynth.playWarning();
                }, 800);
            } else if (socket) {
                socket.emit('send_emote', { emote: emote });
            }
        }

        // Custom Cyber Toast Notification
        function showCyberToast(title, message, type = 'info') {
            let toast = document.getElementById('cyberToast');
            let iconEl = document.getElementById('cyberToastIcon');
            let titleEl = document.getElementById('cyberToastTitle');
            let msgEl = document.getElementById('cyberToastMsg');
            
            if (!toast || !iconEl || !titleEl || !msgEl) return;
            
            toast.className = `cyber-toast ${type}`;
            titleEl.innerText = title;
            msgEl.innerText = message;
            
            if (type === 'success') {
                iconEl.innerText = '✓';
                titleEl.style.color = '#00ff87';
            } else if (type === 'danger') {
                iconEl.innerText = '✕';
                titleEl.style.color = '#ff0055';
            } else if (type === 'warning') {
                iconEl.innerText = '⚠';
                titleEl.style.color = '#ffcc00';
            } else {
                iconEl.innerText = 'ℹ';
                titleEl.style.color = '#60efff';
            }
            
            toast.classList.add('show');
            setTimeout(() => {
                toast.classList.remove('show');
            }, 4000);
        }

        // Custom Neon Confirm Modal
        function showCustomConfirm(message, onConfirm) {
            let modal = document.getElementById('confirmModal');
            let textEl = document.getElementById('confirmModalText');
            let yesBtn = document.getElementById('confirmModalYes');
            let noBtn = document.getElementById('confirmModalNo');
            
            if (!modal || !textEl || !yesBtn || !noBtn) return;
            
            textEl.innerText = message;
            modal.style.display = 'flex';
            
            let newYes = yesBtn.cloneNode(true);
            let newNo = noBtn.cloneNode(true);
            yesBtn.parentNode.replaceChild(newYes, yesBtn);
            noBtn.parentNode.replaceChild(newNo, noBtn);
            
            newYes.onclick = () => {
                modal.style.display = 'none';
                onConfirm();
            };
            newNo.onclick = () => {
                modal.style.display = 'none';
            };
        }

        // Generate Cool Random Neon Cyber Tag
        function generateRandomCyberTag() {
            const prefixes = ["Neon", "Cyber", "Quantum", "Volt", "Glitch", "Byte", "Pixel", "Vector", "Apex", "Grid", "Laser", "Helix"];
            const suffixes = ["Strikr", "Shadow", "Rider", "Ghost", "Runner", "Hunter", "Matrix", "Rebel", "Daemon", "Phantom", "Raptor"];
            let pref = prefixes[Math.floor(Math.random() * prefixes.length)];
            let suff = suffixes[Math.floor(Math.random() * suffixes.length)];
            let num = Math.floor(100 + Math.random() * 900);
            return `${pref}_${suff}_${num}`;
        }

        // Absolute URL resolver helper for custom servers
        function getAbsoluteUrl(path) {
            let target = document.getElementById('serverUrlInput').value.trim() || serverUrl;
            if (target) {
                if (!target.startsWith('http://') && !target.startsWith('https://')) {
                    target = window.location.protocol + '//' + target;
                }
                return target.replace(/\/+$/, '') + path;
            }
            return path;
        }

        function loadServerConfig() {
            if (db) {
                db.collection('system').doc('config').get().then(doc => {
                    if (doc.exists) {
                        const data = doc.data();
                        if (data.serverUrl) {
                            serverUrl = data.serverUrl;
                            let input = document.getElementById('serverUrlInput');
                            if (input && !input.value.trim()) {
                                input.value = serverUrl;
                            }
                        }
                        if (data.upiId) {
                            window.upiId = data.upiId;
                        }
                        if (data.upiName) {
                            window.upiName = data.upiName;
                        }
                        console.log("[SYSTEM] Configuration loaded from Firestore:", { serverUrl, upiId: window.upiId, upiName: window.upiName });
                    }
                }).catch(err => {
                    console.log("[SYSTEM] Firestore config read skipped or failed.", err);
                });
            }
        }
        
        // Auto-detect if user added real keys
        if (typeof firebase !== 'undefined' && firebaseConfig.apiKey !== "YOUR_API_KEY") {
            try {
                useRealSMS = (window.location.hostname !== "localhost" && 
                              window.location.hostname !== "127.0.0.1" && 
                              window.location.protocol !== "file:");
                firebase.initializeApp(firebaseConfig);
                if (typeof firebase.analytics === 'function') {
                    firebase.analytics();
                }
                db = firebase.firestore();
                loadServerConfig();

                firebase.auth().onAuthStateChanged((user) => {
                    if (user) {
                        let username = user.displayName || user.email.split('@')[0];
                        loggedInUser = username;
                        loggedInPhone = username;
                        localStorage.setItem('slitherLoggedInUser', username);
                        localStorage.setItem('slitherLoggedInPhone', username);
                        
                        let profile = getLocalUserData(username);
                        profile.email = user.email;
                        profile.isVerified = user.emailVerified;
                        saveLocalUserData(username, profile);

                        // Sync to Firestore so admin panel can see this user
                        syncUserToFirestore(user.uid, username, user.email, {
                            emailVerified: user.emailVerified,
                            credits: profile.credits
                        });
                        
                        // Setup global real-time Firestore listener to auto-update credits and subExpiry
                        if (userUnsubscribe) {
                            userUnsubscribe();
                            userUnsubscribe = null;
                        }
                        userUnsubscribe = db.collection('users').doc(user.uid).onSnapshot(doc => {
                            if (doc.exists) {
                                const data = doc.data();
                                const firestoreCredits = data.credits;
                                const firestoreSubExpiry = data.subExpiry;
                                const firestoreLastSpinTime = data.lastSpinTime;
                                
                                let prof = getLocalUserData(username);
                                let changed = false;
                                
                                if (firestoreCredits !== undefined && firestoreCredits !== prof.credits) {
                                    prof.credits = firestoreCredits;
                                    userCredits = firestoreCredits;
                                    changed = true;
                                }
                                if (firestoreSubExpiry !== undefined && firestoreSubExpiry !== prof.subExpiry) {
                                    prof.subExpiry = firestoreSubExpiry;
                                    subExpiry = firestoreSubExpiry;
                                    changed = true;
                                }
                                if (firestoreLastSpinTime !== undefined && firestoreLastSpinTime !== prof.lastSpinTime) {
                                    prof.lastSpinTime = firestoreLastSpinTime;
                                    changed = true;
                                }
                                
                                if (changed) {
                                    saveLocalUserData(username, prof);
                                    
                                    // Highlight/animate credit display if it changed and element is on page
                                    let cEl = document.getElementById('profileCredits') || document.getElementById('lobbyCredits');
                                    if (cEl) {
                                        cEl.style.transition = 'color 0.3s, transform 0.3s';
                                        cEl.style.color = '#00ff87';
                                        cEl.style.transform = 'scale(1.2)';
                                        setTimeout(() => { cEl.style.transform = 'scale(1)'; }, 400);
                                    }
                                    
                                    if (typeof updateProfileUI === 'function') {
                                        updateProfileUI();
                                    }
                                    if (typeof updateSpinCooldownUI === 'function') {
                                        updateSpinCooldownUI();
                                    }
                                    checkPendingPayments(user.uid, user.email);
                                }
                            }
                        }, err => {
                            console.warn("Firestore snapshot listener error:", err);
                        });
                        
                        // Smooth fade-out animation on login screen (Firebase auth state)
                        const lsEl = document.getElementById('loginScreen');
                        if (lsEl) {
                            lsEl.classList.add('fade-out');
                            setTimeout(() => {
                                lsEl.style.display = 'none';
                                lsEl.classList.remove('fade-out');
                            }, 450);
                        }
                        const startScreen = document.getElementById('startScreen');
                        if (startScreen) startScreen.style.display = 'flex';
                        checkPendingPayments(user.uid, user.email);
                        
                        if (typeof updateProfileUI === 'function') {
                            updateProfileUI();
                        }
                        if (typeof startRealTimeVerificationPolling === 'function') {
                            startRealTimeVerificationPolling();
                        }
                    } else {
                        if (userUnsubscribe) {
                            userUnsubscribe();
                            userUnsubscribe = null;
                        }
                    }
                });

                if (useRealSMS && document.getElementById('sendOtpBtn')) {
                    window.recaptchaVerifier = new firebase.auth.RecaptchaVerifier('sendOtpBtn', {
                        'size': 'invisible'
                    });
                }

                // Check for ?set_server query parameter to update active server URL in Firestore
                const urlParams = new URLSearchParams(window.location.search);
                const newServer = urlParams.get('set_server');
                if (newServer) {
                    db.collection('system').doc('config').set({ serverUrl: newServer }, { merge: true })
                        .then(() => {
                            console.log("[SYSTEM] Server URL updated in Firestore to:", newServer);
                            serverUrl = newServer;
                            showCyberToast("Config Updated", "Database server URL successfully updated to: " + newServer, "success");
                        })
                        .catch(err => {
                            console.error("[SYSTEM] Failed to write Server URL to Firestore:", err);
                        });
                }
            } catch (err) {
                console.warn("[SYSTEM] Firebase initialization failed. Falling back to local offline/mock mode.", err);
                db = null;
                useRealSMS = false;
            }
        }

        // State Management
        let loggedInUser = localStorage.getItem('slitherLoggedInUser') || null;
        let loggedInPhone = loggedInUser; // Alias for backward compatibility
        let userCredits = 0;
        let subExpiry = 0;
        let generatedOTP = '';
        let confirmationResult = null;
        let activeGameType = 'chess';
        let socket = null;
        let playerNickname = 'Player';
        let activeMatchId = null;
        let playerRole = null; // 'white'/'black' for chess, color for ludo
        let activeTurn = null; // socketId of active turn
        let myTeamList = {}; // playerId -> playerInfo
        let isAIGame = false;
        let isPassAndPlay = false;
        let matchEnded = false;
        let currentAIDifficulty = 'medium'; // 'easy', 'medium', 'hard', or 'extreme'
        let ludoPlayerCount = 4;   // 2, 3, or 4 — for Pass & Play
        let ludoActivePlayers = ['red', 'green', 'yellow', 'blue']; // active colors for this match

        // Weighted random AI difficulty: 30% extreme, 20% hard, 30% medium, 20% easy
        function pickAIDifficulty() {
            let r = Math.random();
            if (r < 0.3) {
                currentAIDifficulty = 'extreme';
            } else if (r < 0.5) {
                currentAIDifficulty = 'hard';
            } else if (r < 0.8) {
                currentAIDifficulty = 'medium';
            } else {
                currentAIDifficulty = 'easy';
            }
            return currentAIDifficulty;
        }

        // Award 2 credits when player beats AI
        function awardAIVictoryCredits() {
            if (!loggedInPhone) return;
            let profile = getLocalUserData(loggedInPhone);
            profile.credits = (profile.credits || 0) + 2;
            saveLocalUserData(loggedInPhone, profile);
            userCredits = profile.credits;
            
            // Sync to Firestore
            syncCreditsToFirestore(userCredits, profile.subExpiry);
            
            updateProfileUI();
        }


        // Local Profile Database Helpers
        function getLocalUserData(username) {
            let key = "user_profile_" + username;
            let dataStr = localStorage.getItem(key);
            if (dataStr) {
                try {
                    return JSON.parse(dataStr);
                } catch(e) {
                    console.error("Error parsing user profile data", e);
                }
            }
            // Default profile for new users
            let newProfile = {
                username: username,
                nickname: username,
                email: "",
                isVerified: false,
                credits: 10,
                subExpiry: 0
            };
            saveLocalUserData(username, newProfile);
            return newProfile;
        }

        function saveLocalUserData(username, data) {
            let key = "user_profile_" + username;
            localStorage.setItem(key, JSON.stringify(data));
        }

        // Sync local profile → Firestore users/{uid}
        function syncUserToFirestore(uid, username, email, extra) {
            if (!db || !uid) return;
            const data = {
                uid: uid,
                username: username || 'Player',
                email: email || '',
                emailVerified: (extra && extra.emailVerified) || false,
                credits: (extra && extra.credits !== undefined) ? extra.credits : 10,
                lastLogin: Date.now(),
                updatedAt: Date.now(),
                appVersion: '2.0'
            };
            if (extra && extra.phone) data.phone = extra.phone;
            // Preserve createdAt if already set
            db.collection('users').doc(uid).get().then(doc => {
                if (!doc.exists) {
                    data.createdAt = Date.now();
                    db.collection('users').doc(uid).set(data).catch(e => console.warn('[Sync]', e));
                } else {
                    // Only update non-credit fields so admin credit adjustments aren't overwritten
                    const updateData = {
                        uid: data.uid,
                        username: data.username,
                        email: data.email,
                        emailVerified: data.emailVerified,
                        lastLogin: data.lastLogin,
                        updatedAt: data.updatedAt,
                        appVersion: data.appVersion
                    };
                    if (data.phone) updateData.phone = data.phone;
                    // Only set credits if not already set (first time)
                    if (!doc.data().credits && doc.data().credits !== 0) updateData.credits = data.credits;
                    db.collection('users').doc(uid).update(updateData).catch(e => console.warn('[Sync]', e));
                }
            }).catch(() => {
                db.collection('users').doc(uid).set(data, { merge: true }).catch(e => console.warn('[Sync]', e));
            });
        }

        // Check if user has a pending payment and show banner
        function checkPendingPayments(uid, email) {
            if (!db) return;
            const identifier = email || uid;
            let query;
            if (identifier && identifier.includes('@')) {
                query = db.collection('transactions').where('email', '==', identifier).where('status', '==', 'pending').limit(1);
            } else {
                query = db.collection('transactions').where('uid', '==', uid).where('status', '==', 'pending').limit(1);
            }
            query.get().then(snap => {
                const banner = document.getElementById('pendingPaymentBanner');
                if (banner && !snap.empty) {
                    const tx = snap.docs[0].data();
                    banner.innerHTML = `⏳ <strong>Payment Pending:</strong> ₹${tx.amount || 0} for ${tx.credits || 0} Credits — Being reviewed. Credits added within 24 hrs.`;
                    banner.style.display = 'block';
                } else if (banner) {
                    banner.style.display = 'none';
                }
            }).catch(() => {});
        }

        

        function updateCreditDisplay() {
            let creditsEl = document.getElementById('profileCredits');
            if (creditsEl) creditsEl.innerText = `${userCredits} CR`;
        }

        function toggleAuthTab(tab) {
            let tabLogin = document.getElementById('tabLogin');
            let tabRegister = document.getElementById('tabRegister');
            let loginView = document.getElementById('authLoginView');
            let registerView = document.getElementById('authRegisterView');
            
            if (tab === 'login') {
                tabLogin.classList.add('active');
                tabRegister.classList.remove('active');
                
                loginView.style.display = 'block';
                registerView.style.display = 'none';
            } else {
                tabRegister.classList.add('active');
                tabLogin.classList.remove('active');
                
                loginView.style.display = 'none';
                registerView.style.display = 'block';
            }
        }

        // Submit registration (Username, Email, Password)
        function submitRegister() {
            let username = document.getElementById('registerUsername').value.trim();
            let email = document.getElementById('registerEmail').value.trim();
            let password = document.getElementById('registerPassword').value;
            
            if (!username || !email || !password) {
                showCyberToast("Missing Fields", "Please fill in all registration fields.", "warning");
                return;
            }
            
            if (!email.includes('@')) {
                showCyberToast("Invalid Email", "Please enter a valid recovery email.", "warning");
                return;
            }
            
            if (password.length < 6) {
                showCyberToast("Weak Password", "Password must be at least 6 characters long.", "warning");
                return;
            }

            let regBtn = document.getElementById('registerBtn');
            regBtn.innerHTML = 'Registering...'; regBtn.disabled = true;

            // Check if using real Firebase Auth
            if (typeof firebase !== 'undefined' && firebase.apps.length > 0 && firebaseConfig.apiKey !== "YOUR_API_KEY") {
                firebase.auth().createUserWithEmailAndPassword(email, password)
                    .then((userCredential) => {
                        let user = userCredential.user;
                        user.updateProfile({ displayName: username })
                            .then(() => {
                                let profile = getLocalUserData(username);
                                profile.email = email;
                                saveLocalUserData(username, profile);
                                
                                finalizeLogin(username, email);
                                showCyberToast("Registration Success", `Welcome, ${username}!`, "success");
                                regBtn.innerHTML = 'Create Account'; regBtn.disabled = false;
                            });
                    })
                    .catch((error) => {
                        showCyberToast("Auth Error", error.message, "error");
                        regBtn.innerHTML = 'Create Account'; regBtn.disabled = false;
                    });
            } else {
                // Offline fallback
                setTimeout(() => {
                    let users = JSON.parse(localStorage.getItem('cyber_arena_users') || '{}');
                    if (users[username]) {
                        showCyberToast("Username Taken", "This username is already registered.", "warning");
                        regBtn.innerHTML = 'Create Account'; regBtn.disabled = false;
                        return;
                    }
                    
                    users[username] = { password: password, email: email, isVerified: false };
                    localStorage.setItem('cyber_arena_users', JSON.stringify(users));
                    
                    let profile = getLocalUserData(username);
                    profile.email = email;
                    saveLocalUserData(username, profile);
                    
                    finalizeLogin(username, email);
                    showCyberToast("Registration Success", `Welcome, ${username}!`, "success");
                    regBtn.innerHTML = 'Create Account'; regBtn.disabled = false;
                }, 800);
            }
        }

        // Submit Login (Username or Email, Password)
        function submitLogin() {
            let userOrEmail = document.getElementById('loginUsername').value.trim();
            let password = document.getElementById('loginPassword').value;
            
            if (!userOrEmail || !password) {
                showCyberToast("Missing Fields", "Please enter your username and password.", "warning");
                return;
            }

            let logBtn = document.getElementById('loginBtn');
            logBtn.innerHTML = 'Signing In...'; logBtn.disabled = true;

            const hasFirebase = (typeof firebase !== 'undefined' && firebase.apps.length > 0 && firebaseConfig.apiKey !== "YOUR_API_KEY");

            if (hasFirebase) {
                if (userOrEmail.includes('@')) {
                    // Direct email login
                    firebase.auth().signInWithEmailAndPassword(userOrEmail, password)
                        .then((userCredential) => {
                            let user = userCredential.user;
                            let username = user.displayName || user.email.split('@')[0];
                            
                            let profile = getLocalUserData(username);
                            profile.email = user.email;
                            profile.isVerified = user.emailVerified;
                            saveLocalUserData(username, profile);
                            
                            finalizeLogin(username, user.email);
                            showCyberToast("Welcome Back", `Logged in as ${username}.`, "success");
                            logBtn.innerHTML = 'Sign In'; logBtn.disabled = false;
                        })
                        .catch((error) => {
                            showCyberToast("Auth Error", error.message, "error");
                            logBtn.innerHTML = 'Sign In'; logBtn.disabled = false;
                        });
                } else if (db) {
                    // Look up email address by username in Firestore
                    db.collection('users').where('username', '==', userOrEmail).limit(1).get()
                        .then((snapshot) => {
                            if (!snapshot.empty) {
                                const userData = snapshot.docs[0].data();
                                const email = userData.email;
                                if (email) {
                                    firebase.auth().signInWithEmailAndPassword(email, password)
                                        .then((userCredential) => {
                                            let user = userCredential.user;
                                            let profile = getLocalUserData(userOrEmail);
                                            profile.email = user.email;
                                            profile.isVerified = user.emailVerified;
                                            saveLocalUserData(userOrEmail, profile);
                                            
                                            finalizeLogin(userOrEmail, user.email);
                                            showCyberToast("Welcome Back", `Logged in as ${userOrEmail}.`, "success");
                                            logBtn.innerHTML = 'Sign In'; logBtn.disabled = false;
                                        })
                                        .catch((error) => {
                                            showCyberToast("Auth Error", error.message, "error");
                                            logBtn.innerHTML = 'Sign In'; logBtn.disabled = false;
                                        });
                                    return;
                                }
                            }
                            // Fallback to offline login
                            performOfflineLogin(userOrEmail, password, logBtn);
                        })
                        .catch((err) => {
                            console.warn("Firestore username lookup failed:", err);
                            performOfflineLogin(userOrEmail, password, logBtn);
                        });
                } else {
                    performOfflineLogin(userOrEmail, password, logBtn);
                }
            } else {
                performOfflineLogin(userOrEmail, password, logBtn);
            }
        }

        function performOfflineLogin(userOrEmail, password, logBtn) {
            setTimeout(() => {
                let users = JSON.parse(localStorage.getItem('cyber_arena_users') || '{}');
                let foundUsername = null;
                let foundUser = null;
                
                if (users[userOrEmail]) {
                    foundUsername = userOrEmail;
                    foundUser = users[userOrEmail];
                } else {
                    for (let uname in users) {
                        if (users[uname].email === userOrEmail) {
                            foundUsername = uname;
                            foundUser = users[uname];
                            break;
                        }
                    }
                }
                
                if (foundUser && foundUser.password === password) {
                    finalizeLogin(foundUsername, foundUser.email);
                    showCyberToast("Welcome Back", `Logged in as ${foundUsername}.`, "success");
                } else {
                    showCyberToast("Login Failed", "Invalid username/email or password.", "error");
                }
                logBtn.innerHTML = 'Sign In'; logBtn.disabled = false;
            }, 800);
        }

        // Send verification email (Firebase or simulated popup link)
        

        let verificationPollInterval = null;
        

        function finalizeLogin(username, email) {
            loggedInUser = username;
            loggedInPhone = username;
            localStorage.setItem('slitherLoggedInUser', loggedInUser);
            localStorage.setItem('slitherLoggedInPhone', loggedInUser);
            
            let profile = getLocalUserData(username);
            if (email && !profile.email) {
                profile.email = email;
                saveLocalUserData(username, profile);
            }

            // Sync to Firestore using Firebase Auth UID if available
            if (typeof firebase !== 'undefined' && firebase.apps.length > 0) {
                let authUser = firebase.auth().currentUser;
                if (authUser) {
                    syncUserToFirestore(authUser.uid, username, email || authUser.email, {
                        emailVerified: authUser.emailVerified,
                        credits: profile.credits
                    });
                } else {
                    // Offline/username login — use username as key
                    syncUserToFirestore('user_' + username, username, email, {
                        emailVerified: profile.isVerified,
                        credits: profile.credits
                    });
                }
            }
            
            // Smooth fade-out animation on login screen (null-safe: game pages don't have these elements)
            const ls = document.getElementById('loginScreen');
            if (ls) {
                ls.classList.add('fade-out');
                setTimeout(() => {
                    ls.style.display = 'none';
                    ls.classList.remove('fade-out');
                }, 450);
            }
            const startScreenEl = document.getElementById('startScreen');
            if (startScreenEl) startScreenEl.style.display = 'flex';

            // Check for pending payments
            const authU = (typeof firebase !== 'undefined' && firebase.apps.length > 0) ? firebase.auth().currentUser : null;
            checkPendingPayments(authU ? authU.uid : ('user_' + loggedInUser), authU ? authU.email : email);
            
            updateProfileUI();

            let nickInput = document.getElementById('nicknameInput');
            if (nickInput) {
                nickInput.oninput = (e) => {
                    let newName = e.target.value.trim();
                    if (newName) {
                        playerNickname = newName;
                        let prof = getLocalUserData(loggedInUser);
                        prof.nickname = newName;
                        saveLocalUserData(loggedInUser, prof);
                        // Sync nickname change to Firestore
                        if (typeof firebase !== 'undefined' && firebase.apps.length > 0) {
                            let au = firebase.auth().currentUser;
                            if (au && db) db.collection('users').doc(au.uid).set({ username: newName, updatedAt: Date.now() }, { merge: true });
                        }
                    }
                };
            }

            loadLeaderboard();
        }

        // Daily Spin Logic
        const spinSectors = [
            { label: "5 Credits", value: 5, color: "#ff007f", isPass: false },
            { label: "Try Again", value: 0, color: "#222530", isPass: false },
            { label: "1 Credit", value: 1, color: "#00ff87", isPass: false },
            { label: "Try Again", value: 0, color: "#222530", isPass: false },
            { label: "2 Credits", value: 2, color: "#7c3aed", isPass: false },
            { label: "Play Pass (1D)", value: 1, color: "#ffcc00", isPass: true }
        ];

        let wheelRotation = 0;
        let isSpinning = false;
        let spinAnimationId = null;

        // Add playClick to CyberSynth
        CyberSynth.playClick = function() {
            this.playTone(800, 'sine', 0.05);
        };

        function syncCreditsToFirestore(credits, subExpiryVal, lastSpinTimeVal) {
            if (db && typeof firebase !== 'undefined' && firebase.apps.length > 0) {
                let au = firebase.auth().currentUser;
                let uid = au ? au.uid : (loggedInUser ? 'user_' + loggedInUser : null);
                if (uid) {
                    let updateData = { credits: credits };
                    if (subExpiryVal !== undefined) {
                        updateData.subExpiry = subExpiryVal;
                    }
                    if (lastSpinTimeVal !== undefined) {
                        updateData.lastSpinTime = lastSpinTimeVal;
                    }
                    db.collection('users').doc(uid).set(updateData, { merge: true })
                        .catch(e => console.warn('[Sync Credits]', e));
                }
            }
        }

        function drawSpinWheel() {
            const canvas = document.getElementById('spinWheelCanvas');
            if (!canvas) return;
            const ctx = canvas.getContext('2d');
            const width = canvas.width;
            const height = canvas.height;
            const cx = width / 2;
            const cy = height / 2;
            const radius = width / 2 - 10;

            ctx.clearRect(0, 0, width, height);

            const arcSize = (2 * Math.PI) / spinSectors.length;

            // Draw sectors
            spinSectors.forEach((sector, i) => {
                const angle = wheelRotation + i * arcSize;
                ctx.beginPath();
                ctx.moveTo(cx, cy);
                ctx.arc(cx, cy, radius, angle, angle + arcSize);
                ctx.closePath();
                ctx.fillStyle = sector.color;
                ctx.fill();

                ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
                ctx.lineWidth = 1.5;
                ctx.stroke();

                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(angle + arcSize / 2);
                ctx.textAlign = "right";
                ctx.textBaseline = "middle";
                ctx.fillStyle = "#ffffff";
                ctx.font = "bold 13px 'Space Grotesk', sans-serif";
                ctx.shadowColor = "rgba(0,0,0,0.8)";
                ctx.shadowBlur = 4;
                ctx.fillText(sector.label, radius - 15, 0);
                ctx.restore();
            });

            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
            ctx.strokeStyle = "#60efff";
            ctx.lineWidth = 4;
            ctx.shadowColor = "#60efff";
            ctx.shadowBlur = 10;
            ctx.stroke();
            ctx.shadowBlur = 0;

            ctx.beginPath();
            ctx.arc(cx, cy, 25, 0, 2 * Math.PI);
            ctx.fillStyle = "#141226";
            ctx.strokeStyle = "#60efff";
            ctx.lineWidth = 3;
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = "#ff007f";
            ctx.font = "bold 16px Arial";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("🎁", cx, cy);
        }

        function openSpinModal() {
            if (!loggedInPhone) return;
            const modal = document.getElementById('dailySpinModal');
            if (!modal) return;
            modal.style.display = 'flex';
            drawSpinWheel();
            updateSpinCooldownUI();
        }

        function closeSpinModal() {
            if (isSpinning) return;
            const modal = document.getElementById('dailySpinModal');
            if (modal) modal.style.display = 'none';
        }

        function updateSpinCooldownUI() {
            let profile = getLocalUserData(loggedInPhone);
            let lastSpin = profile.lastSpinTime || 0;
            let timeDiff = Date.now() - lastSpin;
            let cooldown = 24 * 60 * 60 * 1000;

            let btn = document.getElementById('spinWheelBtn');
            let msg = document.getElementById('spinCooldownMsg');
            if (!btn || !msg) return;

            if (timeDiff < cooldown) {
                btn.style.display = 'none';
                msg.style.display = 'block';
                
                let remaining = cooldown - timeDiff;
                let hours = Math.floor(remaining / (60 * 60 * 1000));
                let minutes = Math.floor((remaining % (60 * 60 * 1000)) / (60 * 1000));
                msg.innerText = `Next spin in ${hours}h ${minutes}m`;
            } else {
                btn.style.display = 'block';
                btn.disabled = false;
                btn.innerText = "SPIN NOW";
                msg.style.display = 'none';
            }
        }

        function spinWheel() {
            if (isSpinning) return;
            
            let profile = getLocalUserData(loggedInPhone);
            let lastSpin = profile.lastSpinTime || 0;
            let timeDiff = Date.now() - lastSpin;
            let cooldown = 24 * 60 * 60 * 1000;

            if (timeDiff < cooldown) {
                showCyberToast("Cooldown Active", "You can only spin once every 24 hours.", "warning");
                return;
            }

            isSpinning = true;
            CyberSynth.playClick();
            
            let btn = document.getElementById('spinWheelBtn');
            if (btn) {
                btn.disabled = true;
                btn.innerText = "SPINNING...";
            }

            let chosenIndex = 0;
            let r = Math.random();
            if (r < 0.35) chosenIndex = 1;
            else if (r < 0.65) chosenIndex = 3;
            else if (r < 0.85) chosenIndex = 2;
            else if (r < 0.93) chosenIndex = 4;
            else if (r < 0.97) chosenIndex = 5;
            else chosenIndex = 0;

            const arcSize = (2 * Math.PI) / spinSectors.length;
            const targetRotation = (1.5 * Math.PI) - (chosenIndex * arcSize + arcSize / 2);

            let totalSpins = 6;
            let currentRotation = wheelRotation % (2 * Math.PI);
            let startRot = wheelRotation;
            let finalRot = startRot + (totalSpins * 2 * Math.PI) + (targetRotation - currentRotation);

            let duration = 4000;
            let startTime = Date.now();

            function animateSpin() {
                let now = Date.now();
                let elapsed = now - startTime;
                let t = elapsed / duration;

                if (t >= 1) {
                    wheelRotation = finalRot;
                    drawSpinWheel();
                    isSpinning = false;
                    resolveSpinResult(chosenIndex);
                } else {
                    let ease = 1 - Math.pow(1 - t, 3);
                    wheelRotation = startRot + (finalRot - startRot) * ease;
                    drawSpinWheel();

                    let currentSector = Math.floor(((wheelRotation + Math.PI/2) % (2 * Math.PI)) / arcSize);
                    if (window.lastTickSector !== currentSector) {
                        window.lastTickSector = currentSector;
                        CyberSynth.playClick();
                    }

                    spinAnimationId = requestAnimationFrame(animateSpin);
                }
            }

            window.lastTickSector = -1;
            animateSpin();
        }

        function resolveSpinResult(index) {
            let sector = spinSectors[index];
            let profile = getLocalUserData(loggedInPhone);

            profile.lastSpinTime = Date.now();

            let toastMsg = "";
            let toastType = "info";

            if (sector.value > 0) {
                toastType = "success";
                if (sector.isPass) {
                    let currentSub = profile.subExpiry || 0;
                    let start = Math.max(Date.now(), currentSub);
                    profile.subExpiry = start + (24 * 60 * 60 * 1000);
                    toastMsg = `You won a 1-Day Premium Play Pass!`;
                } else {
                    profile.credits = (profile.credits || 0) + sector.value;
                    toastMsg = `You won +${sector.value} Free Game Credit(s)!`;
                }
                CyberSynth.playVictory();
            } else {
                toastType = "danger";
                toastMsg = "Better luck next time! Try again tomorrow.";
                CyberSynth.playWarning();
            }

            saveLocalUserData(loggedInPhone, profile);
            userCredits = profile.credits || 0;
            subExpiry = profile.subExpiry || 0;

            // Sync to Firestore to prevent overwrite by snapshot listener
            syncCreditsToFirestore(userCredits, subExpiry, profile.lastSpinTime);

            if (typeof updateProfileUI === 'function') {
                updateProfileUI();
            }

            showCyberToast("Spin Result", toastMsg, toastType);
            updateSpinCooldownUI();
        }



        

        

        

        

        

        

        

        function autoLoginCheck() {
            let userStr = localStorage.getItem('slitherLoggedInUser');
            if (userStr) {
                loggedInUser = userStr;
                loggedInPhone = userStr;
                // On game pages (chess/ludo/carrom) finalizeLogin would crash trying to show
                // #startScreen/#loginScreen which don't exist — skip the UI redirect, just set the user.
                let startScreenEl = document.getElementById('startScreen');
                if (startScreenEl) {
                    // We're on the lobby/index page — run full finalize flow
                    finalizeLogin(userStr);
                } else {
                    // We're on a game page — just hydrate profile variables without DOM manipulation
                    let profile = getLocalUserData(userStr);
                    playerNickname = profile.nickname || userStr;
                    userCredits = profile.credits !== undefined ? profile.credits : 10;
                    subExpiry = profile.subExpiry || 0;
                    loadLeaderboard();
                }
            } else {
                // Not logged in — null-safe redirects
                let startScreenEl = document.getElementById('startScreen');
                let loginScreenEl = document.getElementById('loginScreen');
                if (startScreenEl) startScreenEl.style.display = 'none';
                if (loginScreenEl) loginScreenEl.style.display = 'flex';
            }
        }
        autoLoginCheck();

        applyTheme(currentTheme);

        function logout() {
            localStorage.removeItem('slitherLoggedInUser');
            localStorage.removeItem('slitherLoggedInPhone');
            loggedInUser = null;
            loggedInPhone = null;
            
            if (userUnsubscribe) {
                userUnsubscribe();
                userUnsubscribe = null;
            }
            
            // On game pages there is no #startScreen/#loginScreen — redirect to lobby
            let startEl = document.getElementById('startScreen');
            let loginEl = document.getElementById('loginScreen');
            if (startEl && loginEl) {
                startEl.style.display = 'none';
                loginEl.style.display = 'flex';
            } else {
                window.location.href = window.location.pathname.includes('/pages/') ? '../index.html' : 'index.html';
            }
        }

        // Wallet payment interface
        function openPayment() {
            let path = window.location.pathname.includes('/pages/') ? 'profile.html?open_payment=true' : 'pages/profile.html?open_payment=true';
            window.location.href = path;
        }

        let pendingGameType = null;
        function openModeModal(gameType) {
            pendingGameType = gameType;
            document.getElementById('modeModalTitle').innerText = `${gameType.toUpperCase()} MODE`;
            showModeStep(1); // Always start at mode selection step
            document.getElementById('gameModeModal').style.display = 'flex';
        }
        function closeModeModal() {
            document.getElementById('gameModeModal').style.display = 'none';
        }
        function showModeStep(step) {
            document.getElementById('modeStep1').style.display = step === 1 ? 'block' : 'none';
            document.getElementById('modeStep2').style.display = step === 2 ? 'block' : 'none';
        }
        // Called when "Pass & Play" button is clicked in step 1
        function onLocalModeClick() {
            // Only Ludo needs a player-count selection step
            if (pendingGameType === 'ludo') {
                showModeStep(2);
            } else {
                selectGameMode('local');
            }
        }
        // Called when a player count is chosen in the Ludo step
        function startPassPlayWithCount(count) {
            ludoPlayerCount = count;
            const colorMap = { 2: ['red', 'green'], 3: ['red', 'green', 'yellow'], 4: ['red', 'green', 'yellow', 'blue'] };
            ludoActivePlayers = colorMap[count];
            selectGameMode('local');
        }

        function selectGameMode(mode) {
            // Check session
            if (!loggedInPhone) {
                showCyberToast("Login Required", "Please log in before playing a game.", "warning");
                logout();
                return;
            }

            let profile = getLocalUserData(loggedInPhone);
            let cost = 0;
            if (profile.subExpiry > Date.now()) {
                cost = 0;
            } else {
                cost = (mode === 'ai') ? 2 : 1;
            }

            if (cost > 0 && (profile.credits || 0) < cost) {
                showCyberToast("Insufficient Credits", `This game requires ${cost} credits. You have ${profile.credits || 0} credits.`, "danger");
                closeModeModal();
                openPayment();
                return;
            }

            // Deduct credits if cost > 0
            if (cost > 0) {
                profile.credits = (profile.credits || 0) - cost;
                saveLocalUserData(loggedInPhone, profile);
                userCredits = profile.credits;
                updateProfileUI();
                showCyberToast("Credits Deducted", `Deducted ${cost} credit(s) for game entry. Balance: ${userCredits} Credits`, "info");
            } else if (profile.subExpiry > Date.now()) {
                showCyberToast("Play Pass Active", "Playing for free under active subscription!", "success");
            }

            closeModeModal();
            if (mode === 'ai') {
                startAIGame(pendingGameType);
            } else {
                startLocalPassAndPlay(pendingGameType);
            }
        }

        function startLocalPassAndPlay(gameType) {
            isPassAndPlay = true;
            isAIGame = false;
            activeGameType = gameType;
            
            activeMatchId = "LOCAL-" + Math.floor(Math.random()*10000);
            
            document.getElementById('startScreen').style.display = 'none';
            document.getElementById('gamePlayScreen').style.display = 'flex';
            
            document.getElementById('chessView').style.display = 'none';
            document.getElementById('ludoView').style.display = 'none';
            document.getElementById('carromView').style.display = 'none';
            document.getElementById('carromControlsArea').style.display = 'none';
            
            document.getElementById('sidebarLogList').innerHTML = `<div>Local Pass & Play match started!</div>`;
            
            if (gameType === 'chess') {
                playerRole = 'white';
                activeTurn = 'localPlayer';
                document.getElementById('activePlayerTag').innerText = "Player 1 (White)";
                document.getElementById('sidebarRoleDisplay').innerText = `Role: WHITE`;
                document.getElementById('sidebarOpponentDisplay').innerText = `Opponent: Player 2 (Black)`;
                initializeLocalChess();
            } else if (gameType === 'ludo') {
                playerRole = 'red';
                activeTurn = 'localPlayer';
                document.getElementById('activePlayerTag').innerText = "Player RED";
                document.getElementById('sidebarRoleDisplay').innerText = `Role: RED`;
                let oppLabel = ludoActivePlayers.filter(c => c !== 'red').map(c => c.toUpperCase()).join(' / ');
                document.getElementById('sidebarOpponentDisplay').innerText = `Opponents: ${oppLabel}`;
                initializeLocalLudo();
            } else if (gameType === 'carrom') {
                playerRole = 'white';
                activeTurn = 'localPlayer';
                document.getElementById('activePlayerTag').innerText = "Player 1 (White)";
                document.getElementById('sidebarRoleDisplay').innerText = `Role: WHITE`;
                document.getElementById('sidebarOpponentDisplay').innerText = `Opponent: Player 2 (Black)`;
                initializeLocalCarrom();
            }
            updateTurnHUD();
        }

        function startAIGame(gameType) {
            isAIGame = true;
            activeGameType = gameType;
            
            let nicknameInput = document.getElementById('nicknameInput');
            if (!nicknameInput.value.trim()) {
                nicknameInput.value = generateRandomCyberTag();
            }
            playerNickname = nicknameInput.value;
            
            // Pick random AI difficulty for this game
            pickAIDifficulty();
            const diffLabels = { easy: '🟢 EASY', medium: '🟡 MEDIUM', hard: '🔴 HARD', extreme: '⚡ EXTREME' };
            const diffLabel = diffLabels[currentAIDifficulty] || 'MEDIUM';
            
            activeMatchId = "PRACTICE-" + Math.floor(Math.random()*10000);
            
            document.getElementById('startScreen').style.display = 'none';
            document.getElementById('gamePlayScreen').style.display = 'flex';
            
            document.getElementById('activePlayerTag').innerText = playerNickname;
            document.getElementById('gamePrizePool').innerText = `AI Difficulty: ${diffLabel}`;
            
            document.getElementById('chessView').style.display = 'none';
            document.getElementById('ludoView').style.display = 'none';
            document.getElementById('carromView').style.display = 'none';
            document.getElementById('carromControlsArea').style.display = 'none';
            
            document.getElementById('sidebarOpponentDisplay').innerText = `Opponent: AI [${diffLabel}]`;
            document.getElementById('sidebarLogList').innerHTML = `<div>Practice match started! AI Difficulty: ${diffLabel}</div>`;
            addLog(`Win to earn +2 Credits back!`);
            
            if (gameType === 'chess') {
                playerRole = 'white';
                activeTurn = 'localPlayer';
                document.getElementById('sidebarRoleDisplay').innerText = `Role: WHITE`;
                initializeLocalChess();
            } else if (gameType === 'ludo') {
                playerRole = 'red';
                activeTurn = 'localPlayer';
                document.getElementById('sidebarRoleDisplay').innerText = `Role: RED`;
                initializeLocalLudo();
            } else if (gameType === 'carrom') {
                playerRole = 'white';
                activeTurn = 'localPlayer';
                document.getElementById('sidebarRoleDisplay').innerText = `Role: WHITE`;
                initializeLocalCarrom();
            }
            updateTurnHUD();
        }



        function returnToMainMenu() {
            if (socket) {
                socket.disconnect();
                socket = null;
            }
            // Reset all game state flags
            isAIGame = false;
            isPassAndPlay = false;
            matchEnded = false;
            stopAllTimers();
            chessClockActive = false;
            // Hide chess clock
            let cc = document.getElementById('chessClockContainer');
            if (cc) cc.style.display = 'none';
            let tt = document.getElementById('hudTurnTimer');
            if (tt) tt.style.display = 'none';
            // Hide play areas
            document.getElementById('gamePlayScreen').style.display = 'none';
            document.getElementById('gameOver').style.display = 'none';
            document.getElementById('startScreen').style.display = 'flex';
            // Hide canvas / chessboards
            document.getElementById('chessView').style.display = 'none';
            document.getElementById('ludoView').style.display = 'none';
            document.getElementById('carromView').style.display = 'none';
            document.getElementById('carromControlsArea').style.display = 'none';
        }

        function concedeMatch() {
            showCustomConfirm("Are you sure you want to resign and forfeit this match?", () => {
                if (socket) {
                    socket.emit('concede_match');
                    setTimeout(() => { socket.disconnect(); }, 150);
                }
                returnToMainMenu();
            });
        }

        function addLog(msg) {
            let list = document.getElementById('sidebarLogList');
            let div = document.createElement('div');
            div.innerText = msg;
            list.appendChild(div);
            list.scrollTop = list.scrollHeight;
        }

        function updateTurnHUD() {
            let display = document.getElementById('hudTurnDisplay');
            let isMyTurn = false;
            if (isPassAndPlay) {
                isMyTurn = true;
                if (activeGameType === 'ludo') {
                    display.innerText = `${playerRole.toUpperCase()}'S TURN`;
                } else {
                    display.innerText = playerRole === 'white' ? "P1 TURN (WHITE)" : "P2 TURN (BLACK)";
                }
                display.className = "hud-turn active";
            } else {
                if (isAIGame) {
                    isMyTurn = (activeTurn === 'localPlayer');
                } else {
                    isMyTurn = (socket && activeTurn === socket.id);
                }
                if (isMyTurn) {
                    display.innerText = "YOUR TURN";
                    display.className = "hud-turn active";
                } else {
                    display.innerText = "OPPONENT TURN";
                    display.className = "hud-turn waiting";
                }
            }

            if (document.getElementById('gamePlayScreen').style.display === 'flex' && activeTurn) {
                resetTurnTimer();
            } else {
                if (turnTimerInterval) {
                    clearInterval(turnTimerInterval);
                    turnTimerInterval = null;
                }
            }

            if (activeGameType === 'chess' && typeof getActiveChessColor === 'function') {
                let activeColor = getActiveChessColor();
                let inCheck = isKingInCheck(activeColor);
                let hasMoves = hasAnyLegalMoves(activeColor);
                
                if (inCheck) {
                    if (!hasMoves) {
                        display.innerText = "CHECKMATE!";
                        display.className = "hud-turn danger";
                        addLog(`Checkmate! ${activeColor.toUpperCase()} has no legal moves.`);
                        
                        if (isAIGame) {
                            if (activeColor === 'white') {
                                showMatchWinner({ youWon: false, prizeCredits: 0, winnerName: "Practice Cyber AI" });
                            } else {
                                awardAIVictoryCredits();
                                showMatchWinner({ youWon: true, prizeCredits: 2, winnerName: playerNickname });
                            }
                        } else if (isPassAndPlay) {
                            let winner = activeColor === 'white' ? "Player 2 (Black)" : "Player 1 (White)";
                            showMatchWinner({ youWon: true, prizeCredits: 0, winnerName: winner });
                        } else {
                            if (activeColor !== playerRole && !matchEnded) {
                                matchEnded = true;
                                socket.emit('declare_victory');
                            }
                        }
                    } else {
                        display.innerText = "CHECK!";
                        display.className = "hud-turn warning";
                        addLog(`Check! ${activeColor.toUpperCase()} King is in check.`);
                    }
                } else if (!hasMoves) {
                    display.innerText = "STALEMATE!";
                    display.className = "hud-turn waiting";
                    addLog("Stalemate! Game is a draw.");
                    if (isAIGame || isPassAndPlay) {
                        showMatchWinner({ youWon: false, prizeCredits: 0, winnerName: "Draw (Stalemate)" });
                    } else if (socket && !matchEnded) {
                        matchEnded = true;
                        socket.emit('declare_stalemate');
                        showMatchWinner({ youWon: false, prizeCredits: 0, winnerName: "Draw (Stalemate)" });
                    }
                }
            }
        }

        function showMatchWinner(data) {
            stopAllTimers();
            if (turnTimerInterval) {
                clearInterval(turnTimerInterval);
                turnTimerInterval = null;
            }
            document.getElementById('gameOver').style.display = 'flex';
            let title = document.getElementById('gameOverTitle');
            let scoreText = document.getElementById('finalScore');
            
            if (data.youWon) {
                CyberSynth.playVictory();
                title.innerText = "🏆 VICTORY!";
                title.style.color = "#00ff87";
                let creditMsg = data.prizeCredits > 0
                    ? `<strong style="color:#00ff87;">+${data.prizeCredits} Credits</strong> returned to your wallet! Balance: <strong style="color:#00ff87;">${userCredits} CR</strong>`
                    : `You win this match!`;
                let diffMsg = isAIGame ? ` <span style="color:#ff007f;font-size:13px;">[AI: ${currentAIDifficulty.toUpperCase()}]</span>` : '';
                scoreText.innerHTML = `🎉 Congratulations! ${creditMsg}${diffMsg}`;
            } else if (data.winnerName && data.winnerName.toLowerCase().includes('draw')) {
                CyberSynth.playWarning();
                title.innerText = "🤝 DRAW MATCH";
                title.style.color = "#60efff";
                scoreText.innerHTML = `The game ended in a draw / stalemate.`;
            } else {
                CyberSynth.playWarning();
                title.innerText = "☠️ MATCH OVER";
                title.style.color = "#ff0055";
                let diffMsg = isAIGame ? ` [AI: ${currentAIDifficulty.toUpperCase()}]` : '';
                scoreText.innerHTML = `${data.winnerName}${diffMsg} wins. Better luck next time!`;
            }
        }

        // ==========================================
        // 1. CHESS NEON GAME ENGINE
        // ==========================================
    
    // 🔥 STREAK SYSTEM
    function checkAndUpdateStreak(uid) {
        const today = new Date().toDateString();
        const key = 'cyber_streak_' + (uid || 'guest');
        const stored = JSON.parse(localStorage.getItem(key) || '{"streak":1,"lastDay":""}');
        const yesterday = new Date(); yesterday.setDate(yesterday.getDate()-1);
        let newStreak = 1;
        if (stored.lastDay === yesterday.toDateString()) newStreak = (stored.streak||1)+1;
        else if (stored.lastDay === today) newStreak = stored.streak||1;
        if (stored.lastDay !== today) localStorage.setItem(key, JSON.stringify({streak:newStreak,lastDay:today}));
        // Update UI
        const row=document.getElementById('streakRow'), badge=document.getElementById('streakBadge');
        if (row&&badge) { row.style.display='flex'; badge.textContent=`${newStreak>=7?'🔥🔥':newStreak>=3?'🔥':'⚡'} ${newStreak} day${newStreak>1?'s':''}`; }
        // Milestone bonuses
        const milestones={3:5,7:15,14:30,30:50};
        if (milestones[newStreak] && stored.lastDay!==today) giveStreakBonus(uid,newStreak,milestones[newStreak]);
        if (db&&uid) db.collection('users').doc(uid).update({loginStreak:newStreak,lastStreakDay:today}).catch(()=>{});
        return newStreak;
    }
    function giveStreakBonus(uid,days,credits) {
        if (!db||!uid) return;
        db.collection('users').doc(uid).update({credits:firebase.firestore.FieldValue.increment(credits)}).catch(()=>{});
        showCyberToast('🔥 Streak Bonus!', days+'-day streak! +'+credits+' free credits!','success');
        unlockAchievement(days>=7?'streak7':'streak3', uid);
    }

    // 🏅 ACHIEVEMENT SYSTEM
    const ACHIEVEMENTS = {
        firstLogin:{ label:'🟢 First Login',  color:'green',  desc:'Welcome to Cyber Arena!' },
        firstWin:  { label:'🏆 First Victory',color:'gold',   desc:'Won your first match!' },
        games10:   { label:'⚡ 10 Games',      color:'blue',   desc:'Played 10 games!' },
        streak3:   { label:'🔥 3-Day Streak', color:'gold',   desc:'3 days in a row!' },
        streak7:   { label:'🔥 Week Streak',  color:'purple', desc:'7 days in a row!' },
        referrer:  { label:'🔗 Recruiter',    color:'blue',   desc:'Referred a friend!' },
    };
    function getPlayerAchievements(uid) { return JSON.parse(localStorage.getItem('cyber_ach_'+(uid||'guest'))||'[]'); }
    function savePlayerAchievements(uid,list) {
        localStorage.setItem('cyber_ach_'+(uid||'guest'), JSON.stringify(list));
        if (db&&uid) db.collection('users').doc(uid).update({achievements:list}).catch(()=>{});
    }
    function unlockAchievement(id,uid) {
        if (!ACHIEVEMENTS[id]) return;
        const list=getPlayerAchievements(uid);
        if (list.includes(id)) return;
        list.push(id); savePlayerAchievements(uid,list);
        showAchievementToast(ACHIEVEMENTS[id]); renderAchievements(uid);
    }
    function showAchievementToast(ach) {
        const toast=document.getElementById('achToast'), text=document.getElementById('achToastText');
        if (!toast||!text) return;
        text.textContent=ach.label+' — '+ach.desc;
        toast.classList.add('show'); setTimeout(()=>toast.classList.remove('show'),4500);
    }
    function renderAchievements(uid) {
        const c=document.getElementById('badgesContainer'), r=document.getElementById('achRow');
        if (!c||!r) return;
        const list=getPlayerAchievements(uid); if (!list.length) return;
        r.style.display='block';
        c.innerHTML=list.map(id=>{const a=ACHIEVEMENTS[id];return a?`<span class="ach-badge ${a.color}" title="${a.desc}">${a.label}</span>`:''}).join('');
    }

    // 🔗 REFERRAL SYSTEM
    function generateReferralCode(uid,username) {
        const base=(username||uid||'USER').toUpperCase().replace(/[^A-Z0-9]/g,'').substring(0,4);
        const num=(uid||'').replace(/[^0-9]/g,'').substring(0,3)||Math.floor(Math.random()*900+100).toString();
        return 'CYBER-'+base+num;
    }
    function displayReferralCode(uid,username) {
        const code=generateReferralCode(uid,username);
        const el=document.getElementById('myReferralCode'); if (el) el.textContent=code;
        if (db&&uid) db.collection('users').doc(uid).update({referralCode:code}).catch(()=>{});
        return code;
    }
    function copyReferralCode() {
        const code=document.getElementById('myReferralCode')?.textContent||'';
        const txt='🎮 Join me on Cyber Arena!\nPlay Chess, Ludo & Carrom — win real credits!\n\nUse my code *'+code+'* when you sign up → +5 FREE bonus credits!\n\n👉 https://cyber-arena-game.web.app';
        if (navigator.share) { navigator.share({title:'Join Cyber Arena!',text:txt}).catch(()=>_clipCopy(txt)); }
        else { _clipCopy(txt); }
    }
    function shareReferralWhatsApp() {
        const code=document.getElementById('myReferralCode')?.textContent||'';
        const msg=encodeURIComponent('🎮 Join me on *Cyber Arena*! Play Chess, Ludo & Carrom and win real credits!\n\nUse my code *'+code+'* to get +5 FREE bonus credits when you sign up 🎁\n\n👉 https://cyber-arena-game.web.app');
        window.open('https://wa.me/?text='+msg,'_blank');
    }
    function _clipCopy(text) {
        navigator.clipboard.writeText(text).then(()=>{
            showCyberToast('📋 Copied!','Share it on WhatsApp to invite friends!','success');
        }).catch(()=>{
            const ta=document.createElement('textarea');ta.value=text;document.body.appendChild(ta);ta.select();document.execCommand('copy');document.body.removeChild(ta);
            showCyberToast('📋 Copied!','Paste it on WhatsApp to invite friends!','success');
        });
    }
    async function applyReferralCode(code,newUid,newEmail) {
        if (!db||!code) return;
        code=code.trim().toUpperCase();
        if (!code.startsWith('CYBER-')) { showCyberToast('Invalid Code','Code must start with CYBER-','warning'); return; }
        try {
            const snap=await db.collection('users').where('referralCode','==',code).limit(1).get();
            if (snap.empty) { showCyberToast('Not Found','Referral code not found.','warning'); return; }
            const rUid=snap.docs[0].id; if (rUid===newUid) return;
            await db.collection('users').doc(rUid).update({credits:firebase.firestore.FieldValue.increment(5)});
            await db.collection('users').doc(newUid).update({credits:firebase.firestore.FieldValue.increment(5),referredBy:code});
            unlockAchievement('referrer',rUid);
            showCyberToast('🎉 Referral Applied!','+5 credits for you AND your friend!','success');
        } catch(e){console.warn('Referral:',e);}
    }

    // 🟢 ACTIVE PLAYERS COUNTER
    function updateActivePlayers() {
        const pill=document.getElementById('activePill');
        if (!db) { if(pill) { const span=pill.querySelector('span:last-child'); if(span) span.textContent='47 online'; } return; }
        const authU=(typeof firebase!=='undefined'&&firebase.apps.length>0)?firebase.auth().currentUser:null;
        const uid=authU?authU.uid:('anon_'+Math.random().toString(36).substring(2,8));
        db.collection('presence').doc(uid).set({online:true,lastSeen:Date.now(),username:loggedInUser||'Player'},{merge:true}).catch(()=>{});
        db.collection('presence').where('lastSeen','>',Date.now()-600000).get().then(snap=>{
            const count=Math.max(snap.size,1);
            if(pill) { const span=pill.querySelector('span:last-child'); if(span) span.textContent=count+' online'; else pill.textContent=count+' online'; }
        }).catch(()=>{ if(pill) { const span=pill.querySelector('span:last-child'); if(span) span.textContent='Live'; } });
    }
    setInterval(updateActivePlayers,5*60*1000);

    // 📲 WHATSAPP SHARE
    function setWhatsAppShare(gameType,won,scoreInfo) {
        const btn=document.getElementById('waShareBtn'); if(!btn) return;
        const msg=won
            ?`🏆 I just WON at ${gameType} on Cyber Arena! 🎮\n${scoreInfo||''}\nCan you beat me? 👉 https://cyber-arena-game.web.app\n#CyberArena #${gameType}`
            :`🎮 Just played ${gameType} on Cyber Arena!\nThink you can beat me? Try now! 👉 https://cyber-arena-game.web.app\n#CyberArena`;
        btn.href='https://wa.me/?text='+encodeURIComponent(msg);
        btn.style.display='inline-flex';
    }

    // 📲 PWA INSTALL
    let deferredInstallPrompt=null;
    window.addEventListener('beforeinstallprompt',e=>{
        e.preventDefault(); deferredInstallPrompt=e;
        if(!localStorage.getItem('pwa_dismissed'))
            setTimeout(()=>document.getElementById('installBanner')?.classList.add('show'),30000);
    });
    function triggerPWAInstall() {
        if(!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        deferredInstallPrompt.userChoice.then(c=>{
            if(c.outcome==='accepted'){ showCyberToast('✅ Installed!','Cyber Arena added to your home screen!','success'); document.getElementById('installBanner')?.classList.remove('show'); }
            deferredInstallPrompt=null;
        });
    }
    function dismissInstall() { localStorage.setItem('pwa_dismissed','1'); document.getElementById('installBanner')?.classList.remove('show'); }

    // 🔄 HOOK INTO EXISTING FUNCTIONS
    const _origFL=finalizeLogin;
    finalizeLogin=function(username,email){
        _origFL(username,email);
        const authU=(typeof firebase!=='undefined'&&firebase.apps.length>0)?firebase.auth().currentUser:null;
        const uid=authU?authU.uid:('user_'+username);
        setTimeout(()=>{
            checkAndUpdateStreak(uid); unlockAchievement('firstLogin',uid);
            renderAchievements(uid); displayReferralCode(uid,username); updateActivePlayers();
        },900);
    };
    const _origSMW=showMatchWinner;
    showMatchWinner=function(data){
        _origSMW(data);
        const authU=(typeof firebase!=='undefined'&&firebase.apps.length>0)?firebase.auth().currentUser:null;
        const uid=authU?authU.uid:('user_'+(loggedInUser||'guest'));
        const gKey='cyber_games_'+uid;
        let gp=parseInt(localStorage.getItem(gKey)||'0')+1;
        localStorage.setItem(gKey,gp);
        if(gp>=10) unlockAchievement('games10',uid);
        if(db&&uid) db.collection('users').doc(uid).update({gamesPlayed:gp}).catch(()=>{});
        const gt=(typeof pendingGameType!=='undefined'&&pendingGameType)?pendingGameType:'Game';
        const gtL=gt.charAt(0).toUpperCase()+gt.slice(1);
        if(data.youWon){ unlockAchievement('firstWin',uid); setWhatsAppShare(gtL,true,data.prizeCredits>0?'+'+data.prizeCredits+' Credits won!':null); }
        else setWhatsAppShare(gtL,false,null);
    };
    const _origSR=submitRegister;
    submitRegister=function(){
        window._pendingRef=(document.getElementById('registerReferral')?.value||'').trim().toUpperCase();
        _origSR();
    };
    if(typeof firebase!=='undefined'&&firebase.apps.length>0){
        firebase.auth().onAuthStateChanged(user=>{
            if(user&&window._pendingRef){
                const code=window._pendingRef; window._pendingRef=null;
                setTimeout(()=>applyReferralCode(code,user.uid,user.email),2500);
            }
        });
    }

    // ⚙️ SERVICE WORKER
    if('serviceWorker' in navigator){
        window.addEventListener('load',()=>{
            navigator.serviceWorker.register('/sw.js',{scope:'/'})
                .then(r=>console.log('[PWA] SW:',r.scope)).catch(e=>console.warn('[PWA] SW err:',e));
        });
    }
    
