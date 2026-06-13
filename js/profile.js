// Profile and Rewards Page Logic
let selectedPkg = { amount: 10, price: 10 };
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
if (typeof CyberSynth !== 'undefined') {
    CyberSynth.playClick = function() {
        this.playTone(800, 'sine', 0.05);
    };
}


function updateProfileUI() {
            if (!loggedInUser) return;
            let profile = getLocalUserData(loggedInUser);
            
            // Sync variables
            playerNickname = profile.nickname || loggedInUser;
            userCredits = profile.credits !== undefined ? profile.credits : 10;
            subExpiry = profile.subExpiry || 0;

            // Sync UI inputs
            let nickInput = document.getElementById('nicknameInput');
            if (nickInput) nickInput.value = playerNickname;

            let emailEl = document.getElementById('profileEmail');
            if (emailEl) emailEl.innerText = profile.email || "Not Set";

            let verifyStatusEl = document.getElementById('profileVerificationStatus');
            if (verifyStatusEl) {
                if (profile.isVerified) {
                    verifyStatusEl.innerHTML = `<span style="color: #00ff87; font-weight: bold;">Verified ✔</span>`;
                } else {
                    verifyStatusEl.innerHTML = `<span style="color: #ffc107; font-weight: bold;">Unverified</span>
                        <button class="profile-btn" style="padding: 2px 8px; font-size: 11px; margin: 0 0 0 8px; width: auto; background: var(--neon-primary); color: #000; border: none; border-radius: 4px; line-height: 1.2; font-weight: bold;" onclick="sendVerificationEmail()">Verify</button>`;
                }
            }

            let creditsEl = document.getElementById('profileCredits');
            if (creditsEl) creditsEl.innerText = `${userCredits} CR`;

            let subEl = document.getElementById('profileSub');
            if (subEl) {
                if (subExpiry > Date.now()) {
                    let expiryDate = new Date(subExpiry).toLocaleDateString();
                    subEl.innerText = `Active (until ${expiryDate})`;
                    subEl.style.color = '#00ff87';
                } else {
                    subEl.innerText = `Inactive`;
                    subEl.style.color = '#ff007f';
                }
            }

            // Setup real-time Firestore listener to auto-update credits when admin approves payment
            if (db && typeof firebase !== 'undefined' && firebase.apps.length > 0) {
                let au = firebase.auth().currentUser;
                if (au && !window._firestoreCreditListenerActive) {
                    window._firestoreCreditListenerActive = true;
                    db.collection('users').doc(au.uid).onSnapshot(doc => {
                        if (doc.exists) {
                            const firestoreCredits = doc.data().credits;
                            if (firestoreCredits !== undefined && firestoreCredits !== userCredits) {
                                // Admin updated credits — apply it!
                                userCredits = firestoreCredits;
                                let profile = getLocalUserData(loggedInUser);
                                profile.credits = firestoreCredits;
                                saveLocalUserData(loggedInUser, profile);
                                let cEl = document.getElementById('profileCredits');
                                if (cEl) {
                                    cEl.innerText = `${firestoreCredits} CR`;
                                    // Flash animation
                                    cEl.style.transition = 'color 0.3s, transform 0.3s';
                                    cEl.style.color = '#00ff87';
                                    cEl.style.transform = 'scale(1.2)';
                                    setTimeout(() => { cEl.style.transform = 'scale(1)'; }, 400);
                                }
                                // Dismiss pending banner if credits were added
                                checkPendingPayments(au.uid, au.email);
                            }
                        }
                    }, () => {});
                }
            }
        }

function sendVerificationEmail() {
            if (!loggedInUser) return;
            let profile = getLocalUserData(loggedInUser);
            let email = profile.email;
            
            if (!email) {
                showCyberToast("No Email Set", "Please set a recovery email in registration.", "warning");
                return;
            }

            if (typeof firebase !== 'undefined' && firebase.apps.length > 0 && firebaseConfig.apiKey !== "YOUR_API_KEY") {
                let user = firebase.auth().currentUser;
                if (user) {
                    user.sendEmailVerification()
                        .then(() => {
                            showCyberToast("Verification Sent", "Verification email sent to " + email, "success");
                            startRealTimeVerificationPolling();
                        })
                        .catch(error => {
                            showCyberToast("Error", error.message, "error");
                        });
                }
            } else {
                // Simulated offline flow
                let mockLink = window.location.origin + window.location.pathname + "?verify_email=" + encodeURIComponent(email);
                
                let modalHtml = `
                    <div id="mockEmailModal" class="modal-overlay" style="display:flex; z-index:9999;">
                        <div class="payment-container glass-panel" style="max-width:480px; padding:30px; border-color:#00ff87; text-align:center;">
                            <div style="font-size:40px; margin-bottom:15px;">✉️</div>
                            <h3 style="margin-bottom:10px; color:#00ff87;">[MOCK EMAIL SERVICE]</h3>
                            <p style="font-size:14px; color:#8a8ab0; margin-bottom:20px; line-height:1.5;">
                                A simulated verification email has been sent to <strong>${email}</strong>.<br><br>
                                Click the button below to simulate opening the link inside the email, which will redirect you back and verify your address.
                            </p>
                            <a href="${mockLink}" class="btn-cyber" style="display:inline-block; text-decoration:none; padding:10px 25px; margin-bottom:15px; border-radius:30px; text-transform:uppercase; font-size:13px; font-weight:bold; letter-spacing:1px;" onclick="document.getElementById('mockEmailModal').remove();">🔗 Click to Verify Email</a>
                            <br>
                            <button class="pay-cancel" onclick="document.getElementById('mockEmailModal').remove();" style="border-radius:30px; padding:8px 20px;">Close</button>
                        </div>
                    </div>
                `;
                document.body.insertAdjacentHTML('beforeend', modalHtml);
            }
        }

function startRealTimeVerificationPolling() {
            if (verificationPollInterval) clearInterval(verificationPollInterval);
            
            if (typeof firebase !== 'undefined' && firebase.apps.length > 0 && firebaseConfig.apiKey !== "YOUR_API_KEY") {
                let user = firebase.auth().currentUser;
                if (user && !user.emailVerified) {
                    verificationPollInterval = setInterval(() => {
                        let currentUser = firebase.auth().currentUser;
                        if (currentUser) {
                            currentUser.reload().then(() => {
                                if (currentUser.emailVerified) {
                                    clearInterval(verificationPollInterval);
                                    
                                    let username = currentUser.displayName || currentUser.email.split('@')[0];
                                    let profile = getLocalUserData(username);
                                    profile.isVerified = true;
                                    saveLocalUserData(username, profile);
                                    
                                    updateProfileUI();
                                    showCyberToast("Email Verified", "Your email has been verified successfully in real-time! 🎉", "success");
                                    
                                    if (typeof CyberSynth !== 'undefined' && typeof CyberSynth.playCapture === 'function') {
                                        CyberSynth.playCapture();
                                    }
                                }
                            }).catch(err => {
                                console.warn("Error reloading user info during polling:", err);
                            });
                        }
                    }, 3000);
                }
            } else {
                // Offline fallback polling (checks if user_profile isVerified toggles to true from query parameter checks in other tabs/reloads)
                verificationPollInterval = setInterval(() => {
                    if (loggedInUser) {
                        let profile = getLocalUserData(loggedInUser);
                        if (profile.isVerified) {
                            clearInterval(verificationPollInterval);
                            updateProfileUI();
                            showCyberToast("Email Verified", "Your email has been verified successfully in real-time! 🎉", "success");
                            if (typeof CyberSynth !== 'undefined' && typeof CyberSynth.playCapture === 'function') {
                                CyberSynth.playCapture();
                            }
                        }
                    }
                }, 2000);
            }
        }

function openPayment() {
            document.getElementById('buyCreditsModal').style.display = 'flex';
            goToPayStep(1);
        }

function closePayment() {
            document.getElementById('buyCreditsModal').style.display = 'none';
        }

function selectTier(el) {
            document.querySelectorAll('.credit-tier').forEach(t => t.classList.remove('selected'));
            el.classList.add('selected');
            selectedPkg.amount = parseInt(el.dataset.amount);
            selectedPkg.price = parseInt(el.dataset.price);
            if (el.id === 'customTier') {
                let v = parseInt(document.getElementById('customAmt').value) || 0;
                selectedPkg.amount = v;
                selectedPkg.price = v;
                document.getElementById('toStep2Btn').disabled = (v < 1);
            } else {
                document.getElementById('toStep2Btn').disabled = false;
            }
        }

function updateCustomTier(val) {
            let v = parseInt(val) || 0;
            let tier = document.getElementById('customTier');
            tier.dataset.amount = v;
            tier.dataset.price = v;
            if (tier.classList.contains('selected')) {
                selectedPkg.amount = v;
                selectedPkg.price = v;
                document.getElementById('toStep2Btn').disabled = (v < 1);
            }
        }

function goToPayStep(step) {
            document.querySelectorAll('.payment-step').forEach(s => s.classList.remove('active'));
            document.getElementById('payStep' + step).classList.add('active');
            if (step === 2) {
                let gst = Math.round(selectedPkg.price * 0.18 * 100) / 100;
                let total = Math.round((selectedPkg.price + gst) * 100) / 100;
                if (selectedPkg.price === 200 && selectedPkg.amount === 0) {
                    document.getElementById('summaryPkg').innerText = '1-Month Play Pass';
                } else {
                    document.getElementById('summaryPkg').innerText = selectedPkg.amount + ' Credits';
                }
                document.getElementById('summarySubtotal').innerText = '₹' + selectedPkg.price;
                document.getElementById('summaryGst').innerText = '₹' + gst;
                document.getElementById('summaryTotal').innerText = '₹' + total;
            }
        }

function generateUPIPayment() {
            let gst = Math.round(selectedPkg.price * 0.18 * 100) / 100;
            let total = Math.round((selectedPkg.price + gst) * 100) / 100;
            let txnId = "TXN" + Date.now() + Math.floor(Math.random()*1000);
            
            let upiId = "9120556319@fam"; 
            let name = "Cyber Arena Games";
            let upiLink = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(name)}&am=${total}&cu=INR&tr=${txnId}`;
            
            // Clear input box
            let inputField = document.getElementById('userUpiTxnId');
            if (inputField) inputField.value = '';

            // Render QR Code using api.qrserver.com
            document.getElementById('upiQRCode').src = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(upiLink)}`;
            document.getElementById('upiAmountDisplay').innerText = `₹${total}`;
            
            window.activeTxnId = txnId;
            goToPayStep(3);
        }

async function submitUPIPayment() {
            const utr = document.getElementById('userUpiTxnId').value.trim();
            if (!utr) {
                showCyberToast("Missing UTR", "Please enter the Transaction ID or UTR number from your payment app.", "warning");
                return;
            }
            
            let gst = Math.round(selectedPkg.price * 0.18 * 100) / 100;
            let total = Math.round((selectedPkg.price + gst) * 100) / 100;
            
            const username = loggedInUser || 'Player';
            // Find email from auth user or local storage fallback
            const email = (db && firebase.auth().currentUser) ? (firebase.auth().currentUser.email || '') : (getLocalUserData(username).email || '');
            const uid = (db && firebase.auth().currentUser) ? firebase.auth().currentUser.uid : ('user_' + username);
            
            let addedDesc = "";
            if (selectedPkg.price === 200 && selectedPkg.amount === 0) {
                addedDesc = "1-Month Play Pass";
            } else {
                addedDesc = `+${selectedPkg.amount} Credits`;
            }

            const txnData = {
                id: utr,
                txnId: utr,
                amount: total,
                credits: selectedPkg.amount,
                username: username,
                nickname: username,
                email: email,
                uid: uid,
                status: 'pending',
                time: Date.now()
            };
            
            const submitBtn = document.querySelector('#payStep3 .pay-btn');
            const originalText = submitBtn.innerText;
            submitBtn.innerText = "Submitting...";
            submitBtn.disabled = true;
            
            try {
                if (db) {
                    await db.collection('transactions').doc(utr).set(txnData);
                    showCyberToast("Submitted", "Payment details submitted for admin approval!", "success");
                } else {
                    // Offline fallback: save to mock local storage
                    let mockTx = JSON.parse(localStorage.getItem('cyber_arena_mock_tx') || '[]');
                    mockTx.push(txnData);
                    localStorage.setItem('cyber_arena_mock_tx', JSON.stringify(mockTx));
                    showCyberToast("Offline Saved", "Saved offline transaction summary.", "info");
                }
                
                // Transition to Step 4
                document.getElementById('txnId').innerText = utr;
                document.getElementById('txnPrice').innerText = `₹${total}`;
                document.getElementById('txnCredits').innerText = addedDesc;
                
                goToPayStep(4);
            } catch (e) {
                console.error("Payment submission failed:", e);
                showCyberToast("Submission Error", e.message, "error");
            } finally {
                submitBtn.innerText = originalText;
                submitBtn.disabled = false;
            }
        }

function processUPIPayment() {
            submitUPIPayment();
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
            document.getElementById('dailySpinModal').style.display = 'flex';
            drawSpinWheel();
            updateSpinCooldownUI();
        }

function closeSpinModal() {
            if (isSpinning) return;
            document.getElementById('dailySpinModal').style.display = 'none';
        }

function updateSpinCooldownUI() {
            let profile = getLocalUserData(loggedInPhone);
            let lastSpin = profile.lastSpinTime || 0;
            let timeDiff = Date.now() - lastSpin;
            let cooldown = 24 * 60 * 60 * 1000;

            let btn = document.getElementById('spinWheelBtn');
            let msg = document.getElementById('spinCooldownMsg');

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
            btn.disabled = true;
            btn.innerText = "SPINNING...";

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
            updateProfileUI();

            showCyberToast("Spin Result", toastMsg, toastType);
            updateSpinCooldownUI();
        }

function devResetSpinCooldown() {
            if (isSpinning) return;
            let profile = getLocalUserData(loggedInPhone);
            profile.lastSpinTime = 0;
            saveLocalUserData(loggedInPhone, profile);
            updateSpinCooldownUI();
            showCyberToast("Dev Tool Activated", "Spin cooldown reset. Spin again!", "success");
        }

function checkVerificationQueryParams() {
            const urlParams = new URLSearchParams(window.location.search);
            const verifyEmail = urlParams.get('verify_email');
            if (verifyEmail) {
                let users = JSON.parse(localStorage.getItem('cyber_arena_users') || '{}');
                let foundUsername = null;
                for (let username in users) {
                    if (users[username].email === verifyEmail) {
                        foundUsername = username;
                        break;
                    }
                }
                
                if (foundUsername) {
                    users[foundUsername].isVerified = true;
                    localStorage.setItem('cyber_arena_users', JSON.stringify(users));

                    let profileKey = "user_profile_" + foundUsername;
                    let profileStr = localStorage.getItem(profileKey);
                    if (profileStr) {
                        let profile = JSON.parse(profileStr);
                        profile.isVerified = true;
                        localStorage.setItem(profileKey, JSON.stringify(profile));
                    }
                    
                    localStorage.setItem('slitherLoggedInUser', foundUsername);
                    localStorage.setItem('slitherLoggedInPhone', foundUsername);
                    loggedInUser = foundUsername;
                    loggedInPhone = foundUsername;
                    
                    showCyberToast("Email Verified", `Success! The email ${verifyEmail} has been verified.`, "success");
                }
                
                window.history.replaceState({}, document.title, window.location.pathname);
                updateProfileUI();
            }
        }

// Init and check verification query params
checkVerificationQueryParams();
updateProfileUI();

// Check if open_payment query parameter is present to open the buy credits modal automatically
function checkOpenPaymentQueryParam() {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('open_payment') === 'true') {
        openPayment();
        const newUrl = window.location.pathname + window.location.search.replace(/[?&]open_payment=true/, '').replace(/^&/, '?');
        window.history.replaceState({}, document.title, newUrl);
    }
}
checkOpenPaymentQueryParam();
