// Profile and Rewards Page Logic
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
            let spamNoteEl = document.getElementById('spamAlertNote');
            if (verifyStatusEl) {
                if (profile.isVerified) {
                    verifyStatusEl.innerHTML = `<span style="color: #00ff87; font-weight: bold;">Verified ✔</span>`;
                    if (spamNoteEl) spamNoteEl.style.display = 'none';
                } else {
                    verifyStatusEl.innerHTML = `<span style="color: #ffc107; font-weight: bold;">Unverified</span>
                        <button class="profile-btn" style="padding: 2px 8px; font-size: 11px; margin: 0 0 0 8px; width: auto; background: var(--neon-primary); color: #000; border: none; border-radius: 4px; line-height: 1.2; font-weight: bold;" onclick="sendVerificationEmail()">Verify</button>`;
                    if (spamNoteEl) spamNoteEl.style.display = 'block';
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


        }

// Track last time we sent a verification email to prevent spam
let _lastVerifSend = 0;

function sendVerificationEmail() {
            if (!loggedInUser) return;
            let profile = getLocalUserData(loggedInUser);
            let email = profile.email;
            
            if (!email) {
                showCyberToast("No Email Set", "Please set a recovery email in registration.", "warning");
                return;
            }

            // Prevent spamming — Firebase blocks if you send too many in a short time
            const now = Date.now();
            if (now - _lastVerifSend < 60000) {
                const remaining = Math.ceil((60000 - (now - _lastVerifSend)) / 1000);
                showCyberToast("Please Wait", `You can request another verification email in ${remaining}s.`, "warning");
                return;
            }

            if (typeof firebase !== 'undefined' && firebase.apps.length > 0 && firebaseConfig.apiKey !== "YOUR_API_KEY") {
                let user = firebase.auth().currentUser;
                if (!user) {
                    showCyberToast("Not Signed In", "Please go back to the lobby and sign in again.", "warning");
                    return;
                }
                if (user.emailVerified) {
                    showCyberToast("Already Verified ✔", "Your email is already verified!", "success");
                    updateProfileUI();
                    return;
                }
                _lastVerifSend = now;
                // Do NOT pass actionCodeSettings with a URL unless that URL is in Firebase's
                // authorized domains list — it causes "auth/unauthorized-continue-uri" errors.
                user.sendEmailVerification()
                    .then(() => {
                        showCyberToast("Verification Sent ✉️", "Check your inbox at " + email + " — look in spam if you don't see it within 2 minutes.", "success");
                        startRealTimeVerificationPolling();
                    })
                    .catch(error => {
                        // Give user-friendly messages instead of raw Firebase codes
                        if (error.code === 'auth/too-many-requests') {
                            showCyberToast("Too Many Requests", "Firebase has temporarily limited requests from this device. Please wait 15–30 minutes and try again.", "warning");
                        } else if (error.code === 'auth/unauthorized-continue-uri') {
                            // Domain not whitelisted — retry without settings
                            user.sendEmailVerification()
                                .then(() => showCyberToast("Verification Sent ✉️", "Check your inbox at " + email + ".", "success"))
                                .catch(e2 => showCyberToast("Send Failed", e2.message, "danger"));
                        } else {
                            showCyberToast("Send Failed", error.message, "danger");
                        }
                    });
            } else {
                // Simulated offline flow
                let mockLink = window.location.origin + window.location.pathname + "?verify_email=" + encodeURIComponent(email);
                document.body.insertAdjacentHTML('beforeend', `
                    <div id="mockEmailModal" class="modal-overlay" style="display:flex; z-index:9999;">
                        <div class="payment-container glass-panel" style="max-width:480px; padding:30px; border-color:#00ff87; text-align:center;">
                            <div style="font-size:40px; margin-bottom:15px;">✉️</div>
                            <h3 style="margin-bottom:10px; color:#00ff87;">Email Verification</h3>
                            <p style="font-size:14px; color:#8a8ab0; margin-bottom:20px; line-height:1.5;">
                                A verification link has been prepared for <strong>${email}</strong>.<br><br>
                                Click the button below to verify your address.
                            </p>
                            <a href="${mockLink}" class="btn-cyber" style="display:inline-block; text-decoration:none; padding:10px 25px; margin-bottom:15px; border-radius:30px; text-transform:uppercase; font-size:13px; font-weight:bold; letter-spacing:1px;" onclick="document.getElementById('mockEmailModal').remove();">🔗 Verify Email</a>
                            <br>
                            <button class="pay-cancel" onclick="document.getElementById('mockEmailModal').remove();" style="border-radius:30px; padding:8px 20px;">Close</button>
                        </div>
                    </div>
                `);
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
            
            let activeUpi = (typeof window.upiId !== 'undefined' && window.upiId) ? window.upiId : "9120556319@fam";
            let activeName = (typeof window.upiName !== 'undefined' && window.upiName) ? window.upiName : "Cyber Arena Games";
            let upiLink = `upi://pay?pa=${activeUpi}&pn=${encodeURIComponent(activeName)}&am=${total}&cu=INR&tr=${txnId}`;
            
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

// ── Profile Page Initialisation ──────────────────────────────────────────────
// We MUST wait for Firebase onAuthStateChanged before populating the UI,
// otherwise loggedInUser is null and everything shows "CYBER-????" / blanks.

function checkOpenPaymentQueryParam() {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('open_payment') === 'true') {
        if (typeof openPayment === 'function') openPayment();
        const newUrl = window.location.pathname + window.location.search.replace(/[?&]open_payment=true/, '').replace(/^&/, '?');
        window.history.replaceState({}, document.title, newUrl);
    }
}

function _initProfilePage() {
    checkVerificationQueryParams();
    updateProfileUI();
    checkOpenPaymentQueryParam();
    // Trigger referral code + achievements for the profile page
    // (finalizeLogin is not called here since there is no #startScreen)
    if (typeof firebase !== 'undefined' && firebase.apps.length > 0) {
        const authUser = firebase.auth().currentUser;
        if (authUser && loggedInUser) {
            if (typeof displayReferralCode === 'function') {
                displayReferralCode(authUser.uid, loggedInUser);
            }
            if (typeof renderAchievements === 'function') {
                renderAchievements(authUser.uid);
            }
            if (typeof startRealTimeVerificationPolling === 'function') {
                startRealTimeVerificationPolling();
            }
        }
    } else {
        // Offline fallback — still display referral code using username
        if (loggedInUser && typeof displayReferralCode === 'function') {
            displayReferralCode('user_' + loggedInUser, loggedInUser);
        }
    }
}

// If Firebase is available, wait for auth state; otherwise run immediately from localStorage
if (typeof firebase !== 'undefined' && firebase.apps.length > 0) {
    // Guard: if currentUser is already known (fast path after hard reload), init now
    const _existingUser = firebase.auth().currentUser;
    if (_existingUser) {
        loggedInUser = loggedInUser || _existingUser.displayName || _existingUser.email.split('@')[0];
        _initProfilePage();
    } else {
        // Auth state not yet resolved — wait for the callback (normal first-visit flow)
        firebase.auth().onAuthStateChanged(function(user) {
            if (user) {
                // Ensure loggedInUser is set (shared.js may have already done this, but be safe)
                if (!loggedInUser) {
                    loggedInUser = user.displayName || user.email.split('@')[0];
                    localStorage.setItem('slitherLoggedInUser', loggedInUser);
                }
                _initProfilePage();
            } else {
                // Not authenticated — redirect to lobby login
                window.location.href = '../index.html';
            }
        });
    }
} else {
    // No Firebase — use localStorage session (offline/local mode)
    if (loggedInUser) {
        _initProfilePage();
    } else {
        window.location.href = '../index.html';
    }
}

