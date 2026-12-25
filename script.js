// script.js — FIREBASE COMPAT + MULTI-USER AUTH + OFFLINE SYNC + MULTI-CURRENCY + BUDGET & TRANSFERS

// 1. CẤU HÌNH FIREBASE
const firebaseConfig = {
    apiKey: "AIzaSyDC1gme0hkUWK-np5sG4jqLO9LwgMOFF1M",
    authDomain: "chitieucacnhan.firebaseapp.com",
    projectId: "chitieucacnhan",
    storageBucket: "chitieucacnhan.firebasestorage.app",
    messagingSenderId: "591107537190",
    appId: "1:591107537190:web:21e716584f7043ca7429e7",
    measurementId: "G-SWZ590KJWN"
};

// 2. KHỞI TẠO FIREBASE & OFFLINE PERSISTENCE
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth();

if (db && typeof db.enablePersistence === 'function') {
    db.enablePersistence({ synchronizeTabs: true }).catch(function(err) {
        if (err && err.code !== 'failed-precondition' && err.code !== 'unimplemented') {
            console.warn('Firestore offline persistence:', err.code || err);
        }
    });
}

// === AUTHENTICATION LOGIC (MULTI-USER) ===

var currentUser = null;
var currentUserData = null;
var sessionEpoch = 0;
var settingsReady = false;
var transactionsReady = false;
var dataLoadError = '';
var activeView = 'overview';
var reportsDirty = true;
var pendingShortcutHandled = false;

function getSessionToken() {
    return { uid: currentUser ? currentUser.uid : null, epoch: sessionEpoch };
}

function isSessionCurrent(token) {
    return Boolean(token && currentUser && token.uid === currentUser.uid && token.epoch === sessionEpoch);
}

function safeStorageGet(key) {
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
            return localStorage.getItem(key);
        }
    } catch (_) {}
    return null;
}

function safeStorageSet(key, value) {
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem(key, value);
        }
    } catch (_) {}
}

function safeStorageRemove(key) {
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.removeItem === 'function') {
            localStorage.removeItem(key);
        }
    } catch (_) {}
}

var authScreen, appContent, loginForm, registerForm, authError, authSuccess, userEmailDisplay, logoutBtn;
var authErrorTimer = null;
var authSuccessTimer = null;

function showAuthError(message) {
    if (authError) {
        authError.textContent = message;
        authError.style.display = 'block';
        if (authSuccess) authSuccess.style.display = 'none';
        if (authErrorTimer) clearTimeout(authErrorTimer);
        authErrorTimer = setTimeout(function() {
            authError.style.display = 'none';
        }, 5000);
    }
}

function showAuthSuccess(message) {
    if (authSuccess) {
        authSuccess.textContent = message;
        authSuccess.style.display = 'block';
        if (authError) authError.style.display = 'none';
        if (authSuccessTimer) clearTimeout(authSuccessTimer);
        authSuccessTimer = setTimeout(function() {
            authSuccess.style.display = 'none';
        }, 5000);
    }
}

function setAuthButtonBusy(button, busy, busyLabel, idleLabel) {
    if (!button) return;
    button.disabled = Boolean(busy);
    button.textContent = busy ? busyLabel : idleLabel;
}

function loadSavedCredentials() {
    if (safeStorageGet('saved_password')) {
        safeStorageRemove('saved_password');
    }
    var savedEmail = safeStorageGet('saved_email');
    var rememberMe = safeStorageGet('remember_me') === 'true';
    var emailInput = document.getElementById('login-email');
    var rememberCheckbox = document.getElementById('remember-me');
    if (rememberMe && savedEmail && emailInput) {
        emailInput.value = savedEmail;
        if (rememberCheckbox) rememberCheckbox.checked = true;
    }
}

function saveCredentials(email) {
    safeStorageSet('saved_email', email);
    safeStorageSet('remember_me', 'true');
}

function clearSavedCredentials() {
    safeStorageRemove('saved_email');
    safeStorageRemove('saved_password');
    safeStorageRemove('remember_me');
}

function switchAuthTab(tabName) {
    var loginTab = document.querySelector('.auth-tab[data-tab="login"]');
    var registerTab = document.querySelector('.auth-tab[data-tab="register"]');
    var subtitle = document.getElementById('auth-subtitle');

    if (tabName === 'login') {
        if (loginForm) loginForm.style.display = 'block';
        if (registerForm) registerForm.style.display = 'none';
        if (loginTab) {
            loginTab.classList.add('active');
            loginTab.setAttribute('aria-selected', 'true');
        }
        if (registerTab) {
            registerTab.classList.remove('active');
            registerTab.setAttribute('aria-selected', 'false');
        }
        if (subtitle) subtitle.textContent = 'Đăng nhập để quản lý thu chi gia đình';
    } else {
        if (loginForm) loginForm.style.display = 'none';
        if (registerForm) registerForm.style.display = 'block';
        if (loginTab) {
            loginTab.classList.remove('active');
            loginTab.setAttribute('aria-selected', 'false');
        }
        if (registerTab) {
            registerTab.classList.add('active');
            registerTab.setAttribute('aria-selected', 'true');
        }
        if (subtitle) subtitle.textContent = 'Tạo tài khoản mới để bắt đầu theo dõi thu chi';
    }

    if (authError) authError.style.display = 'none';
    if (authSuccess) authSuccess.style.display = 'none';
}

function setupPasswordToggle(toggleBtnId, inputId) {
    var toggleBtn = document.getElementById(toggleBtnId);
    var input = document.getElementById(inputId);
    if (toggleBtn && input) {
        toggleBtn.addEventListener('click', function() {
            var icon = this.querySelector('.eye-icon');
            if (input.type === 'password') {
                input.type = 'text';
                if (icon) icon.textContent = '🙈';
                this.classList.add('active');
            } else {
                input.type = 'password';
                if (icon) icon.textContent = '👁️';
                this.classList.remove('active');
            }
        });
    }
}

function getDefaultSettings() {
    return {
        categories: ["Ăn uống", "Lương", "Đi lại", "Mua sắm", "Tiền nhà", "Giải trí", "Y tế", "Giáo dục"],
        sources: ["Tiền mặt", "Thẻ ATM", "Chuyển khoản", "Ví điện tử"],
        members: ["Chung", "Vợ", "Chồng"],
        wallets: [
            { id: 'chung', icon: '🏠', name: 'Ví Chung' },
            { id: 'canhan', icon: '👤', name: 'Cá Nhân' }
        ],
        budgets: {},
        recurring: []
    };
}

function createDefaultUserData(userId, displayName, email) {
    var userDocRef = db.collection('users').doc(userId);
    var settingsDoc = userDocRef.collection('settings').doc('appData');
    return db.runTransaction(async function(transaction) {
        var profile = await transaction.get(userDocRef);
        var settings = await transaction.get(settingsDoc);
        if (!profile.exists) {
            transaction.set(userDocRef, {
                displayName: displayName,
                email: email,
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });
        }
        if (!settings.exists) transaction.set(settingsDoc, getDefaultSettings());
    });
}

function isLegacyMigrationAllowed(user) {
    if (!user || !user.email) return false;
    var email = String(user.email).toLowerCase();
    return email === 'nbvkr97@gmail.com' || email.indexOf('vietnhung') !== -1;
}

// === CHỨC NĂNG DI CHUYỂN DỮ LIỆU CŨ (GỘP AN TOÀN, KHÔNG GHI ĐÈ VÍ MỚI) ===
var isMigrating = false;

function mergeUniqueStrings(baseList, extraList) {
    var result = Array.isArray(baseList) ? baseList.slice() : [];
    var seen = new Set(result.map(function(s) { return String(s).trim().toLocaleLowerCase('vi'); }));
    (Array.isArray(extraList) ? extraList : []).forEach(function(item) {
        var norm = String(item || '').trim().toLocaleLowerCase('vi');
        if (norm && !seen.has(norm)) {
            seen.add(norm);
            result.push(String(item).trim());
        }
    });
    return result;
}

function mergeUniqueWallets(baseWallets, extraWallets) {
    var result = Array.isArray(baseWallets) ? baseWallets.slice() : [];
    var seenIds = new Set(result.map(function(w) { return w.id; }));
    (Array.isArray(extraWallets) ? extraWallets : []).forEach(function(w) {
        if (w && w.id && !seenIds.has(w.id)) {
            seenIds.add(w.id);
            result.push({ id: w.id, icon: w.icon || '💰', name: w.name || w.id });
        }
    });
    return result;
}

function migrateOldData() {
    if (!currentUser) {
        if (typeof showAppToast === 'function') showAppToast('Vui lòng đăng nhập trước khi di chuyển dữ liệu!', 'error');
        return;
    }
    if (!isLegacyMigrationAllowed(currentUser)) {
        if (typeof showAppToast === 'function') showAppToast('Tài khoản hiện tại không có quyền đọc dữ liệu phiên bản cũ.', 'error');
        return;
    }
    if (isMigrating) {
        if (typeof showAppToast === 'function') showAppToast('Đang di chuyển dữ liệu, vui lòng đợi...', 'error');
        return;
    }
    if (!confirm('Sao chép dữ liệu cũ (từ tài khoản vietnhung) sang tài khoản hiện tại?\n\nCác ví và danh mục hiện tại của bạn vẫn được giữ nguyên.')) {
        return;
    }

    isMigrating = true;
    var migrationSession = getSessionToken();
    var oldTransactionsCol = db.collection('transactions');
    var oldSettingsDoc = db.collection('settings').doc('appData');
    var userDocRef = db.collection('users').doc(currentUser.uid);
    var targetSettingsRef = userDocRef.collection('settings').doc('appData');
    var migratedTransactions = 0;

    Promise.all([oldSettingsDoc.get(), targetSettingsRef.get()]).then(function(snaps) {
        if (!isSessionCurrent(migrationSession)) throw new Error('Session changed');
        var oldSnap = snaps[0];
        var currentSnap = snaps[1];
        if (oldSnap.exists) {
            var oldData = oldSnap.data() || {};
            var curData = currentSnap.exists ? (currentSnap.data() || {}) : getDefaultSettings();
            var mergedPatch = {
                categories: mergeUniqueStrings(curData.categories, oldData.categories),
                sources: mergeUniqueStrings(curData.sources, oldData.sources),
                wallets: mergeUniqueWallets(curData.wallets, oldData.wallets)
            };
            return targetSettingsRef.set(mergedPatch, { merge: true });
        }
        return Promise.resolve();
    }).then(function() {
        if (!isSessionCurrent(migrationSession)) throw new Error('Session changed');
        return oldTransactionsCol.get();
    }).then(function(snapshot) {
        if (!isSessionCurrent(migrationSession)) throw new Error('Session changed');
        if (snapshot.empty) return Promise.resolve();

        var batch = db.batch();
        var batchCount = 0;
        var batchPromises = [];
        snapshot.forEach(function(doc) {
            var newDocRef = userDocRef.collection('transactions').doc(doc.id);
            batch.set(newDocRef, doc.data(), { merge: true });
            batchCount++;
            migratedTransactions++;
            if (batchCount >= 450) {
                batchPromises.push(batch.commit());
                batch = db.batch();
                batchCount = 0;
            }
        });
        if (batchCount > 0) batchPromises.push(batch.commit());
        return Promise.all(batchPromises);
    }).then(function() {
        if (!isSessionCurrent(migrationSession)) return;
        isMigrating = false;
        if (typeof showAppToast === 'function') {
            showAppToast('Đã sao chép thành công ' + migratedTransactions + ' giao dịch!', 'success');
        }
    }).catch(function(error) {
        if (!isSessionCurrent(migrationSession)) return;
        isMigrating = false;
        console.error('Lỗi khi di chuyển dữ liệu:', error);
        if (typeof showAppToast === 'function') {
            showAppToast('Lỗi khi di chuyển dữ liệu: ' + error.message, 'error');
        }
    });
}

window.migrateOldData = migrateOldData;

document.addEventListener('DOMContentLoaded', function() {
    authScreen = document.getElementById('auth-screen');
    appContent = document.getElementById('app-content');
    loginForm = document.getElementById('login-form');
    registerForm = document.getElementById('register-form');
    authError = document.getElementById('auth-error');
    authSuccess = document.getElementById('auth-success');
    userEmailDisplay = document.getElementById('user-email');
    logoutBtn = document.getElementById('logout-btn');

    loadSavedCredentials();
    setupPasswordToggle('toggle-password-login', 'login-password');
    setupPasswordToggle('toggle-password-register', 'register-password');
    setupPasswordToggle('toggle-password-confirm', 'register-confirm-password');

    var authTabs = document.querySelectorAll('.auth-tab');
    authTabs.forEach(function(tab) {
        tab.addEventListener('click', function() {
            switchAuthTab(this.getAttribute('data-tab'));
        });
    });

    var forgotPasswordLink = document.getElementById('forgot-password-link');
    if (forgotPasswordLink) {
        forgotPasswordLink.addEventListener('click', function(e) {
            e.preventDefault();
            var emailInput = document.getElementById('login-email');
            var email = emailInput ? emailInput.value.trim() : '';
            if (!email) {
                if (emailInput && typeof emailInput.focus === 'function') emailInput.focus();
                showAuthError('Vui lòng nhập địa chỉ Email vào ô Email phía trên rồi bấm "Quên mật khẩu?".');
                return;
            }
            if (!email.includes('@')) {
                showAuthError('Vui lòng nhập email hợp lệ!');
                return;
            }
            forgotPasswordLink.style.pointerEvents = 'none';
            auth.sendPasswordResetEmail(email)
                .then(function() {
                    showAuthSuccess('Đã gửi email đặt lại mật khẩu đến ' + email + '. Vui lòng kiểm tra cả thư mục Spam.');
                })
                .catch(function(error) {
                    console.error('Reset password error:', error);
                    if (error.code === 'auth/user-not-found') {
                        showAuthError('Email này chưa được đăng ký!');
                    } else if (error.code === 'auth/invalid-email') {
                        showAuthError('Email không hợp lệ!');
                    } else {
                        showAuthError('Lỗi: ' + error.message);
                    }
                })
                .finally(function() {
                    forgotPasswordLink.style.pointerEvents = '';
                });
        });
    }

    if (loginForm) {
        loginForm.addEventListener('submit', function(e) {
            e.preventDefault();
            var submitBtn = document.getElementById('login-submit-btn');
            if (submitBtn && submitBtn.disabled) return;

            var email = document.getElementById('login-email').value.trim();
            var password = document.getElementById('login-password').value;
            var rememberCheckbox = document.getElementById('remember-me');
            var rememberMe = rememberCheckbox ? rememberCheckbox.checked : false;

            if (!email || !email.includes('@')) {
                showAuthError('Vui lòng nhập email hợp lệ!');
                return;
            }
            var persistence = rememberMe
                ? firebase.auth.Auth.Persistence.LOCAL
                : firebase.auth.Auth.Persistence.SESSION;

            setAuthButtonBusy(submitBtn, true, 'Đang đăng nhập...', 'Đăng nhập');
            auth.setPersistence(persistence)
                .then(function() {
                    return auth.signInWithEmailAndPassword(email, password);
                })
                .then(function() {
                    if (rememberMe) saveCredentials(email);
                    else clearSavedCredentials();
                })
                .catch(function(error) {
                    if (error.code === 'auth/user-not-found') {
                        showAuthError('Tài khoản không tồn tại! Vui lòng đăng ký.');
                    } else if (error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
                        showAuthError('Email hoặc mật khẩu không đúng!');
                    } else if (error.code === 'auth/too-many-requests') {
                        showAuthError('Quá nhiều lần thử! Vui lòng đợi vài phút.');
                    } else if (error.code === 'auth/invalid-email') {
                        showAuthError('Email không hợp lệ!');
                    } else {
                        showAuthError('Lỗi đăng nhập: ' + error.message);
                    }
                })
                .finally(function() {
                    setAuthButtonBusy(submitBtn, false, 'Đang đăng nhập...', 'Đăng nhập');
                });
        });
    }

    if (registerForm) {
        registerForm.addEventListener('submit', function(e) {
            e.preventDefault();
            var submitBtn = document.getElementById('register-submit-btn');
            if (submitBtn && submitBtn.disabled) return;

            var displayName = document.getElementById('register-name').value.trim();
            var email = document.getElementById('register-email').value.trim();
            var password = document.getElementById('register-password').value;
            var confirmPassword = document.getElementById('register-confirm-password').value;

            if (!displayName) {
                showAuthError('Vui lòng nhập tên hiển thị!');
                return;
            }
            if (!email || !email.includes('@')) {
                showAuthError('Vui lòng nhập email hợp lệ!');
                return;
            }
            if (password.length < 6) {
                showAuthError('Mật khẩu phải có ít nhất 6 ký tự!');
                return;
            }
            if (password !== confirmPassword) {
                showAuthError('Mật khẩu xác nhận không khớp!');
                return;
            }

            setAuthButtonBusy(submitBtn, true, 'Đang tạo tài khoản...', 'Tạo tài khoản');
            auth.createUserWithEmailAndPassword(email, password)
                .then(function(userCredential) {
                    return userCredential.user.updateProfile({ displayName: displayName })
                        .then(function() {
                            return createDefaultUserData(userCredential.user.uid, displayName, email);
                        })
                        .then(function() {
                            showAuthSuccess('Đăng ký thành công! Đang đăng nhập...');
                        });
                })
                .catch(function(error) {
                    if (error.code === 'auth/email-already-in-use') {
                        showAuthError('Email này đã được sử dụng!');
                    } else if (error.code === 'auth/weak-password') {
                        showAuthError('Mật khẩu quá yếu! Vui lòng chọn mật khẩu mạnh hơn.');
                    } else if (error.code === 'auth/invalid-email') {
                        showAuthError('Email không hợp lệ!');
                    } else {
                        showAuthError('Lỗi đăng ký: ' + error.message);
                    }
                })
                .finally(function() {
                    setAuthButtonBusy(submitBtn, false, 'Đang tạo tài khoản...', 'Tạo tài khoản');
                });
        });
    }

    if (logoutBtn) {
        logoutBtn.addEventListener('click', function() {
            var popover = document.getElementById('account-popover');
            if (popover) popover.classList.remove('show');
            if (confirm('Bạn có chắc muốn đăng xuất?')) {
                auth.signOut().catch(function(error) {
                    console.error('Lỗi khi đăng xuất:', error);
                    if (typeof showAppToast === 'function') showAppToast('Lỗi khi đăng xuất! Vui lòng thử lại.', 'error');
                });
            }
        });
    }
});

function handleAuthStateChanged(user) {
    if (!authScreen) {
        authScreen = document.getElementById('auth-screen');
        appContent = document.getElementById('app-content');
        userEmailDisplay = document.getElementById('user-email');
    }

    var nextUid = user ? user.uid : null;
    if (authStateApplied && (currentUser ? currentUser.uid : null) === nextUid) {
        currentUser = user;
        return;
    }
    authStateApplied = true;
    sessionEpoch += 1;
    teardownRealtimeListeners();
    currentUser = null;
    resetSessionState();
    currentUser = user;

    if (user) {
        if (authScreen) authScreen.style.display = 'none';
        if (appContent) appContent.style.display = 'flex';
        var fabBtn = document.getElementById('fab-add-transaction');
        if (fabBtn) fabBtn.style.display = 'flex';

        var displayName = user.displayName || (user.email || '').split('@')[0] || 'Bạn';
        if (userEmailDisplay) userEmailDisplay.textContent = displayName;
        var avatarEl = document.getElementById('user-avatar');
        if (avatarEl) avatarEl.textContent = displayName.charAt(0).toUpperCase();
        var popName = document.getElementById('account-popover-name');
        if (popName) popName.textContent = displayName;
        var popEmail = document.getElementById('account-popover-email');
        if (popEmail) popEmail.textContent = user.email || '';

        var migrateBlock = document.getElementById('legacy-migrate-block');
        if (migrateBlock) migrateBlock.hidden = !isLegacyMigrationAllowed(user);

        initializeApp();
        if (typeof showLoveToast === 'function' && typeof isLoveToastEnabled === 'function' && isLoveToastEnabled()) {
            setTimeout(function() {
                if (currentUser && currentUser.uid === nextUid) showLoveToast();
            }, 900);
        }
    } else {
        if (authScreen) authScreen.style.display = 'flex';
        if (appContent) appContent.style.display = 'none';
        var fab = document.getElementById('fab-add-transaction');
        if (fab) fab.style.display = 'none';
    }
    updateAppReadiness();
}

var authStateApplied = false;
function subscribeToAuthState() {
    auth.onAuthStateChanged(handleAuthStateChanged);
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', subscribeToAuthState, { once: true });
} else {
    subscribeToAuthState();
}

var appInitialized = false;
var appEventsBound = false;

function switchAppView(viewName, syncMonthPrefix) {
    if (!viewName) return;
    activeView = viewName;
    document.querySelectorAll('[data-view-panel]').forEach(function(panel) {
        var isTarget = panel.getAttribute('data-view-panel') === viewName;
        panel.hidden = !isTarget;
        panel.classList.toggle('active', isTarget);
    });
    document.querySelectorAll('.nav-tab, .mobile-nav-item').forEach(function(btn) {
        var isActive = btn.getAttribute('data-view') === viewName;
        btn.classList.toggle('active', isActive);
        if (isActive) btn.setAttribute('aria-current', 'page');
        else btn.removeAttribute('aria-current');
    });
    if (viewName === 'reports') {
        if (syncMonthPrefix && typeof reportState !== 'undefined' && reportState) {
            reportState.period = 'month';
            reportState.month = syncMonthPrefix;
            reportState.page = 1;
            reportsDirty = true;
        }
        if (reportsDirty && typeof renderReports === 'function') {
            reportsDirty = false;
            renderReports();
        }
    }
}

function resetSessionState() {
    appInitialized = false;
    currentUserData = null;
    transactions = [];
    categories = [];
    sources = [];
    members = [];
    wallets = [];
    budgets = {};
    recurringTemplates = [];
    currentWallet = '';
    selectedDate = null;
    currentMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    settingsReady = false;
    transactionsReady = false;
    dataLoadError = '';
    isMigrating = false;
    reportsDirty = true;
    activeView = 'overview';
    switchAppView('overview');
    if (typeof resetWalletUiState === 'function') resetWalletUiState();
    if (typeof resetTransactionUiState === 'function') resetTransactionUiState();
    document.querySelectorAll('#app-content form, .modal-overlay form').forEach(function(form) {
        form.reset();
        delete form.dataset.saving;
        form.removeAttribute('aria-busy');
    });
    if (typeof resetReportsState === 'function') resetReportsState();
    document.querySelectorAll('.modal-overlay').forEach(function(modal) {
        if (typeof hideAppModal === 'function') hideAppModal(modal.id, false);
        else modal.style.display = 'none';
    });
    ['wallet-tabs', 'wallet', 'to-wallet', 'category', 'source', 'member',
        'category-list', 'source-list', 'member-list', 'recurring-list', 'recurring-due-chips',
        'transaction-list', 'selected-date-summary', 'selected-date-text',
        'edit-wallet', 'edit-to-wallet', 'edit-category', 'edit-source', 'edit-member',
        'calendar-month-summary', 'description-suggestions'].forEach(function(id) {
        var element = document.getElementById(id);
        if (element) element.replaceChildren();
    });
    ['edit-wallet-id', 'edit-transaction-id', 'delete-wallet-id', 'rename-setting-old'].forEach(function(id) {
        var element = document.getElementById(id);
        if (element) element.value = '';
    });
    if (userEmailDisplay) userEmailDisplay.textContent = '';
    var status = document.getElementById('app-status');
    if (status) {
        status.textContent = '';
        status.hidden = true;
        delete status.dataset.state;
    }
    if (currentWalletNameEl) currentWalletNameEl.textContent = '---';
    var walletSection = document.getElementById('wallet-section');
    if (walletSection) walletSection.classList.remove('is-managing');
    var walletDrawer = document.getElementById('wallet-management-drawer');
    if (walletDrawer) walletDrawer.hidden = true;
    var orphanBanner = document.getElementById('orphan-transactions-banner');
    if (orphanBanner) orphanBanner.hidden = true;
    var recurringBar = document.getElementById('recurring-due-bar');
    if (recurringBar) recurringBar.hidden = true;
    var quickBudgetForm = document.getElementById('quick-budget-form');
    if (quickBudgetForm) quickBudgetForm.hidden = true;
    var toggleManageBtn = document.getElementById('toggle-wallet-manage');
    if (toggleManageBtn && typeof toggleManageBtn.setAttribute === 'function') {
        toggleManageBtn.setAttribute('aria-expanded', 'false');
    }
    var migrateBlock = document.getElementById('legacy-migrate-block');
    if (migrateBlock) migrateBlock.hidden = true;
    calculateSummary();
    renderCalendar();
}

function updateAppReadiness() {
    var ready = Boolean(currentUser && settingsReady && transactionsReady);
    var status = document.getElementById('app-status');
    if (status) {
        if (!currentUser) {
            status.textContent = '';
            delete status.dataset.state;
        } else if (dataLoadError) {
            status.textContent = dataLoadError;
            status.dataset.state = 'error';
            status.classList.add('status-error');
        } else if (!ready) {
            status.textContent = 'Đang tải dữ liệu tài khoản...';
            status.dataset.state = 'loading';
            status.classList.remove('status-error');
        } else if (status.dataset.state === 'loading' || status.dataset.state === 'error') {
            status.textContent = '';
            delete status.dataset.state;
            status.classList.remove('status-error');
        }
        status.hidden = !status.textContent;
    }
    document.querySelectorAll('#app-content form, .modal-overlay form').forEach(function(form) {
        var saving = form.dataset.saving === 'true';
        form.querySelectorAll('input, select, textarea, button').forEach(function(control) {
            control.disabled = !ready || saving;
        });
    });

    // Handle PWA shortcuts (?action=add-expense, ?action=add-income, ?action=reports)
    if (ready && !pendingShortcutHandled && typeof window !== 'undefined' && window.location && window.location.search) {
        pendingShortcutHandled = true;
        var qs = window.location.search;
        if (qs.indexOf('action=add-expense') !== -1) {
            openAddTransactionModal(null, 'expense');
        } else if (qs.indexOf('action=add-income') !== -1) {
            openAddTransactionModal(null, 'income');
        } else if (qs.indexOf('action=reports') !== -1) {
            switchAppView('reports');
        }
    }
}

function initializeApp() {
    if (appInitialized || !currentUser) return;
    appInitialized = true;

    setupRealtimeListeners();
    renderCalendar();
    initDatePicker();
    if (typeof initRecurringDayPicker === 'function') initRecurringDayPicker();

    if (!appEventsBound) {
        appEventsBound = true;
        var prevBtn = document.getElementById('prev-month');
        var nextBtn = document.getElementById('next-month');
        var closeDetailBtn = document.getElementById('close-date-detail');
        var monthSel = document.getElementById('calendar-month-select');
        var yearSel = document.getElementById('calendar-year-select');
        var todayBtn = document.getElementById('calendar-today-btn');

        if (prevBtn) prevBtn.addEventListener('click', function() { changeMonth(-1); });
        if (nextBtn) nextBtn.addEventListener('click', function() { changeMonth(1); });
        if (closeDetailBtn) closeDetailBtn.addEventListener('click', closeDateDetail);

        if (monthSel) {
            monthSel.addEventListener('change', function() {
                currentMonth = new Date(currentMonth.getFullYear(), parseInt(this.value, 10), 1);
                renderCalendar();
            });
        }
        if (yearSel) {
            yearSel.addEventListener('change', function() {
                currentMonth = new Date(parseInt(this.value, 10), currentMonth.getMonth(), 1);
                renderCalendar();
            });
        }
        if (todayBtn) {
            todayBtn.addEventListener('click', function() {
                var now = new Date();
                currentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
                renderCalendar();
                if (typeof selectDateForHistory === 'function') {
                    selectDateForHistory(localDateString(now));
                }
            });
        }

        // View Navigation Tabs (Desktop + Mobile)
        document.querySelectorAll('.nav-tab, .mobile-nav-item').forEach(function(btn) {
            btn.addEventListener('click', function() {
                switchAppView(this.getAttribute('data-view'));
            });
        });

        // Sync viewed calendar month when jumping from Overview to Reports!
        var goReportsBtn = document.getElementById('go-to-reports-btn');
        if (goReportsBtn) {
            goReportsBtn.addEventListener('click', function() {
                var viewedMonth = currentMonth.getFullYear() + '-' + String(currentMonth.getMonth() + 1).padStart(2, '0');
                switchAppView('reports', viewedMonth);
            });
        }

        // Quick add buttons
        var headerAddBtn = document.getElementById('header-add-btn');
        if (headerAddBtn) {
            headerAddBtn.addEventListener('click', function() { openAddTransactionModal(); });
        }
        var quickAddDateBtn = document.getElementById('quick-add-date-btn');
        if (quickAddDateBtn) {
            quickAddDateBtn.addEventListener('click', function() {
                openAddTransactionModal(selectedDate || localDateString(new Date()));
            });
        }

        // Wallet manage drawer toggle
        var toggleManageBtn = document.getElementById('toggle-wallet-manage');
        if (toggleManageBtn) {
            toggleManageBtn.addEventListener('click', function() {
                var section = document.getElementById('wallet-section');
                var drawer = document.getElementById('wallet-management-drawer');
                var expanded = this.getAttribute('aria-expanded') === 'true';
                var nextState = !expanded;
                this.setAttribute('aria-expanded', String(nextState));
                if (section) section.classList.toggle('is-managing', nextState);
                if (drawer) drawer.hidden = !nextState;
            });
        }

        // Account popover menu
        var accountBtn = document.getElementById('account-menu-btn');
        var accountPopover = document.getElementById('account-popover');
        if (accountBtn && accountPopover) {
            accountBtn.addEventListener('click', function(e) {
                e.stopPropagation();
                var open = accountPopover.classList.toggle('show');
                accountBtn.setAttribute('aria-expanded', String(open));
                var themeMenu = document.getElementById('theme-menu');
                if (themeMenu) themeMenu.classList.remove('show');
            });
            accountPopover.addEventListener('click', function(e) { e.stopPropagation(); });
            document.addEventListener('click', function() {
                accountPopover.classList.remove('show');
                accountBtn.setAttribute('aria-expanded', 'false');
            });
        }

        // Calendar grid event delegation (1 listener instead of 31 closures!)
        if (calendarGrid) {
            calendarGrid.addEventListener('click', function(e) {
                var btn = e.target && typeof e.target.closest === 'function'
                    ? e.target.closest('button.calendar-day[data-date]')
                    : null;
                if (btn) {
                    var dateStr = btn.getAttribute('data-date');
                    if (dateStr && typeof selectDateForHistory === 'function') {
                        selectDateForHistory(dateStr);
                    }
                }
            });
        }

        setupEventListeners();
        setupFabButton();
        setupEnhancedFormControls();
    }
}

function getUserTransactionsCol() {
    if (!currentUser) return null;
    return db.collection('users').doc(currentUser.uid).collection('transactions');
}

function getUserSettingsDoc() {
    if (!currentUser) return null;
    return db.collection('users').doc(currentUser.uid).collection('settings').doc('appData');
}

// --- 3. CÁC BIẾN ỨNG DỤNG ---
let transactions = [];
let categories = [];
let sources = [];
let members = [];
let wallets = [];
let budgets = {};
let recurringTemplates = [];
let currentWallet = '';

let selectedDate = null;
const categorySelect = document.getElementById('category');
const sourceSelect = document.getElementById('source');
const walletSelect = document.getElementById('wallet');
const walletTabsContainer = document.getElementById('wallet-tabs');

const totalIncomeSummary = document.getElementById('total-income-summary');
const totalExpenseSummary = document.getElementById('total-expense-summary');
const netBalanceSummary = document.getElementById('net-balance-summary');
const netBalanceCard = document.querySelector('.net-balance');

let currentMonth = new Date();
const currentMonthDisplay = document.getElementById('current-month-display');
const calendarGrid = document.getElementById('calendar-grid');
const currentWalletNameEl = document.getElementById('current-wallet-name');

// --- 4. DATE PICKER & FORM CONTROLS ---

function initDatePicker() {
    var daySelect = document.getElementById('date-day');
    var monthSelect = document.getElementById('date-month');
    var yearSelect = document.getElementById('date-year');
    if (!daySelect || !monthSelect || !yearSelect) return;

    var currentYear = new Date().getFullYear();
    yearSelect.replaceChildren();
    for (var y = currentYear - 5; y <= currentYear + 2; y++) {
        var option = document.createElement('option');
        option.value = y;
        option.textContent = y;
        yearSelect.appendChild(option);
    }

    var today = new Date();
    yearSelect.value = today.getFullYear();
    monthSelect.value = today.getMonth() + 1;
    updateDaysInMonth();
    daySelect.value = today.getDate();

    if (!monthSelect.dataset.boundDays) {
        monthSelect.dataset.boundDays = 'true';
        monthSelect.addEventListener('change', updateDaysInMonth);
        yearSelect.addEventListener('change', updateDaysInMonth);
    }
}

function updateDaysInMonth() {
    var daySelect = document.getElementById('date-day');
    var monthSelect = document.getElementById('date-month');
    var yearSelect = document.getElementById('date-year');
    if (!daySelect || !monthSelect || !yearSelect) return;

    var currentDay = parseInt(daySelect.value, 10) || 1;
    var month = parseInt(monthSelect.value, 10);
    var year = parseInt(yearSelect.value, 10);
    var daysInMonth = new Date(year, month, 0).getDate();

    daySelect.replaceChildren();
    for (var d = 1; d <= daysInMonth; d++) {
        var option = document.createElement('option');
        option.value = d;
        option.textContent = String(d).padStart(2, '0');
        daySelect.appendChild(option);
    }
    daySelect.value = currentDay > daysInMonth ? daysInMonth : currentDay;
}

function getSelectedDate() {
    var day = document.getElementById('date-day').value;
    var month = document.getElementById('date-month').value;
    var year = document.getElementById('date-year').value;
    return year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
}

function setSelectedDate(dateStr) {
    var parts = String(dateStr || '').split('-');
    if (parts.length === 3) {
        var year = parseInt(parts[0], 10);
        var month = parseInt(parts[1], 10);
        var day = parseInt(parts[2], 10);
        var yearSelect = document.getElementById('date-year');
        if (typeof ensureDateYearOption === 'function') ensureDateYearOption(yearSelect, year);
        yearSelect.value = year;
        document.getElementById('date-month').value = month;
        updateDaysInMonth();
        document.getElementById('date-day').value = day;
    }
}

var INCOME_CATEGORY_HINTS = ['lương', 'thu nhập', 'thưởng', 'lãi', 'trợ cấp', 'bán hàng'];

function pickSmartCategoryForType(typeValue, currentCat) {
    if (!Array.isArray(categories) || !categories.length) return currentCat || '';
    var savedForType = safeStorageGet('last_category_' + typeValue);
    if (savedForType && categories.includes(savedForType)) return savedForType;

    if (typeValue === 'income') {
        var incMatch = categories.find(function(cat) {
            var low = String(cat).toLocaleLowerCase('vi');
            return INCOME_CATEGORY_HINTS.some(function(h) { return low.indexOf(h) !== -1; });
        });
        return incMatch || currentCat || categories[0];
    }
    var expMatch = categories.find(function(cat) {
        var low = String(cat).toLocaleLowerCase('vi');
        return !INCOME_CATEGORY_HINTS.some(function(h) { return low.indexOf(h) !== -1; });
    });
    return expMatch || currentCat || categories[0];
}

function syncTransactionTypeFields(prefix) {
    var isEdit = prefix === 'edit';
    var typeEl = document.getElementById(isEdit ? 'edit-type' : 'type');
    if (!typeEl) return;
    var typeVal = typeEl.value || 'expense';
    var isTransfer = typeVal === 'transfer';

    var toWalletGroup = document.getElementById(isEdit ? 'edit-to-wallet-group' : 'to-wallet-group');
    var toWalletSelect = document.getElementById(isEdit ? 'edit-to-wallet' : 'to-wallet');
    var catGroup = document.getElementById(isEdit ? 'edit-category-group' : 'add-category-group');
    var catSelectEl = document.getElementById(isEdit ? 'edit-category' : 'category');
    var walletLabel = document.getElementById(isEdit ? 'edit-wallet-label' : 'add-wallet-label');
    var fromWalletEl = document.getElementById(isEdit ? 'edit-wallet' : 'wallet');

    if (toWalletGroup) toWalletGroup.hidden = !isTransfer;
    if (toWalletSelect) {
        toWalletSelect.required = isTransfer;
        if (isTransfer && fromWalletEl && toWalletSelect.value === fromWalletEl.value) {
            var alt = wallets.find(function(w) { return w.id !== fromWalletEl.value; });
            if (alt) toWalletSelect.value = alt.id;
        }
    }
    if (catGroup) catGroup.hidden = isTransfer;
    if (catSelectEl) {
        if (isTransfer) {
            catSelectEl.required = false;
        } else if (!isEdit) {
            catSelectEl.required = true;
            var suggested = pickSmartCategoryForType(typeVal, catSelectEl.value);
            if (suggested && Array.from(catSelectEl.options).some(function(o) { return o.value === suggested; })) {
                catSelectEl.value = suggested;
            }
        }
    }
    if (walletLabel) {
        walletLabel.textContent = isTransfer ? 'Từ ví chuyển' : 'Ví chi tiêu';
    }
}

function syncSegmentToSelect(selectId) {
    var select = document.getElementById(selectId);
    var segment = document.querySelector('.type-segment[data-sync-select="' + selectId + '"]');
    if (!select || !segment) return;
    segment.querySelectorAll('.type-segment-btn').forEach(function(btn) {
        btn.classList.toggle('active', btn.getAttribute('data-value') === select.value);
    });
    syncTransactionTypeFields(selectId === 'edit-type' ? 'edit' : 'add');
}

function renderQuickAmountChips(containerId, currency) {
    var container = document.getElementById(containerId);
    if (!container) return;
    var presets = currency === 'VND'
        ? [
            { label: '+20k', add: 20000 },
            { label: '+50k', add: 50000 },
            { label: '+100k', add: 100000 },
            { label: '+500k', add: 500000 },
            { label: '×1000', mul: 1000 },
            { label: 'C', clear: true }
        ]
        : [
            { label: '+1k', add: 1000 },
            { label: '+5k', add: 5000 },
            { label: '+10k', add: 10000 },
            { label: '+50k', add: 50000 },
            { label: '×1000', mul: 1000 },
            { label: 'C', clear: true }
        ];
    container.replaceChildren();
    presets.forEach(function(item) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quick-amt-chip' + (item.clear ? ' is-clear' : '');
        btn.textContent = item.label;
        if (item.add) btn.dataset.amtAdd = String(item.add);
        if (item.mul) btn.dataset.amtMul = String(item.mul);
        if (item.clear) btn.dataset.amtClear = 'true';
        container.appendChild(btn);
    });
}

function updateAmountPreview(amountId, currencyId, previewId) {
    var input = document.getElementById(amountId);
    var currencyEl = document.getElementById(currencyId);
    var preview = document.getElementById(previewId);
    if (!input || !preview) return;
    var val = parseFloat(input.value);
    if (Number.isFinite(val) && val > 0 && typeof formatCurrency === 'function') {
        preview.textContent = '= ' + formatCurrency(val, currencyEl ? currencyEl.value : 'KRW');
    } else {
        preview.textContent = '';
    }
}

var descriptionLookupMap = new Map();

function refreshDescriptionSuggestions() {
    var datalist = document.getElementById('description-suggestions');
    if (!datalist || !Array.isArray(transactions)) return;
    descriptionLookupMap.clear();
    var counts = new Map();

    transactions.forEach(function(t) {
        var desc = String(t.description || '').trim();
        if (!desc || desc.length < 2) return;
        var key = desc.toLocaleLowerCase('vi');
        counts.set(key, { text: desc, count: (counts.has(key) ? counts.get(key).count : 0) + 1 });
        if (!descriptionLookupMap.has(key)) {
            descriptionLookupMap.set(key, {
                category: t.category || '',
                source: t.source || '',
                currency: t.currency || 'KRW'
            });
        }
    });

    var sorted = Array.from(counts.values())
        .sort(function(a, b) { return b.count - a.count; })
        .slice(0, 30);

    datalist.replaceChildren();
    sorted.forEach(function(entry) {
        var opt = document.createElement('option');
        opt.value = entry.text;
        datalist.appendChild(opt);
    });
}

function setupEnhancedFormControls() {
    // Segmented Chi tiêu / Thu nhập / Chuyển ví controls
    document.querySelectorAll('.type-segment').forEach(function(segment) {
        var selectId = segment.getAttribute('data-sync-select');
        segment.querySelectorAll('.type-segment-btn').forEach(function(btn) {
            btn.addEventListener('click', function() {
                var select = document.getElementById(selectId);
                if (!select) return;
                if (selectId === 'type' || selectId === 'edit-type') {
                    if (this.getAttribute('data-value') === 'transfer' && wallets.length < 2) {
                        if (typeof showAppToast === 'function') {
                            showAppToast('Cần có ít nhất 2 ví để chuyển tiền qua lại!', 'error');
                        }
                        return;
                    }
                }
                select.value = this.getAttribute('data-value');
                syncSegmentToSelect(selectId);
            });
        });
    });

    // Live formatted amount preview + currency-aware quick chips
    var addAmount = document.getElementById('amount');
    var addCurrency = document.getElementById('currency');
    if (addAmount) {
        addAmount.addEventListener('input', function() { updateAmountPreview('amount', 'currency', 'add-amount-preview'); });
    }
    if (addCurrency) {
        addCurrency.addEventListener('change', function() {
            renderQuickAmountChips('add-quick-chips', this.value);
            updateAmountPreview('amount', 'currency', 'add-amount-preview');
        });
        renderQuickAmountChips('add-quick-chips', addCurrency.value);
    }

    var editAmount = document.getElementById('edit-amount');
    var editCurrency = document.getElementById('edit-currency');
    if (editAmount) {
        editAmount.addEventListener('input', function() { updateAmountPreview('edit-amount', 'edit-currency', 'edit-amount-preview'); });
    }
    if (editCurrency) {
        editCurrency.addEventListener('change', function() {
            renderQuickAmountChips('edit-quick-chips', this.value);
            updateAmountPreview('edit-amount', 'edit-currency', 'edit-amount-preview');
        });
        renderQuickAmountChips('edit-quick-chips', editCurrency.value);
    }

    // Event delegation for quick amount chips in both Add & Edit modals
    ['add-quick-chips', 'edit-quick-chips'].forEach(function(containerId) {
        var chipContainer = document.getElementById(containerId);
        if (!chipContainer) return;
        chipContainer.addEventListener('click', function(e) {
            var chip = e.target && typeof e.target.closest === 'function' ? e.target.closest('.quick-amt-chip') : null;
            if (!chip) return;
            var amountId = chipContainer.getAttribute('data-target-amount');
            var currencyId = chipContainer.getAttribute('data-target-currency');
            var previewId = chipContainer.getAttribute('data-target-preview');
            var input = document.getElementById(amountId);
            if (!input || input.disabled) return;
            var isClear = (chip.dataset && chip.dataset.amtClear === 'true') || (typeof chip.getAttribute === 'function' && chip.getAttribute('data-amt-clear') === 'true');
            if (isClear) {
                input.value = '';
            } else {
                var current = parseFloat(input.value) || 0;
                var rawAdd = (chip.dataset && chip.dataset.amtAdd) || (typeof chip.getAttribute === 'function' && chip.getAttribute('data-amt-add'));
                var rawMul = (chip.dataset && chip.dataset.amtMul) || (typeof chip.getAttribute === 'function' && chip.getAttribute('data-amt-mul'));
                var addVal = parseFloat(rawAdd);
                var mulVal = parseFloat(rawMul);
                if (Number.isFinite(addVal)) {
                    input.value = current + addVal;
                } else if (Number.isFinite(mulVal) && current > 0) {
                    input.value = current * mulVal;
                }
            }
            updateAmountPreview(amountId, currencyId, previewId);
            if (!(typeof isTouchViewport === 'function' && isTouchViewport())) {
                input.focus({ preventScroll: true });
            }
        });
    });

    // Wallet change in Add modal remembers that wallet's preferred currency
    var addWalletSel = document.getElementById('wallet');
    if (addWalletSel) {
        addWalletSel.addEventListener('change', function() {
            applyRememberedWalletCurrency(this.value);
            syncTransactionTypeFields('add');
        });
    }
    var editWalletSel = document.getElementById('edit-wallet');
    if (editWalletSel) {
        editWalletSel.addEventListener('change', function() {
            syncTransactionTypeFields('edit');
        });
    }

    // Smart description auto-fill for Category & Source in Add modal
    var addDescInput = document.getElementById('description');
    if (addDescInput) {
        addDescInput.addEventListener('change', function() {
            var key = String(this.value || '').trim().toLocaleLowerCase('vi');
            var match = descriptionLookupMap.get(key);
            if (!match) return;
            if (match.category && categorySelect && categories.includes(match.category)) {
                categorySelect.value = match.category;
            }
            if (match.source && sourceSelect && sources.includes(match.source)) {
                sourceSelect.value = match.source;
            }
        });
    }

    // Quick emoji chips for wallet icon
    document.querySelectorAll('.emoji-chip').forEach(function(chip) {
        chip.addEventListener('click', function() {
            var targetId = this.getAttribute('data-emoji-target');
            var target = document.getElementById(targetId);
            if (target && !target.disabled) {
                target.value = this.getAttribute('data-emoji');
            }
        });
    });
}

function applyRememberedWalletCurrency(walletId) {
    var savedCur = safeStorageGet('wallet_currency_' + walletId);
    var curEl = document.getElementById('currency');
    if (curEl && (savedCur === 'KRW' || savedCur === 'VND')) {
        curEl.value = savedCur;
        renderQuickAmountChips('add-quick-chips', savedCur);
        updateAmountPreview('amount', 'currency', 'add-amount-preview');
    }
}

function setupEventListeners() {
    var addTxForm = document.getElementById('add-transaction-form');
    var addCatForm = document.getElementById('add-category-form');
    var addSrcForm = document.getElementById('add-source-form');
    var addMemberForm = document.getElementById('add-member-form');
    var addWalletForm = document.getElementById('add-wallet-form');
    var editWalletForm = document.getElementById('edit-wallet-form');
    var deleteWalletForm = document.getElementById('delete-wallet-form');
    var renameSettingForm = document.getElementById('rename-setting-form');
    var editTxForm = document.getElementById('edit-transaction-form');
    var quickBudgetForm = document.getElementById('quick-budget-form');
    var addRecurringForm = document.getElementById('add-recurring-form');

    if (addTxForm) addTxForm.addEventListener('submit', handleAddTransaction);
    if (addCatForm) addCatForm.addEventListener('submit', handleAddCategory);
    if (addSrcForm) addSrcForm.addEventListener('submit', handleAddSource);
    if (addMemberForm) addMemberForm.addEventListener('submit', function(e) { if (typeof handleAddMember === 'function') handleAddMember(e); });
    if (addWalletForm) addWalletForm.addEventListener('submit', handleAddWallet);
    if (editWalletForm) editWalletForm.addEventListener('submit', handleEditWallet);
    if (deleteWalletForm) deleteWalletForm.addEventListener('submit', function(e) { if (typeof handleConfirmDeleteWallet === 'function') handleConfirmDeleteWallet(e); });
    if (renameSettingForm) renameSettingForm.addEventListener('submit', function(e) { if (typeof handleRenameSettingSubmit === 'function') handleRenameSettingSubmit(e); });
    if (editTxForm) editTxForm.addEventListener('submit', handleEditTransaction);
    if (quickBudgetForm) quickBudgetForm.addEventListener('submit', function(e) { if (typeof handleSaveQuickBudget === 'function') handleSaveQuickBudget(e); });
    if (addRecurringForm) addRecurringForm.addEventListener('submit', function(e) { if (typeof handleAddRecurringTemplate === 'function') handleAddRecurringTemplate(e); });

    var toggleBudgetBtn = document.getElementById('toggle-quick-budget-btn');
    var cancelBudgetBtn = document.getElementById('cancel-quick-budget-btn');
    if (toggleBudgetBtn && quickBudgetForm) {
        toggleBudgetBtn.addEventListener('click', function() {
            var nextHidden = !quickBudgetForm.hidden;
            quickBudgetForm.hidden = nextHidden;
            if (!nextHidden) {
                var wBudget = budgets && budgets[currentWallet];
                var curSel = document.getElementById('quick-budget-currency');
                var amtInp = document.getElementById('quick-budget-amount');
                if (curSel) curSel.value = (wBudget && wBudget.currency) || safeStorageGet('wallet_currency_' + currentWallet) || 'KRW';
                if (amtInp) amtInp.value = (wBudget && wBudget.amount > 0) ? wBudget.amount : '';
            }
        });
    }
    if (cancelBudgetBtn && quickBudgetForm) {
        cancelBudgetBtn.addEventListener('click', function() { quickBudgetForm.hidden = true; });
    }

    var rescueOrphanBtn = document.getElementById('rescue-orphan-btn');
    if (rescueOrphanBtn) {
        rescueOrphanBtn.addEventListener('click', function() { if (typeof rescueOrphanTransactions === 'function') rescueOrphanTransactions(); });
    }

    var exportJsonBtn = document.getElementById('export-json-btn');
    var exportAllCsvBtn = document.getElementById('export-all-csv-btn');
    var importJsonBtn = document.getElementById('import-json-btn');
    var importJsonInput = document.getElementById('import-json-input');
    if (exportJsonBtn) exportJsonBtn.addEventListener('click', function() { if (typeof exportFullBackupJSON === 'function') exportFullBackupJSON(); });
    if (exportAllCsvBtn) exportAllCsvBtn.addEventListener('click', function() {
        if (typeof exportAllWalletsCSV === 'function') exportAllWalletsCSV();
    });
    if (importJsonBtn && importJsonInput) {
        importJsonBtn.addEventListener('click', function() { importJsonInput.click(); });
        importJsonInput.addEventListener('change', function(e) { if (typeof handleImportBackupJSON === 'function') handleImportBackupJSON(e); });
    }

    ['edit-wallet-modal', 'delete-wallet-modal', 'rename-setting-modal', 'edit-transaction-modal', 'add-transaction-modal'].forEach(function(modalId) {
        var modalEl = document.getElementById(modalId);
        if (modalEl) {
            modalEl.addEventListener('click', function(e) {
                if (e.target === this && typeof hideAppModal === 'function') hideAppModal(modalId);
            });
        }
    });
}

// === FAB BUTTON ===
function setupFabButton() {
    var fabBtn = document.getElementById('fab-add-transaction');
    if (!fabBtn) return;
    fabBtn.addEventListener('click', function() { openAddTransactionModal(); });
}

// === ADD TRANSACTION MODAL ===
function openAddTransactionModal(prefillDate, prefillType) {
    var wSelect = document.getElementById('wallet');
    if (wSelect && currentWallet) {
        wSelect.value = currentWallet;
    }
    applyRememberedWalletCurrency(currentWallet);

    var typeSelect = document.getElementById('type');
    if (typeSelect) {
        typeSelect.value = prefillType || 'expense';
    }
    if (typeof prefillDate === 'string' && prefillDate && typeof setSelectedDate === 'function') {
        setSelectedDate(prefillDate);
    } else if (selectedDate && typeof setSelectedDate === 'function') {
        setSelectedDate(selectedDate);
    }
    syncSegmentToSelect('type');
    updateAmountPreview('amount', 'currency', 'add-amount-preview');
    if (typeof showAppModal === 'function') showAppModal('add-transaction-modal');
    var amountInput = document.getElementById('amount');
    if (amountInput && !amountInput.disabled && !(typeof isTouchViewport === 'function' && isTouchViewport())) {
        amountInput.focus({ preventScroll: true });
    }
}

function closeAddTransactionModal() {
    if (typeof hideAppModal === 'function') hideAppModal('add-transaction-modal');
}

window.closeAddTransactionModal = closeAddTransactionModal;
window.openAddTransactionModal = openAddTransactionModal;

// --- 5. HÀM LẮNG NGHE DỮ LIỆU THỜI GIAN THỰC (INCREMENTAL DOCCHANGES) ---
var transactionsUnsubscribe = null;
var settingsUnsubscribe = null;

var _renderScheduled = false;
function scheduleRender() {
    if (_renderScheduled) return;
    _renderScheduled = true;
    var runner = function() {
        _renderScheduled = false;
        if (typeof refreshDescriptionSuggestions === 'function') refreshDescriptionSuggestions();
        if (typeof updateOrphanTransactionsBanner === 'function') updateOrphanTransactionsBanner();
        calculateSummary();
        renderCalendar();
        if (selectedDate) {
            renderTransactionsForDate(selectedDate);
        } else if (typeof renderRecentTransactions === 'function') {
            renderRecentTransactions();
        }
    };
    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(runner);
    } else {
        runner();
    }
}

function teardownRealtimeListeners() {
    if (transactionsUnsubscribe) transactionsUnsubscribe();
    if (settingsUnsubscribe) settingsUnsubscribe();
    transactionsUnsubscribe = null;
    settingsUnsubscribe = null;
}

function setupRealtimeListeners() {
    teardownRealtimeListeners();
    var token = getSessionToken();
    if (!token.uid) return;
    var userDoc = db.collection('users').doc(token.uid);
    var transactionsCol = userDoc.collection('transactions');
    var settingsDoc = userDoc.collection('settings').doc('appData');
    var creatingSettings = false;
    var txById = new Map();

    transactionsUnsubscribe = transactionsCol.onSnapshot(function(snapshot) {
        if (!isSessionCurrent(token)) return;
        if (typeof snapshot.docChanges === 'function') {
            snapshot.docChanges().forEach(function(change) {
                var doc = change.doc;
                if (!doc) return;
                if (change.type === 'removed') {
                    txById.delete(doc.id);
                } else {
                    var d = doc.data();
                    if (d.wallet === undefined || d.wallet === null) d.wallet = 'chung';
                    txById.set(doc.id, { ...d, id: doc.id });
                }
            });
            transactions = Array.from(txById.values());
        } else {
            transactions = [];
            snapshot.forEach(function(doc) {
                var data = doc.data();
                if (data.wallet === undefined || data.wallet === null) {
                    data.wallet = 'chung';
                }
                transactions.push({ ...data, id: doc.id });
            });
        }
        transactionsReady = true;
        if (settingsReady) dataLoadError = '';
        updateAppReadiness();
        scheduleRender();
    }, function(error) {
        if (!isSessionCurrent(token)) return;
        transactionsReady = false;
        dataLoadError = 'Không tải được giao dịch. Vui lòng kiểm tra kết nối/quyền truy cập và tải lại trang.';
        updateAppReadiness();
        console.error('Lỗi khi lắng nghe transactions:', error);
    });

    settingsUnsubscribe = settingsDoc.onSnapshot(function(docSnap) {
        if (!isSessionCurrent(token)) return;
        if (docSnap.exists) {
            var data = docSnap.data();
            categories = Array.isArray(data.categories) ? data.categories : [];
            sources = Array.isArray(data.sources) ? data.sources : [];
            members = Array.isArray(data.members) ? data.members : ["Chung", "Vợ", "Chồng"];
            wallets = Array.isArray(data.wallets) && data.wallets.length ? data.wallets : [
                { id: 'chung', icon: '🏠', name: 'Ví Chung' }
            ];
            budgets = (data.budgets && typeof data.budgets === 'object') ? data.budgets : {};
            recurringTemplates = Array.isArray(data.recurring) ? data.recurring : [];

            if (!wallets.some(function(wallet) { return wallet.id === currentWallet; })) {
                currentWallet = wallets.length ? wallets[0].id : '';
            }
            var previousCategory = categorySelect ? categorySelect.value : '';
            var previousSource = sourceSelect ? sourceSelect.value : '';
            var previousWallet = walletSelect ? walletSelect.value : '';
            var walletBeforeRender = currentWallet;
            updateSelectOptions();
            renderTags();
            renderWalletTabs();
            renderWalletSelect();
            if (typeof renderRecurringSettingsList === 'function') renderRecurringSettingsList();
            if (categorySelect && categories.includes(previousCategory)) categorySelect.value = previousCategory;
            if (sourceSelect && sources.includes(previousSource)) sourceSelect.value = previousSource;
            if (walletSelect && currentWallet === walletBeforeRender && wallets.some(function(wallet) { return wallet.id === previousWallet; })) {
                walletSelect.value = previousWallet;
            }
            settingsReady = true;
            if (transactionsReady) dataLoadError = '';
            updateAppReadiness();
            scheduleRender();
        } else {
            settingsReady = false;
            updateAppReadiness();
            if (creatingSettings) return;
            creatingSettings = true;
            db.runTransaction(async function(transaction) {
                var existing = await transaction.get(settingsDoc);
                if (!isSessionCurrent(token)) throw new Error('Session changed');
                if (!existing.exists) transaction.set(settingsDoc, getDefaultSettings());
            }).catch(function(error) {
                if (!isSessionCurrent(token)) return;
                dataLoadError = 'Không tạo được cài đặt tài khoản. Vui lòng kiểm tra kết nối/quyền truy cập và tải lại trang.';
                updateAppReadiness();
                console.error('Không tạo được cài đặt mặc định:', error);
            }).finally(function() {
                creatingSettings = false;
            });
        }
    }, function(error) {
        if (!isSessionCurrent(token)) return;
        settingsReady = false;
        dataLoadError = 'Không tải được cài đặt. Vui lòng kiểm tra kết nối/quyền truy cập và tải lại trang.';
        updateAppReadiness();
        console.error('Lỗi khi lắng nghe settings:', error);
    });
}


// --- 6. QUẢN LÝ VÍ ---

function renderWalletTabs() {
    if (pendingWalletSelection && isSessionCurrent(pendingWalletSelection.token) &&
        wallets.some(function(w) { return w.id === pendingWalletSelection.id; })) {
        currentWallet = pendingWalletSelection.id;
        pendingWalletSelection = null;
    }
    var focused = document.activeElement;
    var focusedItem = focused && typeof focused.closest === 'function' ? focused.closest('.wallet-item') : null;
    var focusId = focusedItem && focusedItem.dataset.wallet;
    var focusAction = focused && focused.dataset && focused.dataset.action;
    if (typeof cancelWalletDrag === 'function') cancelWalletDrag();
    walletTabsContainer.replaceChildren();
    wallets.forEach(function(wallet) {
        var item = document.createElement('div');
        item.className = 'wallet-item' + (wallet.id === currentWallet ? ' active' : '');
        item.dataset.wallet = wallet.id;
        item.setAttribute('role', 'listitem');

        var tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'wallet-tab' + (wallet.id === currentWallet ? ' active' : '');
        tab.setAttribute('data-wallet', wallet.id);
        tab.dataset.action = 'select';
        tab.setAttribute('aria-pressed', String(wallet.id === currentWallet));
        tab.textContent = wallet.icon + ' ' + wallet.name;
        tab.addEventListener('click', function() {
            selectWallet(wallet.id);
        });
        item.appendChild(tab);

        var handle = createWalletAction('wallet-drag-handle', '↔', 'Đổi vị trí ví ' + wallet.name, 'move');
        handle.setAttribute('aria-describedby', 'wallet-reorder-help');
        handle.addEventListener('pointerdown', function(event) { startWalletDrag(event, wallet.id); });
        handle.addEventListener('keydown', function(event) { handleWalletMoveKey(event, wallet.id); });
        item.appendChild(handle);

        var edit = createWalletAction('edit-wallet', '✎', 'Sửa ví ' + wallet.name, 'edit');
        edit.addEventListener('click', function() { openEditWalletModal(wallet.id); });
        item.appendChild(edit);

        var remove = createWalletAction('delete-wallet', '×', 'Xóa ví ' + wallet.name, 'delete');
        remove.addEventListener('click', function() { deleteWallet(wallet.id); });
        item.appendChild(remove);

        walletTabsContainer.appendChild(item);
    });
    updateCurrentWalletDisplay();
    if (focusId && focusAction) focusWalletAction(focusId, focusAction);
}

function renderWalletSelect() {
    if (walletSelect) {
        walletSelect.replaceChildren();
        wallets.forEach(function(wallet) {
            walletSelect.add(new Option(wallet.icon + ' ' + wallet.name, wallet.id));
        });
        walletSelect.value = currentWallet;
    }
    var toWalletSelect = document.getElementById('to-wallet');
    if (toWalletSelect) {
        var prevTo = toWalletSelect.value;
        toWalletSelect.replaceChildren();
        wallets.forEach(function(wallet) {
            toWalletSelect.add(new Option(wallet.icon + ' ' + wallet.name, wallet.id));
        });
        var fallbackTo = wallets.find(function(w) { return w.id !== currentWallet; });
        if (prevTo && wallets.some(function(w) { return w.id === prevTo; })) {
            toWalletSelect.value = prevTo;
        } else if (fallbackTo) {
            toWalletSelect.value = fallbackTo.id;
        }
    }
}

function selectWallet(walletId) {
    if (!wallets.some(function(wallet) { return wallet.id === walletId; })) return;
    currentWallet = walletId;

    document.querySelectorAll('.wallet-tab').forEach(function(tab) {
        var active = tab.getAttribute('data-wallet') === walletId;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll('.wallet-item').forEach(function(item) {
        item.classList.toggle('active', item.dataset.wallet === walletId);
    });

    if (walletSelect) walletSelect.value = walletId;
    updateCurrentWalletDisplay();
    var quickBudgetForm = document.getElementById('quick-budget-form');
    if (quickBudgetForm) quickBudgetForm.hidden = true;

    calculateSummary();
    renderCalendar();
    if (selectedDate) {
        renderTransactionsForDate(selectedDate);
    } else if (typeof renderRecentTransactions === 'function') {
        renderRecentTransactions();
    }
}

function updateCurrentWalletDisplay() {
    var wallet = wallets.find(function(w) { return w.id === currentWallet; });
    if (currentWalletNameEl) {
        currentWalletNameEl.textContent = wallet ? (wallet.icon + ' ' + wallet.name) : '---';
    }
}

function getWalletName(walletId) {
    var wallet = wallets.find(function(w) { return w.id === walletId; });
    return wallet ? (wallet.icon + ' ' + wallet.name) : walletId;
}

async function handleAddWallet(e) {
    e.preventDefault();
    var icon = document.getElementById('new-wallet-icon').value.trim() || '💰';
    var name = document.getElementById('new-wallet-name').value.trim();
    if (!name) return;
    if (!currentUser || !settingsReady) return;

    var id = getUserTransactionsCol().doc().id;
    var form = e.target;
    await runSettingsAction(form, function() {
        pendingWalletSelection = { id: id, token: getSessionToken() };
        return mutateSettings(function(data) {
            var latest = data.wallets || [];
            if (latest.some(function(w) { return w.name.toLocaleLowerCase() === name.toLocaleLowerCase(); })) {
                throw new Error('Tên ví này đã tồn tại.');
            }
            return { wallets: latest.concat({ id: id, icon: icon, name: name }) };
        });
    }, function() {
        form.reset();
        if (wallets.some(function(w) { return w.id === id; })) selectWallet(id);
    });
}

function getOrphanTransactions() {
    if (!Array.isArray(transactions) || !Array.isArray(wallets) || !wallets.length) return [];
    var validIds = new Set(wallets.map(function(w) { return w.id; }));
    return transactions.filter(function(t) { return !validIds.has(t.wallet); });
}

function updateOrphanTransactionsBanner() {
    var banner = document.getElementById('orphan-transactions-banner');
    var textEl = document.getElementById('orphan-transactions-text');
    if (!banner || !textEl) return;
    if (!settingsReady || !transactionsReady) {
        banner.hidden = true;
        return;
    }
    var orphans = getOrphanTransactions();
    if (!orphans.length) {
        banner.hidden = true;
        return;
    }
    banner.hidden = false;
    textEl.textContent = 'Phát hiện ' + orphans.length + ' giao dịch thuộc ví cũ đã xóa.';
}

async function rescueOrphanTransactions() {
    if (!currentWallet || typeof batchUpdateTransactionsField !== 'function') return;
    var validIds = new Set(wallets.map(function(w) { return w.id; }));
    var moved = await batchUpdateTransactionsField(
        function(tx) { return !validIds.has(tx.wallet); },
        function() { return { wallet: currentWallet }; }
    );
    if (moved > 0 && typeof showAppToast === 'function') {
        showAppToast('Đã khôi phục ' + moved + ' giao dịch về ' + getWalletName(currentWallet) + '.', 'success');
    }
}

function deleteWallet(walletId) {
    if (wallets.length <= 1) {
        if (typeof showAppToast === 'function') showAppToast('Phải có ít nhất 1 ví!', 'error');
        return;
    }
    var wallet = wallets.find(function(w) { return w.id === walletId; });
    if (!wallet) return;

    var modal = document.getElementById('delete-wallet-modal');
    if (!modal) return;

    var txCount = transactions.filter(function(t) {
        return t.wallet === walletId || (t.type === 'transfer' && t.toWallet === walletId);
    }).length;

    document.getElementById('delete-wallet-id').value = walletId;
    var descEl = document.getElementById('delete-wallet-desc');
    var optionsWrap = document.getElementById('delete-wallet-tx-options');
    var targetSelect = document.getElementById('delete-wallet-target');

    if (targetSelect) {
        targetSelect.replaceChildren();
        wallets.filter(function(w) { return w.id !== walletId; }).forEach(function(w) {
            targetSelect.add(new Option(w.icon + ' ' + w.name, w.id));
        });
    }

    if (txCount > 0) {
        if (descEl) {
            descEl.textContent = 'Ví "' + wallet.icon + ' ' + wallet.name + '" đang có ' + txCount + ' giao dịch. Vui lòng chọn cách xử lý dữ liệu trước khi xóa:';
        }
        if (optionsWrap) optionsWrap.hidden = false;
        var moveRadio = modal.querySelector('input[name="delete-wallet-mode"][value="move"]');
        if (moveRadio) moveRadio.checked = true;
    } else {
        if (descEl) {
            descEl.textContent = 'Bạn có chắc muốn xóa ví "' + wallet.icon + ' ' + wallet.name + '"? (Ví này chưa có giao dịch nào)';
        }
        if (optionsWrap) optionsWrap.hidden = true;
    }

    showAppModal('delete-wallet-modal');
}

function closeDeleteWalletModal() {
    hideAppModal('delete-wallet-modal');
}

window.closeDeleteWalletModal = closeDeleteWalletModal;

async function handleConfirmDeleteWallet(e) {
    e.preventDefault();
    var walletId = document.getElementById('delete-wallet-id').value;
    if (!walletId || wallets.length <= 1) return;

    var optionsWrap = document.getElementById('delete-wallet-tx-options');
    var hasTxOptions = optionsWrap && !optionsWrap.hidden;
    var modeInput = document.querySelector('input[name="delete-wallet-mode"]:checked');
    var mode = modeInput ? modeInput.value : 'move';
    var targetWalletId = document.getElementById('delete-wallet-target')
        ? document.getElementById('delete-wallet-target').value
        : '';

    await runSettingsAction(e.target, async function() {
        if (hasTxOptions && typeof batchUpdateTransactionsField === 'function') {
            if (mode === 'move' && targetWalletId) {
                await batchUpdateTransactionsField(
                    function(tx) { return tx.wallet === walletId || (tx.type === 'transfer' && tx.toWallet === walletId); },
                    function(tx) {
                        var nextFrom = tx.wallet === walletId ? targetWalletId : tx.wallet;
                        var nextTo = (tx.type === 'transfer' && tx.toWallet === walletId) ? targetWalletId : tx.toWallet;
                        // If a transfer becomes self-to-self after merging wallets, remove redundant internal transfer
                        if (tx.type === 'transfer' && nextFrom === nextTo) return null;
                        var patch = { wallet: nextFrom };
                        if (tx.type === 'transfer') patch.toWallet = nextTo;
                        return patch;
                    }
                );
            } else if (mode === 'purge') {
                await batchUpdateTransactionsField(
                    function(tx) { return tx.wallet === walletId || (tx.type === 'transfer' && tx.toWallet === walletId); },
                    function() { return null; }
                );
            }
        }

        await mutateSettings(function(data) {
            var latest = data.wallets || [];
            if (latest.length <= 1) throw new Error('Phải có ít nhất 1 ví.');
            var nextBudgets = Object.assign({}, data.budgets || {});
            delete nextBudgets[walletId];
            return {
                wallets: latest.filter(function(w) { return w.id !== walletId; }),
                budgets: nextBudgets
            };
        });
    }, function() {
        closeDeleteWalletModal();
        if (typeof showAppToast === 'function') showAppToast('Đã xóa ví thành công.', 'success');
    });
}

function openEditWalletModal(walletId) {
    var wallet = wallets.find(function(w) { return w.id === walletId; });
    if (!wallet) return;
    document.getElementById('edit-wallet-id').value = walletId;
    document.getElementById('edit-wallet-icon').value = wallet.icon;
    document.getElementById('edit-wallet-name').value = wallet.name;
    showAppModal('edit-wallet-modal');
}

function closeEditWalletModal() {
    hideAppModal('edit-wallet-modal');
}

async function handleEditWallet(e) {
    e.preventDefault();
    var walletId = document.getElementById('edit-wallet-id').value;
    var newIcon = document.getElementById('edit-wallet-icon').value.trim() || '💰';
    var newName = document.getElementById('edit-wallet-name').value.trim();
    if (!newName) return;

    await runSettingsAction(e.target, function() {
        return mutateSettings(function(data) {
            var latest = data.wallets || [];
            if (!latest.some(function(w) { return w.id === walletId; })) {
                throw new Error('Ví này đã bị xóa trên thiết bị khác.');
            }
            if (latest.some(function(w) { return w.id !== walletId && w.name.toLocaleLowerCase() === newName.toLocaleLowerCase(); })) {
                throw new Error('Tên ví này đã tồn tại.');
            }
            return {
                wallets: latest.map(function(w) {
                    return w.id === walletId ? Object.assign({}, w, { icon: newIcon, name: newName }) : w;
                })
            };
        });
    }, closeEditWalletModal);
}


// --- 7. TÍNH TOÁN & HIỂN THỊ CHUNG ---

function getSafeMembers() {
    return (typeof members !== 'undefined' && Array.isArray(members)) ? members : [];
}

function getSafeBudgets() {
    return (typeof budgets !== 'undefined' && budgets && typeof budgets === 'object') ? budgets : {};
}

function getSafeRecurring() {
    return (typeof recurringTemplates !== 'undefined' && Array.isArray(recurringTemplates)) ? recurringTemplates : [];
}

function getWalletDisplayNameSafe(walletId) {
    if (Array.isArray(wallets)) {
        var found = wallets.find(function(w) { return w.id === walletId; });
        if (found) return (found.icon ? found.icon + ' ' : '') + found.name;
    }
    return walletId || 'Ví khác';
}

// Cached Intl.NumberFormat instances (avoids creating thousands of objects per render!)
var CURRENCY_FORMATTERS = {
    KRW: new Intl.NumberFormat('ko-KR', { style: 'currency', currency: 'KRW', maximumFractionDigits: 0 }),
    VND: new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })
};

function formatCurrency(amount, currency) {
    currency = currency === 'VND' ? 'VND' : 'KRW';
    var num = Number(amount) || 0;
    return CURRENCY_FORMATTERS[currency].format(num);
}

// Compact readable numbers for tight calendar cells (e.g., ₩50k, ₩1.2M, 500k₫)
function formatCompactCurrency(amount, currency) {
    currency = currency === 'VND' ? 'VND' : 'KRW';
    var abs = Math.abs(Number(amount) || 0);
    var symbol = currency === 'VND' ? '₫' : '₩';
    var text;
    if (abs >= 1000000000) {
        text = (abs / 1000000000).toFixed(1).replace(/\.0$/, '') + 'B';
    } else if (abs >= 100000000) {
        text = Math.floor(abs / 1000000) + 'M';
    } else if (abs >= 1000000) {
        text = (abs / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
    } else if (abs >= 10000) {
        text = Math.round(abs / 1000) + 'k';
    } else if (abs >= 1000) {
        text = (abs / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    } else {
        text = String(Math.round(abs));
    }
    return currency === 'VND' ? (text + symbol) : (symbol + text);
}

// Approximate weight in KRW ONLY for sorting mixed-currency rows (never used for summing!)
function approximateKrwRank(krwAmount, vndAmount) {
    return (Number(krwAmount) || 0) + ((Number(vndAmount) || 0) / 18);
}

// Group financial sums accurately by currency — handles transfers without inflating income/expense
function aggregateByCurrency(items, contextWalletId) {
    var activeWallet = contextWalletId !== undefined ? contextWalletId : currentWallet;
    var map = {};
    (items || []).forEach(function(t) {
        var cur = t.currency === 'VND' ? 'VND' : 'KRW';
        if (!map[cur]) map[cur] = { income: 0, expense: 0, transferIn: 0, transferOut: 0, net: 0 };
        var amt = Number(t.amount) || 0;
        if (t.type === 'income') {
            map[cur].income += amt;
        } else if (t.type === 'expense') {
            map[cur].expense += amt;
        } else if (t.type === 'transfer' && activeWallet) {
            if (t.wallet === activeWallet && t.toWallet !== activeWallet) {
                map[cur].transferOut += amt;
            } else if (t.toWallet === activeWallet && t.wallet !== activeWallet) {
                map[cur].transferIn += amt;
            }
        }
        map[cur].net = map[cur].income - map[cur].expense + map[cur].transferIn - map[cur].transferOut;
    });
    var currencies = ['KRW', 'VND'].filter(function(c) { return Boolean(map[c]); });
    if (!currencies.length) {
        map.KRW = { income: 0, expense: 0, transferIn: 0, transferOut: 0, net: 0 };
        currencies = ['KRW'];
    }
    return { map: map, currencies: currencies };
}

function formatAggregatedLine(agg, field) {
    return agg.currencies.map(function(cur) {
        return formatCurrency(agg.map[cur][field], cur);
    }).join(' · ');
}

function renderAggregatedKpi(element, agg, field) {
    if (!element) return;
    element.replaceChildren();
    var primaryCur = agg.currencies[0];
    element.textContent = formatCurrency(agg.map[primaryCur][field], primaryCur);
    if (agg.currencies.length > 1) {
        var secondary = document.createElement('span');
        secondary.className = 'kpi-currency-secondary';
        secondary.textContent = agg.currencies.slice(1).map(function(cur) {
            return formatCurrency(agg.map[cur][field], cur);
        }).join(' · ');
        element.appendChild(secondary);
    }
}

function localDateString(date) {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}

function parseLocalDate(dateStr) {
    var parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
    if (!parts) return null;
    var date = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
    return localDateString(date) === dateStr ? date : null;
}

function ensureDateYearOption(select, year) {
    if (!select || !select.options) return;
    if (!Array.from(select.options).some(function(option) { return Number(option.value) === year; })) {
        select.add(new Option(String(year), String(year)));
    }
}

function getTransactionTimestamp(t) {
    if (!t || !t.createdAt) return 0;
    if (typeof t.createdAt.toMillis === 'function') return t.createdAt.toMillis();
    if (typeof t.createdAt.seconds === 'number') return t.createdAt.seconds * 1000;
    if (typeof t.createdAt === 'number') return t.createdAt;
    return 0;
}

function getFilteredTransactions() {
    return transactions.filter(function(t) {
        if (t.wallet === currentWallet) return true;
        if (t.type === 'transfer' && t.toWallet === currentWallet) return true;
        return false;
    });
}

function showAppToast(message, variant, actionLabel, onAction) {
    var container = document.getElementById('app-toast-container');
    if (!container || typeof document.createElement !== 'function') return;
    var toast = document.createElement('div');
    toast.className = 'app-toast' + (variant ? ' is-' + variant : '');
    toast.setAttribute('role', 'status');

    var textSpan = document.createElement('span');
    textSpan.textContent = message;
    toast.appendChild(textSpan);

    var closed = false;
    function dismissToast() {
        if (closed) return;
        closed = true;
        toast.classList.remove('show');
        setTimeout(function() { if (toast.parentNode) toast.remove(); }, 250);
    }

    if (actionLabel && typeof onAction === 'function') {
        var actionBtn = document.createElement('button');
        actionBtn.type = 'button';
        actionBtn.className = 'app-toast-action';
        actionBtn.textContent = actionLabel;
        actionBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            onAction();
            dismissToast();
        });
        toast.appendChild(actionBtn);
    }

    toast.addEventListener('click', dismissToast);
    container.appendChild(toast);
    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(function() { toast.classList.add('show'); });
    } else {
        toast.classList.add('show');
    }
    setTimeout(dismissToast, actionLabel ? 5500 : 3200);
}

function calculateSummary() {
    var filteredTransactions = getFilteredTransactions();
    var allAgg = aggregateByCurrency(filteredTransactions, currentWallet);

    renderAggregatedKpi(totalIncomeSummary, allAgg, 'income');
    renderAggregatedKpi(totalExpenseSummary, allAgg, 'expense');
    renderAggregatedKpi(netBalanceSummary, allAgg, 'net');

    var primaryNet = allAgg.map[allAgg.currencies[0]].net;
    if (netBalanceCard) {
        netBalanceCard.classList.toggle('negative', primaryNet < 0);
    }

    updateMonthlySummaryBadges(filteredTransactions);

    if (typeof renderReports === 'function') {
        var reportsPanel = document.getElementById('view-reports');
        var isVisible = !reportsPanel || !reportsPanel.hidden;
        if (isVisible) {
            if (typeof reportsDirty !== 'undefined') reportsDirty = false;
            renderReports();
        } else if (typeof reportsDirty !== 'undefined') {
            reportsDirty = true;
        }
    }
}

function renderMonthlyBudgetProgress(monthItems, monthLabel) {
    var card = document.getElementById('monthly-budget-card');
    var titleEl = document.getElementById('budget-card-title');
    var detailEl = document.getElementById('budget-card-detail');
    var progressWrap = document.getElementById('budget-progress-wrap');
    var progressFill = document.getElementById('budget-progress-fill');
    var toggleBtn = document.getElementById('toggle-quick-budget-btn');
    if (!card || !detailEl) return;

    var allBudgets = getSafeBudgets();
    var wBudget = currentWallet ? allBudgets[currentWallet] : null;
    if (titleEl) titleEl.textContent = '🎯 Hạn mức chi tiêu ' + monthLabel;

    if (!wBudget || !(Number(wBudget.amount) > 0)) {
        detailEl.textContent = 'Chưa đặt hạn mức cho ví đang chọn';
        detailEl.className = 'budget-detail';
        if (progressWrap) progressWrap.hidden = true;
        if (toggleBtn) toggleBtn.textContent = 'Đặt hạn mức';
        return;
    }

    var bCur = wBudget.currency === 'VND' ? 'VND' : 'KRW';
    var limit = Number(wBudget.amount);
    var spent = 0;
    (monthItems || []).forEach(function(t) {
        var tCur = t.currency === 'VND' ? 'VND' : 'KRW';
        if (t.type === 'expense' && tCur === bCur) {
            spent += Number(t.amount) || 0;
        }
    });

    var pct = limit > 0 ? (spent / limit) * 100 : 0;
    var clampedPct = Math.min(100, Math.max(0, pct));
    var isOver = spent > limit;
    var isWarn = !isOver && pct >= 80;

    if (toggleBtn) toggleBtn.textContent = 'Sửa hạn mức';
    if (progressWrap) progressWrap.hidden = false;
    if (progressFill) {
        progressFill.style.width = clampedPct.toFixed(1) + '%';
        progressFill.className = 'budget-progress-fill' + (isOver ? ' is-over' : isWarn ? ' is-warning' : '');
    }

    var remainText = isOver
        ? ('Vượt hạn mức ' + formatCurrency(spent - limit, bCur) + '!')
        : ('Còn lại ' + formatCurrency(limit - spent, bCur));
    detailEl.textContent = 'Đã chi ' + formatCurrency(spent, bCur) + ' / ' + formatCurrency(limit, bCur) + ' (' + pct.toFixed(0) + '%) · ' + remainText;
    detailEl.className = 'budget-detail' + (isOver ? ' is-over' : isWarn ? ' is-warning' : '');
}

async function handleSaveQuickBudget(e) {
    e.preventDefault();
    if (!currentWallet || typeof runSettingsAction !== 'function' || typeof mutateSettings !== 'function') return;
    var curEl = document.getElementById('quick-budget-currency');
    var amtEl = document.getElementById('quick-budget-amount');
    var cur = curEl && curEl.value === 'VND' ? 'VND' : 'KRW';
    var amt = amtEl && amtEl.value !== '' ? parseFloat(amtEl.value) : 0;
    var targetWallet = currentWallet;

    await runSettingsAction(e.target, function() {
        return mutateSettings(function(data) {
            var nextBudgets = Object.assign({}, data.budgets || {});
            if (!Number.isFinite(amt) || amt <= 0) {
                delete nextBudgets[targetWallet];
            } else {
                nextBudgets[targetWallet] = { amount: Math.round(amt), currency: cur };
            }
            return { budgets: nextBudgets };
        });
    }, function() {
        e.target.hidden = true;
        showAppToast(amt > 0 ? 'Đã lưu hạn mức ngân sách tháng.' : 'Đã tắt hạn mức ngân sách ví này.', 'success');
    });
}

function renderRecurringDueBar(monthPrefix, monthLabel, monthItems) {
    var bar = document.getElementById('recurring-due-bar');
    var titleEl = document.getElementById('recurring-due-title');
    var chipsContainer = document.getElementById('recurring-due-chips');
    if (!bar || !chipsContainer) return;

    var templates = getSafeRecurring();
    if (!templates.length || !currentWallet) {
        bar.hidden = true;
        return;
    }

    var unlogged = templates.filter(function(tpl) {
        if (tpl.wallet && tpl.wallet !== currentWallet) return false;
        return !(monthItems || []).some(function(tx) {
            if (tx.recurringId && tx.recurringId === tpl.id) return true;
            return tx.type === tpl.type
                && String(tx.description || '').trim().toLocaleLowerCase('vi') === String(tpl.description || '').trim().toLocaleLowerCase('vi')
                && Number(tx.amount) === Number(tpl.amount);
        });
    });

    if (!unlogged.length) {
        bar.hidden = true;
        return;
    }

    bar.hidden = false;
    if (titleEl) titleEl.textContent = '⚡ Khoản định kỳ chưa ghi ' + monthLabel + ' (chạm để ghi nhanh):';
    chipsContainer.replaceChildren();
    unlogged.forEach(function(tpl) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'recurring-due-chip';
        var sign = tpl.type === 'income' ? '+' : '-';
        btn.textContent = (tpl.type === 'income' ? '↗ ' : '↘ ') + tpl.description + ' · ' + sign + formatCompactCurrency(tpl.amount, tpl.currency);
        btn.title = 'Ghi khoản "' + tpl.description + '" vào ' + monthLabel;
        btn.addEventListener('click', function() {
            logRecurringTemplateNow(tpl, monthPrefix);
        });
        chipsContainer.appendChild(btn);
    });
}

function updateMonthlySummaryBadges(walletTransactions) {
    var year = currentMonth.getFullYear();
    var month = currentMonth.getMonth();
    var monthPrefix = year + '-' + String(month + 1).padStart(2, '0');
    var monthLabel = 'Tháng ' + (month + 1);

    var monthItems = (walletTransactions || getFilteredTransactions()).filter(function(t) {
        return typeof t.date === 'string' && t.date.slice(0, 7) === monthPrefix;
    });
    var monthAgg = aggregateByCurrency(monthItems, currentWallet);

    var incBadge = document.getElementById('month-income-badge');
    var expBadge = document.getElementById('month-expense-badge');
    var netBadge = document.getElementById('month-net-badge');
    if (incBadge) incBadge.textContent = monthLabel + ': ' + formatAggregatedLine(monthAgg, 'income');
    if (expBadge) expBadge.textContent = monthLabel + ': ' + formatAggregatedLine(monthAgg, 'expense');
    if (netBadge) netBadge.textContent = monthLabel + ': ' + formatAggregatedLine(monthAgg, 'net');

    var strip = document.getElementById('calendar-month-summary');
    if (strip) {
        strip.replaceChildren();
        var items = [
            { cls: 'income', label: 'Thu ' + monthLabel + ':', value: formatAggregatedLine(monthAgg, 'income') },
            { cls: 'expense', label: 'Chi ' + monthLabel + ':', value: formatAggregatedLine(monthAgg, 'expense') },
            { cls: 'net' + (monthAgg.map[monthAgg.currencies[0]].net < 0 ? ' negative' : ''), label: 'Còn lại:', value: formatAggregatedLine(monthAgg, 'net') }
        ];
        items.forEach(function(item) {
            var span = document.createElement('span');
            span.className = 'month-strip-item ' + item.cls;
            var lbl = document.createElement('span');
            lbl.textContent = item.label;
            var val = document.createElement('strong');
            val.textContent = item.value;
            span.appendChild(lbl);
            span.appendChild(val);
            strip.appendChild(span);
        });
    }

    renderMonthlyBudgetProgress(monthItems, monthLabel);
    renderRecurringDueBar(monthPrefix, monthLabel, monthItems);
}

// --- 10. LOGIC LỊCH SỬ GIAO DỊCH THEO NGÀY & GẦN ĐÂY ---

function renderRecentTransactions() {
    var list = document.getElementById('transaction-list');
    var summaryEl = document.getElementById('selected-date-summary');
    var titleEl = document.getElementById('selected-date-text');
    var hintEl = document.getElementById('selected-date-hint');
    var closeBtn = document.getElementById('close-date-detail');
    var recentFooter = document.getElementById('recent-view-all-row');
    if (!list) return;

    if (titleEl) titleEl.textContent = 'Giao dịch gần đây';
    if (hintEl) hintEl.textContent = 'Chọn một ngày trên lịch để xem chi tiết ngày đó';
    if (closeBtn) closeBtn.hidden = true;
    if (recentFooter) recentFooter.hidden = false;
    if (summaryEl) summaryEl.replaceChildren();

    var walletTx = getFilteredTransactions().slice().sort(function(a, b) {
        return String(b.date || '').localeCompare(String(a.date || ''))
            || (getTransactionTimestamp(b) - getTransactionTimestamp(a))
            || String(b.id || '').localeCompare(String(a.id || ''));
    });

    list.replaceChildren();
    if (!walletTx.length) {
        var emptyState = document.createElement('div');
        emptyState.className = 'empty-state';
        var icon = document.createElement('div');
        icon.className = 'empty-icon';
        icon.textContent = '📭';
        var p = document.createElement('p');
        p.textContent = 'Chưa có giao dịch nào trong ví này. Bấm "+ Thêm" để bắt đầu!';
        emptyState.appendChild(icon);
        emptyState.appendChild(p);
        list.appendChild(emptyState);
        return;
    }

    walletTx.slice(0, 10).forEach(function(t) {
        list.appendChild(createTransactionCard(t, true));
    });
}

function updateCalendarSelectionVisual(prevDate, nextDate) {
    if (!calendarGrid || typeof calendarGrid.querySelector !== 'function') return false;
    if (prevDate) {
        var prevBtn = calendarGrid.querySelector('button.calendar-day[data-date="' + prevDate + '"]');
        if (prevBtn) {
            prevBtn.classList.remove('selected');
            prevBtn.setAttribute('aria-pressed', 'false');
        }
    }
    if (nextDate) {
        var nextBtn = calendarGrid.querySelector('button.calendar-day[data-date="' + nextDate + '"]');
        if (nextBtn) {
            nextBtn.classList.add('selected');
            nextBtn.setAttribute('aria-pressed', 'true');
        }
    }
    return true;
}

function selectDateForHistory(dateStr) {
    var dateObj = parseLocalDate(dateStr);
    if (!dateObj) return;
    var previousDate = selectedDate;
    selectedDate = dateStr;

    var dayNames = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    var titleEl = document.getElementById('selected-date-text');
    var hintEl = document.getElementById('selected-date-hint');
    var closeBtn = document.getElementById('close-date-detail');
    var recentFooter = document.getElementById('recent-view-all-row');

    if (titleEl) {
        titleEl.textContent = dayNames[dateObj.getDay()] + ', ' + dateObj.getDate() + '/' + (dateObj.getMonth() + 1) + '/' + dateObj.getFullYear();
    }
    if (hintEl) hintEl.textContent = 'Chi tiết giao dịch trong ngày đã chọn';
    if (closeBtn) closeBtn.hidden = false;
    if (recentFooter) recentFooter.hidden = true;

    var detailSection = document.getElementById('transaction-detail-section');
    if (detailSection) detailSection.style.display = '';

    setSelectedDate(dateStr);

    if (!updateCalendarSelectionVisual(previousDate, dateStr)) {
        renderCalendar();
    }
    renderTransactionsForDate(dateStr);

    if (detailSection && typeof window !== 'undefined' && window.innerWidth < 960 && typeof detailSection.getBoundingClientRect === 'function') {
        var rect = detailSection.getBoundingClientRect();
        if (rect.top > window.innerHeight - 120) {
            detailSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }
}

function renderTransactionsForDate(dateStr) {
    var list = document.getElementById('transaction-list');
    var summaryEl = document.getElementById('selected-date-summary');
    if (!list) return;

    var dayTransactions = getFilteredTransactions().filter(function(t) {
        return t.date === dateStr;
    });

    dayTransactions.sort(function(a, b) {
        return (getTransactionTimestamp(b) - getTransactionTimestamp(a))
            || String(b.id || '').localeCompare(String(a.id || ''));
    });

    if (summaryEl) {
        summaryEl.replaceChildren();
        if (dayTransactions.length > 0) {
            var agg = aggregateByCurrency(dayTransactions, currentWallet);
            agg.currencies.forEach(function(cur) {
                var data = agg.map[cur];
                if (data.income > 0) {
                    var incomeSpan = document.createElement('span');
                    incomeSpan.className = 'summary-item income';
                    incomeSpan.textContent = 'Thu: ' + formatCurrency(data.income, cur);
                    summaryEl.appendChild(incomeSpan);
                }
                if (data.expense > 0) {
                    var expenseSpan = document.createElement('span');
                    expenseSpan.className = 'summary-item expense';
                    expenseSpan.textContent = 'Chi: ' + formatCurrency(data.expense, cur);
                    summaryEl.appendChild(expenseSpan);
                }
            });
            var countSpan = document.createElement('span');
            countSpan.className = 'summary-item';
            countSpan.textContent = dayTransactions.length + ' giao dịch';
            summaryEl.appendChild(countSpan);
        }
    }

    list.replaceChildren();
    if (dayTransactions.length === 0) {
        var emptyState = document.createElement('div');
        emptyState.className = 'empty-state';
        var icon = document.createElement('div');
        icon.className = 'empty-icon';
        icon.textContent = '📭';
        var p = document.createElement('p');
        p.textContent = 'Không có giao dịch nào trong ngày này.';
        emptyState.appendChild(icon);
        emptyState.appendChild(p);
        list.appendChild(emptyState);
        return;
    }

    dayTransactions.forEach(function(t) {
        list.appendChild(createTransactionCard(t, false));
    });
}

function createTransactionCard(transaction, includeDate) {
    var session = getSessionToken();
    var isTransfer = transaction.type === 'transfer';
    var cardTypeClass = isTransfer ? 'transfer' : (transaction.type === 'income' ? 'income' : 'expense');

    var card = document.createElement('div');
    card.className = 'transaction-card ' + cardTypeClass;

    var icon = document.createElement('div');
    icon.className = 'transaction-icon';
    icon.textContent = isTransfer ? '⇄' : (transaction.type === 'income' ? '↗' : '↘');
    icon.setAttribute('aria-hidden', 'true');
    card.appendChild(icon);

    var details = document.createElement('div');
    details.className = 'transaction-details';
    var description = document.createElement('div');
    description.className = 'transaction-description';
    description.textContent = transaction.description || (isTransfer ? 'Chuyển tiền giữa ví' : 'Không có mô tả');
    details.appendChild(description);

    var meta = document.createElement('div');
    meta.className = 'transaction-meta';
    var metadata = [];
    if (includeDate) metadata.push({ text: transaction.date });
    if (isTransfer) {
        metadata.push({ text: getWalletDisplayNameSafe(transaction.wallet) + ' → ' + getWalletDisplayNameSafe(transaction.toWallet) });
        if (transaction.source) metadata.push({ text: transaction.source });
    } else {
        metadata.push({ text: transaction.category });
        metadata.push({ text: transaction.source });
    }
    if (transaction.member) {
        metadata.push({ text: '👤 ' + transaction.member, cls: 'member-badge' });
    }

    metadata.forEach(function(entry) {
        var span = document.createElement('span');
        if (entry.cls) span.className = entry.cls;
        span.textContent = entry.text || 'Chưa phân loại';
        meta.appendChild(span);
    });
    details.appendChild(meta);
    card.appendChild(details);

    var amount = document.createElement('div');
    amount.className = 'transaction-amount';
    var prefix;
    if (isTransfer) {
        if (transaction.toWallet === currentWallet && transaction.wallet !== currentWallet) prefix = '+';
        else if (transaction.wallet === currentWallet && transaction.toWallet !== currentWallet) prefix = '-';
        else prefix = '⇄ ';
    } else {
        prefix = transaction.type === 'income' ? '+' : '-';
    }
    amount.textContent = prefix + formatCurrency(transaction.amount, transaction.currency);
    card.appendChild(amount);

    var actions = document.createElement('div');
    actions.className = 'transaction-actions';

    var editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'edit-btn';
    editButton.dataset.transactionId = transaction.id;
    editButton.textContent = 'Sửa';
    editButton.setAttribute('aria-label', 'Sửa giao dịch ' + (transaction.description || transaction.date));
    editButton.addEventListener('click', function() {
        if (isSessionCurrent(session)) openEditTransactionModal(transaction.id);
    });
    actions.appendChild(editButton);

    var deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'delete-btn';
    deleteButton.textContent = 'Xóa';
    deleteButton.setAttribute('aria-label', 'Xóa giao dịch ' + (transaction.description || transaction.date));
    deleteButton.addEventListener('click', function() {
        if (!isSessionCurrent(session) || deleteButton.disabled || !settingsReady || !transactionsReady) return;
        var collection = getUserTransactionsCol();
        if (!collection) return;
        deleteButton.disabled = true;

        // Snapshot payload for 1-tap Undo!
        var backupPayload = Object.assign({}, transaction);
        var deletedId = backupPayload.id;
        delete backupPayload.id;
        delete backupPayload._searchRaw;
        delete backupPayload._searchNorm;

        var deleteOp = collection.doc(deletedId).delete();
        var wrapped = typeof awaitWithOfflineQueue === 'function' ? awaitWithOfflineQueue(deleteOp) : deleteOp;
        wrapped.then(function() {
            if (!isSessionCurrent(session)) return;
            showAppToast('Đã xóa giao dịch.', 'success', 'Hoàn tác', function() {
                if (!isSessionCurrent(session)) return;
                var restoreCol = getUserTransactionsCol();
                if (!restoreCol) return;
                var setOp = restoreCol.doc(deletedId).set(backupPayload);
                var wrappedRestore = typeof awaitWithOfflineQueue === 'function' ? awaitWithOfflineQueue(setOp) : setOp;
                wrappedRestore.then(function() {
                    if (isSessionCurrent(session)) showAppToast('Đã khôi phục giao dịch!', 'success');
                });
            });
        }).catch(function(error) {
            if (!isSessionCurrent(session)) return;
            deleteButton.disabled = false;
            console.error('Lỗi khi xóa giao dịch:', error);
            showAppToast('Không thể xóa giao dịch. Vui lòng thử lại.', 'error');
        });
    });
    actions.appendChild(deleteButton);
    card.appendChild(actions);
    return card;
}

// --- MODAL CHỈNH SỬA GIAO DỊCH ---

var transactionSaveState = { add: null, edit: null };
var editTransactionSession = null;

function setTransactionFormBusy(form, busy) {
    if (busy) {
        form.dataset.saving = 'true';
        form.setAttribute('aria-busy', 'true');
    } else {
        delete form.dataset.saving;
        form.removeAttribute('aria-busy');
    }
    Array.from(form.elements).forEach(function(control) { control.disabled = busy; });
    if (!busy && typeof updateAppReadiness === 'function') updateAppReadiness();
}

function setTransactionStatus(id, message, isError) {
    var status = document.getElementById(id);
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('error', !!isError);
}

function resetTransactionUiState() {
    transactionSaveState.add = null;
    transactionSaveState.edit = null;
    editTransactionSession = null;
    ['add-transaction-form', 'edit-transaction-form'].forEach(function(id) {
        var form = document.getElementById(id);
        if (form) setTransactionFormBusy(form, false);
    });
    setTransactionStatus('transaction-save-status', '', false);
    setTransactionStatus('edit-transaction-status', '', false);
}

function initEditDatePicker() {
    var yearSelect = document.getElementById('edit-date-year');
    var currentYear = new Date().getFullYear();
    yearSelect.replaceChildren();
    for (var y = currentYear - 5; y <= currentYear + 2; y++) {
        var option = document.createElement('option');
        option.value = y;
        option.textContent = y;
        yearSelect.appendChild(option);
    }
    var editMonthEl = document.getElementById('edit-date-month');
    if (editMonthEl && !editMonthEl.dataset.boundDays) {
        editMonthEl.dataset.boundDays = 'true';
        editMonthEl.addEventListener('change', updateEditDaysInMonth);
        yearSelect.addEventListener('change', updateEditDaysInMonth);
    }
}

function updateEditDaysInMonth() {
    var daySelect = document.getElementById('edit-date-day');
    var month = parseInt(document.getElementById('edit-date-month').value, 10);
    var year = parseInt(document.getElementById('edit-date-year').value, 10);
    var currentDay = parseInt(daySelect.value, 10) || 1;
    var daysInMonth = new Date(year, month, 0).getDate();

    daySelect.replaceChildren();
    for (var d = 1; d <= daysInMonth; d++) {
        var option = document.createElement('option');
        option.value = d;
        option.textContent = String(d).padStart(2, '0');
        daySelect.appendChild(option);
    }
    daySelect.value = currentDay > daysInMonth ? daysInMonth : currentDay;
}

function openEditTransactionModal(transactionId) {
    if (!settingsReady || !transactionsReady || transactionSaveState.edit) return;
    var transaction = transactions.find(function(t) { return t.id === transactionId; });
    if (!transaction) return;
    editTransactionSession = getSessionToken();
    setTransactionStatus('edit-transaction-status', '', false);

    if (document.getElementById('edit-date-year').options.length === 0) {
        initEditDatePicker();
    }

    var editWalletSelect = document.getElementById('edit-wallet');
    if (editWalletSelect && typeof editWalletSelect.replaceChildren === 'function') {
        editWalletSelect.replaceChildren();
        wallets.forEach(function(w) {
            editWalletSelect.add(new Option((w.icon ? w.icon + ' ' : '') + w.name, w.id));
        });
        if (transaction.wallet && !wallets.some(function(w) { return w.id === transaction.wallet; })) {
            editWalletSelect.add(new Option(transaction.wallet + ' (ví đã lưu)', transaction.wallet));
        }
        editWalletSelect.value = transaction.wallet || currentWallet;
    }

    var editToWalletSelect = document.getElementById('edit-to-wallet');
    if (editToWalletSelect && typeof editToWalletSelect.replaceChildren === 'function') {
        editToWalletSelect.replaceChildren();
        wallets.forEach(function(w) {
            editToWalletSelect.add(new Option((w.icon ? w.icon + ' ' : '') + w.name, w.id));
        });
        if (transaction.toWallet && !wallets.some(function(w) { return w.id === transaction.toWallet; })) {
            editToWalletSelect.add(new Option(transaction.toWallet + ' (ví đã lưu)', transaction.toWallet));
        }
        var altWallet = wallets.find(function(w) { return w.id !== (transaction.wallet || currentWallet); });
        editToWalletSelect.value = transaction.toWallet || (altWallet ? altWallet.id : '');
    }

    var editCategorySelect = document.getElementById('edit-category');
    var editSourceSelect = document.getElementById('edit-source');
    editCategorySelect.required = Boolean(transaction.category) && transaction.type !== 'transfer';
    editSourceSelect.required = Boolean(transaction.source);

    editCategorySelect.replaceChildren();
    categories.forEach(function(cat) {
        editCategorySelect.add(new Option(cat, cat));
    });
    if (!categories.includes(transaction.category)) {
        editCategorySelect.add(new Option((transaction.category || 'Chưa phân loại') + ' (đã lưu trước đây)', transaction.category || ''));
    }

    editSourceSelect.replaceChildren();
    sources.forEach(function(src) {
        editSourceSelect.add(new Option(src, src));
    });
    if (!sources.includes(transaction.source)) {
        editSourceSelect.add(new Option((transaction.source || 'Chưa phân loại') + ' (đã lưu trước đây)', transaction.source || ''));
    }

    var editMemberSelect = document.getElementById('edit-member');
    if (editMemberSelect && typeof editMemberSelect.replaceChildren === 'function') {
        editMemberSelect.replaceChildren();
        editMemberSelect.add(new Option('-- Không gắn thẻ --', ''));
        var memberList = getSafeMembers();
        memberList.forEach(function(m) { editMemberSelect.add(new Option(m, m)); });
        if (transaction.member && !memberList.includes(transaction.member)) {
            editMemberSelect.add(new Option(transaction.member + ' (đã lưu)', transaction.member));
        }
        editMemberSelect.value = transaction.member || '';
    }

    var txCur = transaction.currency === 'VND' ? 'VND' : 'KRW';
    document.getElementById('edit-transaction-id').value = transactionId;
    document.getElementById('edit-type').value = transaction.type || 'expense';
    document.getElementById('edit-amount').value = transaction.amount;
    document.getElementById('edit-currency').value = txCur;
    document.getElementById('edit-description').value = transaction.description || '';
    document.getElementById('edit-category').value = transaction.category || '';
    document.getElementById('edit-source').value = transaction.source || '';

    var dateParts = String(transaction.date || '').split('-');
    ensureDateYearOption(document.getElementById('edit-date-year'), Number(dateParts[0]));
    document.getElementById('edit-date-year').value = parseInt(dateParts[0], 10);
    document.getElementById('edit-date-month').value = parseInt(dateParts[1], 10);
    updateEditDaysInMonth();
    document.getElementById('edit-date-day').value = parseInt(dateParts[2], 10);

    if (typeof renderQuickAmountChips === 'function') renderQuickAmountChips('edit-quick-chips', txCur);
    if (typeof syncSegmentToSelect === 'function') syncSegmentToSelect('edit-type');
    if (typeof updateAmountPreview === 'function') updateAmountPreview('edit-amount', 'edit-currency', 'edit-amount-preview');
    showAppModal('edit-transaction-modal');
}

function closeEditTransactionModal() {
    hideAppModal('edit-transaction-modal');
}

async function handleEditTransaction(e) {
    e.preventDefault();
    if (transactionSaveState.edit || !settingsReady || !transactionsReady || !isSessionCurrent(editTransactionSession)) return;

    var transactionsCol = getUserTransactionsCol();
    if (!transactionsCol) {
        setTransactionStatus('edit-transaction-status', 'Lỗi: Vui lòng đăng nhập lại!', true);
        return;
    }

    var transactionId = document.getElementById('edit-transaction-id').value;
    var existingTx = transactions.find(function(t) { return t.id === transactionId; });
    var day = document.getElementById('edit-date-day').value;
    var month = document.getElementById('edit-date-month').value;
    var year = document.getElementById('edit-date-year').value;
    var dateStr = year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');

    var editType = document.getElementById('edit-type').value || 'expense';
    var editWalletEl = document.getElementById('edit-wallet');
    var nextWallet = (editWalletEl && editWalletEl.value) ? editWalletEl.value : (existingTx ? existingTx.wallet : currentWallet);
    var editToWalletEl = document.getElementById('edit-to-wallet');
    var nextToWallet = (editType === 'transfer' && editToWalletEl) ? editToWalletEl.value : '';
    var editMemberEl = document.getElementById('edit-member');

    var updatedData = {
        wallet: nextWallet,
        type: editType,
        date: dateStr,
        amount: parseFloat(document.getElementById('edit-amount').value),
        currency: document.getElementById('edit-currency').value || 'KRW',
        description: document.getElementById('edit-description').value,
        category: editType === 'transfer' ? 'Chuyển ví' : document.getElementById('edit-category').value,
        source: document.getElementById('edit-source').value,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    if (editMemberEl && editMemberEl.value !== undefined) {
        updatedData.member = editMemberEl.value;
    }
    if (editType === 'transfer') {
        if (!nextToWallet || nextToWallet === nextWallet) {
            setTransactionStatus('edit-transaction-status', 'Ví chuyển và ví nhận phải khác nhau.', true);
            return;
        }
        updatedData.toWallet = nextToWallet;
    } else if (existingTx && existingTx.toWallet) {
        updatedData.toWallet = '';
    }

    if (!Number.isFinite(updatedData.amount) || updatedData.amount <= 0) {
        setTransactionStatus('edit-transaction-status', 'Số tiền phải lớn hơn 0.', true);
        return;
    }
    if (!parseLocalDate(dateStr)) {
        setTransactionStatus('edit-transaction-status', 'Ngày giao dịch không hợp lệ.', true);
        return;
    }

    var session = getSessionToken();
    transactionSaveState.edit = session;
    setTransactionFormBusy(e.target, true);
    setTransactionStatus('edit-transaction-status', 'Đang lưu thay đổi...', false);
    try {
        var updateOp = transactionsCol.doc(transactionId).update(updatedData);
        await (typeof awaitWithOfflineQueue === 'function' ? awaitWithOfflineQueue(updateOp) : updateOp);
        if (!isSessionCurrent(session)) return;
        closeEditTransactionModal();
        setTransactionStatus('edit-transaction-status', '', false);
        showAppToast('Đã cập nhật giao dịch.', 'success');
    } catch (error) {
        if (!isSessionCurrent(session)) return;
        console.error('Lỗi khi cập nhật giao dịch:', error);
        setTransactionStatus('edit-transaction-status', 'Chưa lưu được thay đổi. Dữ liệu vẫn được giữ để bạn thử lại.', true);
    } finally {
        if (isSessionCurrent(session) && transactionSaveState.edit === session) {
            transactionSaveState.edit = null;
            setTransactionFormBusy(e.target, false);
        }
    }
}

function closeDateDetail() {
    var prev = selectedDate;
    selectedDate = null;
    if (!updateCalendarSelectionVisual(prev, null)) {
        renderCalendar();
    }
    renderRecentTransactions();
}

function updateSelectOptions() {
    if (categorySelect) {
        var selectedCategory = categorySelect.value;
        categorySelect.replaceChildren();
        categories.forEach(function(cat) {
            categorySelect.add(new Option(cat, cat));
        });
        if (selectedCategory) {
            if (!categories.includes(selectedCategory)) categorySelect.add(new Option(selectedCategory + ' (đã chọn)', selectedCategory));
            categorySelect.value = selectedCategory;
        }
    }

    if (sourceSelect) {
        var selectedSource = sourceSelect.value;
        sourceSelect.replaceChildren();
        sources.forEach(function(src) {
            sourceSelect.add(new Option(src, src));
        });
        if (selectedSource) {
            if (!sources.includes(selectedSource)) sourceSelect.add(new Option(selectedSource + ' (đã chọn)', selectedSource));
            sourceSelect.value = selectedSource;
        }
    }

    var memberSelect = document.getElementById('member');
    if (memberSelect && typeof memberSelect.replaceChildren === 'function') {
        var prevMember = memberSelect.value;
        memberSelect.replaceChildren();
        memberSelect.add(new Option('-- Không gắn thẻ --', ''));
        getSafeMembers().forEach(function(m) {
            memberSelect.add(new Option(m, m));
        });
        if (prevMember && getSafeMembers().includes(prevMember)) memberSelect.value = prevMember;
    }

    var recCat = document.getElementById('rec-category');
    if (recCat && typeof recCat.replaceChildren === 'function') {
        recCat.replaceChildren();
        categories.forEach(function(cat) { recCat.add(new Option(cat, cat)); });
    }
    var recSrc = document.getElementById('rec-source');
    if (recSrc && typeof recSrc.replaceChildren === 'function') {
        recSrc.replaceChildren();
        sources.forEach(function(src) { recSrc.add(new Option(src, src)); });
    }
}

function renderTags() {
    var categoryList = document.getElementById('category-list');
    var sourceList = document.getElementById('source-list');
    var memberList = document.getElementById('member-list');
    if (categoryList) {
        categoryList.replaceChildren();
        categories.forEach(function(cat) {
            categoryList.appendChild(createTagElement(cat, 'categories', 'category', 'danh mục'));
        });
    }
    if (sourceList) {
        sourceList.replaceChildren();
        sources.forEach(function(src) {
            sourceList.appendChild(createTagElement(src, 'sources', 'source', 'nguồn tiền'));
        });
    }
    if (memberList) {
        memberList.replaceChildren();
        getSafeMembers().forEach(function(m) {
            memberList.appendChild(createTagElement(m, 'members', 'member', 'thành viên'));
        });
    }
}

function createTagElement(name, settingsField, txField, labelVi) {
    var tag = document.createElement('span');
    tag.textContent = name;

    var editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.textContent = '✎';
    editButton.className = 'edit-tag';
    editButton.title = 'Đổi tên ' + labelVi + ' ' + name;
    editButton.setAttribute('aria-label', 'Đổi tên ' + name);
    editButton.addEventListener('click', function() {
        openRenameSettingModal(settingsField, txField, name, labelVi);
    });
    tag.appendChild(editButton);

    var removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.textContent = '×';
    removeButton.className = 'remove-tag';
    removeButton.title = 'Xóa ' + labelVi + ' ' + name;
    removeButton.setAttribute('aria-label', 'Xóa ' + name);
    removeButton.addEventListener('click', function() {
        if (confirm('Bạn có chắc muốn xóa "' + name + '"?')) {
            removeSettingValue(settingsField, name);
        }
    });
    tag.appendChild(removeButton);
    return tag;
}

function openRenameSettingModal(settingsField, txField, oldName, labelVi) {
    var modal = document.getElementById('rename-setting-modal');
    if (!modal) return;
    var titleEl = document.getElementById('rename-setting-title');
    if (titleEl) titleEl.textContent = 'Đổi tên ' + labelVi + ': ' + oldName;
    document.getElementById('rename-setting-field').value = settingsField;
    document.getElementById('rename-setting-tx-field').value = txField;
    document.getElementById('rename-setting-old').value = oldName;
    document.getElementById('rename-setting-new').value = oldName;
    var migrateChk = document.getElementById('rename-setting-migrate');
    if (migrateChk) migrateChk.checked = true;
    showAppModal('rename-setting-modal');
}

function closeRenameSettingModal() {
    hideAppModal('rename-setting-modal');
}

if (typeof window !== 'undefined') {
    window.closeRenameSettingModal = closeRenameSettingModal;
}

async function handleRenameSettingSubmit(e) {
    e.preventDefault();
    if (typeof renameSettingValue !== 'function') return;
    var field = document.getElementById('rename-setting-field').value;
    var txField = document.getElementById('rename-setting-tx-field').value;
    var oldName = document.getElementById('rename-setting-old').value;
    var newName = document.getElementById('rename-setting-new').value.trim();
    var migrateChk = document.getElementById('rename-setting-migrate');
    var migrate = migrateChk ? migrateChk.checked : true;
    if (!newName || newName === oldName) {
        closeRenameSettingModal();
        return;
    }
    var ok = await renameSettingValue(field, txField, oldName, newName, migrate, e.target);
    if (ok) closeRenameSettingModal();
}


// --- 8. LOGIC THÊM / XÓA GIAO DỊCH, ĐỊNH KỲ & SAO LƯU ---

async function handleAddTransaction(e) {
    e.preventDefault();
    if (transactionSaveState.add || !settingsReady || !transactionsReady) return;

    var transactionsCol = getUserTransactionsCol();
    if (!transactionsCol) {
        setTransactionStatus('transaction-save-status', 'Lỗi: Vui lòng đăng nhập lại!', true);
        return;
    }

    var txType = document.getElementById('type').value || 'expense';
    var fromWallet = document.getElementById('wallet').value;
    var toWalletEl = document.getElementById('to-wallet');
    var toWallet = (txType === 'transfer' && toWalletEl) ? toWalletEl.value : '';
    var memberEl = document.getElementById('member');

    var newTransaction = {
        wallet: fromWallet,
        type: txType,
        date: getSelectedDate(),
        amount: parseFloat(document.getElementById('amount').value),
        currency: (document.getElementById('currency') && document.getElementById('currency').value) || 'KRW',
        description: document.getElementById('description').value,
        category: txType === 'transfer' ? 'Chuyển ví' : document.getElementById('category').value,
        source: document.getElementById('source').value,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    if (memberEl && memberEl.value) {
        newTransaction.member = memberEl.value;
    }
    if (txType === 'transfer') {
        if (!toWallet || toWallet === fromWallet || !wallets.some(function(w) { return w.id === toWallet; })) {
            setTransactionStatus('transaction-save-status', 'Vui lòng chọn ví nhận khác với ví chuyển.', true);
            return;
        }
        newTransaction.toWallet = toWallet;
    }

    if (!Number.isFinite(newTransaction.amount) || newTransaction.amount <= 0) {
        setTransactionStatus('transaction-save-status', 'Số tiền phải lớn hơn 0.', true);
        return;
    }
    if (!parseLocalDate(newTransaction.date) || !wallets.some(function(wallet) { return wallet.id === newTransaction.wallet; })) {
        setTransactionStatus('transaction-save-status', 'Vui lòng chọn ngày và ví hợp lệ.', true);
        return;
    }

    var session = getSessionToken();
    transactionSaveState.add = session;
    setTransactionFormBusy(e.target, true);
    setTransactionStatus('transaction-save-status', 'Đang lưu giao dịch. Vui lòng đợi xác nhận...', false);
    try {
        var addOp = transactionsCol.add(newTransaction);
        await (typeof awaitWithOfflineQueue === 'function' ? awaitWithOfflineQueue(addOp) : addOp);
        if (!isSessionCurrent(session)) return;

        if (typeof safeStorageSet === 'function') {
            safeStorageSet('wallet_currency_' + newTransaction.wallet, newTransaction.currency);
            if (txType !== 'transfer' && newTransaction.category) {
                safeStorageSet('last_category_' + txType, newTransaction.category);
            }
        }

        var savedDate = selectedDate;
        var savedCurrency = newTransaction.currency;
        e.target.reset();
        initDatePicker();
        if (savedDate && typeof setSelectedDate === 'function') setSelectedDate(savedDate);
        document.getElementById('wallet').value = currentWallet;
        var curEl = document.getElementById('currency');
        if (curEl) curEl.value = savedCurrency;
        if (typeof renderQuickAmountChips === 'function') renderQuickAmountChips('add-quick-chips', savedCurrency);
        if (typeof syncSegmentToSelect === 'function') syncSegmentToSelect('type');
        if (typeof updateAmountPreview === 'function') updateAmountPreview('amount', 'currency', 'add-amount-preview');
        setTransactionStatus('transaction-save-status', 'Đã lưu giao dịch thành công.', false);
        if (typeof closeAddTransactionModal === 'function') closeAddTransactionModal();
        showAppToast('Đã lưu giao dịch mới.', 'success');
    } catch (error) {
        if (!isSessionCurrent(session)) return;
        console.error('Lỗi khi ghi giao dịch:', error);
        setTransactionStatus('transaction-save-status', 'Chưa lưu được giao dịch. Dữ liệu vẫn được giữ để bạn thử lại.', true);
    } finally {
        if (isSessionCurrent(session) && transactionSaveState.add === session) {
            transactionSaveState.add = null;
            setTransactionFormBusy(e.target, false);
        }
    }
}

async function handleAddCategory(e) {
    e.preventDefault();
    var newCat = document.getElementById('new-category').value.trim();
    if (newCat) await addSettingValue('categories', newCat, e.target);
}

async function handleAddSource(e) {
    e.preventDefault();
    var newSrc = document.getElementById('new-source').value.trim();
    if (newSrc) await addSettingValue('sources', newSrc, e.target);
}

async function handleAddMember(e) {
    e.preventDefault();
    var newMember = document.getElementById('new-member').value.trim();
    if (newMember) await addSettingValue('members', newMember, e.target);
}

// === RECURRING MONTHLY TEMPLATES ===

function initRecurringDayPicker() {
    var recDay = document.getElementById('rec-day');
    if (!recDay || recDay.options.length > 0) return;
    for (var d = 1; d <= 31; d++) {
        recDay.add(new Option('Ngày ' + String(d).padStart(2, '0') + ' hàng tháng', String(d)));
    }
}

async function handleAddRecurringTemplate(e) {
    e.preventDefault();
    if (typeof runSettingsAction !== 'function' || typeof mutateSettings !== 'function') return;
    var desc = document.getElementById('rec-description').value.trim();
    var amount = parseFloat(document.getElementById('rec-amount').value);
    if (!desc || !Number.isFinite(amount) || amount <= 0) return;

    var col = getUserTransactionsCol();
    var id = col ? col.doc().id : ('rec-' + Date.now());
    var tpl = {
        id: id,
        wallet: currentWallet || 'chung',
        type: document.getElementById('rec-type').value || 'expense',
        description: desc,
        amount: amount,
        currency: document.getElementById('rec-currency').value || 'KRW',
        day: parseInt(document.getElementById('rec-day').value, 10) || 1,
        category: document.getElementById('rec-category').value || '',
        source: document.getElementById('rec-source').value || ''
    };

    var form = e.target;
    await runSettingsAction(form, function() {
        return mutateSettings(function(data) {
            var list = Array.isArray(data.recurring) ? data.recurring : [];
            return { recurring: list.concat(tpl) };
        });
    }, function() {
        form.reset();
        showAppToast('Đã lưu mẫu định kỳ "' + desc + '".', 'success');
    });
}

function renderRecurringSettingsList() {
    var listEl = document.getElementById('recurring-list');
    if (!listEl) return;
    listEl.replaceChildren();
    var templates = getSafeRecurring();
    templates.forEach(function(tpl) {
        var row = document.createElement('div');
        row.className = 'recurring-item';

        var info = document.createElement('div');
        info.className = 'recurring-item-info';
        var title = document.createElement('div');
        title.className = 'recurring-item-title';
        var sign = tpl.type === 'income' ? '+' : '-';
        title.textContent = tpl.description + ' · ' + sign + formatCurrency(tpl.amount, tpl.currency);
        info.appendChild(title);

        var meta = document.createElement('div');
        meta.className = 'recurring-item-meta';
        meta.textContent = 'Ngày ' + String(tpl.day || 1).padStart(2, '0') + ' hàng tháng · ' + (tpl.category || 'Chưa phân loại') + ' · ' + getWalletDisplayNameSafe(tpl.wallet);
        info.appendChild(meta);
        row.appendChild(info);

        var actions = document.createElement('div');
        actions.className = 'recurring-item-actions';

        var logBtn = document.createElement('button');
        logBtn.type = 'button';
        logBtn.className = 'compact-primary-btn';
        logBtn.textContent = 'Ghi ngay';
        logBtn.addEventListener('click', function() {
            var monthPrefix = currentMonth.getFullYear() + '-' + String(currentMonth.getMonth() + 1).padStart(2, '0');
            logRecurringTemplateNow(tpl, monthPrefix);
        });
        actions.appendChild(logBtn);

        var delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'delete-btn';
        delBtn.textContent = 'Xóa';
        delBtn.addEventListener('click', function() {
            if (typeof runSettingsAction !== 'function') return;
            runSettingsAction(null, function() {
                return mutateSettings(function(data) {
                    return {
                        recurring: (data.recurring || []).filter(function(item) { return item.id !== tpl.id; })
                    };
                });
            }, function() {
                showAppToast('Đã xóa mẫu định kỳ.', 'success');
            });
        });
        actions.appendChild(delBtn);

        row.appendChild(actions);
        listEl.appendChild(row);
    });
}

async function logRecurringTemplateNow(tpl, monthPrefix) {
    var col = getUserTransactionsCol();
    if (!col || !tpl) return;
    var session = getSessionToken();
    var parts = String(monthPrefix || localDateString(new Date()).slice(0, 7)).split('-');
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    var maxDay = new Date(y, m, 0).getDate();
    var targetDay = Math.min(Math.max(1, parseInt(tpl.day, 10) || 1), maxDay);
    var dateStr = y + '-' + String(m).padStart(2, '0') + '-' + String(targetDay).padStart(2, '0');

    var txPayload = {
        wallet: tpl.wallet && wallets.some(function(w) { return w.id === tpl.wallet; }) ? tpl.wallet : currentWallet,
        type: tpl.type || 'expense',
        date: dateStr,
        amount: Number(tpl.amount) || 0,
        currency: tpl.currency === 'VND' ? 'VND' : 'KRW',
        description: tpl.description,
        category: tpl.category || '',
        source: tpl.source || '',
        recurringId: tpl.id,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    try {
        var op = col.add(txPayload);
        await (typeof awaitWithOfflineQueue === 'function' ? awaitWithOfflineQueue(op) : op);
        if (isSessionCurrent(session)) {
            showAppToast('Đã ghi khoản định kỳ "' + tpl.description + '" (' + dateStr + ').', 'success');
        }
    } catch (err) {
        if (isSessionCurrent(session)) {
            showAppToast('Không ghi được khoản định kỳ: ' + err.message, 'error');
        }
    }
}

// === FULL BACKUP (JSON) & RESTORE ===

function exportFullBackupJSON() {
    if (!settingsReady || !transactionsReady) {
        showAppToast('Vui lòng đợi dữ liệu tải xong trước khi sao lưu.', 'error');
        return;
    }
    var cleanTransactions = transactions.map(function(t) {
        var copy = Object.assign({}, t);
        delete copy._searchRaw;
        delete copy._searchNorm;
        return copy;
    });
    var payload = {
        app: 'SoTayChiTieuGiaDinh',
        version: 2,
        exportedAt: new Date().toISOString(),
        settings: {
            categories: categories,
            sources: sources,
            members: getSafeMembers(),
            wallets: wallets,
            budgets: getSafeBudgets(),
            recurring: getSafeRecurring()
        },
        transactions: cleanTransactions
    };

    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'chitieu_backup_' + localDateString(new Date()) + '.json';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showAppToast('Đã tải bản sao lưu (' + cleanTransactions.length + ' giao dịch, ' + wallets.length + ' ví).', 'success');
}

async function handleImportBackupJSON(e) {
    var input = e.target;
    var file = input && input.files && input.files[0];
    if (!file) return;
    input.value = '';

    if (!currentUser || !settingsReady || !transactionsReady) {
        showAppToast('Vui lòng đăng nhập và đợi dữ liệu sẵn sàng.', 'error');
        return;
    }

    try {
        var text = await file.text();
        var parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.transactions)) {
            throw new Error('File JSON không đúng định dạng bản sao lưu Sổ Tay Chi Tiêu.');
        }

        var txList = parsed.transactions.filter(function(t) {
            return t && typeof t === 'object' && Number(t.amount) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(String(t.date || ''));
        });

        if (!confirm('Khôi phục dữ liệu từ file sao lưu?\n\n• Giao dịch hợp lệ: ' + txList.length + '\n• Các ví, danh mục và giao dịch hiện tại vẫn được giữ nguyên (gộp an toàn, không nhân đôi).')) {
            return;
        }

        var session = getSessionToken();
        var incomingSettings = parsed.settings || {};

        await mutateSettings(function(cur) {
            return {
                categories: mergeUniqueStrings(cur.categories, incomingSettings.categories),
                sources: mergeUniqueStrings(cur.sources, incomingSettings.sources),
                members: mergeUniqueStrings(cur.members || ["Chung", "Vợ", "Chồng"], incomingSettings.members),
                wallets: mergeUniqueWallets(cur.wallets, incomingSettings.wallets),
                budgets: Object.assign({}, incomingSettings.budgets || {}, cur.budgets || {}),
                recurring: Array.isArray(cur.recurring) && cur.recurring.length ? cur.recurring : (incomingSettings.recurring || [])
            };
        });

        var col = getUserTransactionsCol();
        if (col && txList.length) {
            if (typeof db.batch === 'function') {
                var batch = db.batch();
                var count = 0;
                var commits = [];
                txList.forEach(function(tx) {
                    var docRef = tx.id ? col.doc(String(tx.id)) : col.doc();
                    var clean = {
                        wallet: String(tx.wallet || 'chung'),
                        type: ['expense', 'income', 'transfer'].includes(tx.type) ? tx.type : 'expense',
                        date: String(tx.date),
                        amount: Number(tx.amount),
                        currency: tx.currency === 'VND' ? 'VND' : 'KRW',
                        description: String(tx.description || ''),
                        category: String(tx.category || ''),
                        source: String(tx.source || ''),
                        createdAt: firebase.firestore.FieldValue.serverTimestamp()
                    };
                    if (tx.member) clean.member = String(tx.member);
                    if (tx.toWallet) clean.toWallet = String(tx.toWallet);
                    batch.set(docRef, clean, { merge: true });
                    count++;
                    if (count >= 450) {
                        commits.push(batch.commit());
                        batch = db.batch();
                        count = 0;
                    }
                });
                if (count > 0) commits.push(batch.commit());
                await Promise.all(commits);
            } else {
                for (var i = 0; i < txList.length; i++) {
                    var item = txList[i];
                    var ref = item.id ? col.doc(String(item.id)) : col.doc();
                    await ref.set(item, { merge: true });
                }
            }
        }

        if (isSessionCurrent(session)) {
            showAppToast('Đã khôi phục thành công ' + txList.length + ' giao dịch!', 'success');
        }
    } catch (err) {
        console.error('Lỗi khôi phục file JSON:', err);
        showAppToast('Không đọc được file sao lưu: ' + err.message, 'error');
    }
}


// --- 9. LOGIC LỊCH THÁNG ---

function changeMonth(step) {
    currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + step, 1);
    renderCalendar();
}

function renderCalendar() {
    var year = currentMonth.getFullYear();
    var month = currentMonth.getMonth();
    var monthPrefix = year + '-' + String(month + 1).padStart(2, '0');
    var todayStr = localDateString(new Date());
    var focusedDate = calendarGrid && typeof calendarGrid.contains === 'function' && calendarGrid.contains(document.activeElement)
        ? document.activeElement.getAttribute('data-date')
        : null;

    var monthSelect = document.getElementById('calendar-month-select');
    var yearSelect = document.getElementById('calendar-year-select');
    if (monthSelect) monthSelect.value = month;
    if (yearSelect) {
        var currentYear = new Date().getFullYear();
        var minYear = 2020;
        var maxYear = Math.max(currentYear + 1, year + 1);
        if (!yearSelect.options.length || parseInt(yearSelect.options[0].value, 10) !== minYear) {
            yearSelect.replaceChildren();
            for (var y = minYear; y <= maxYear; y++) {
                yearSelect.add(new Option('Năm ' + y, y));
            }
        }
        if (!Array.from(yearSelect.options).some(function(opt) { return parseInt(opt.value, 10) === year; })) {
            yearSelect.add(new Option('Năm ' + year, year));
        }
        yearSelect.value = year;
    }

    // Aggregate daily totals by currency in a single pass
    var dailySummary = {};
    var walletTransactions = getFilteredTransactions();
    walletTransactions.forEach(function(t) {
        if (typeof t.date !== 'string' || t.date.slice(0, 7) !== monthPrefix) return;
        var tDate = parseLocalDate(t.date);
        if (!tDate) return;
        var day = tDate.getDate();
        var cur = t.currency === 'VND' ? 'VND' : 'KRW';
        if (!dailySummary[day]) dailySummary[day] = {};
        if (!dailySummary[day][cur]) dailySummary[day][cur] = { income: 0, expense: 0, transfer: 0 };
        var amt = Number(t.amount) || 0;
        if (t.type === 'income') dailySummary[day][cur].income += amt;
        else if (t.type === 'expense') dailySummary[day][cur].expense += amt;
        else if (t.type === 'transfer') dailySummary[day][cur].transfer += amt;
    });

    updateMonthlySummaryBadges(walletTransactions);

    calendarGrid.replaceChildren();
    var dayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    dayNames.forEach(function(day, idx) {
        var header = document.createElement('div');
        header.className = 'day-header' + (idx === 0 || idx === 6 ? ' weekend' : '');
        header.textContent = day;
        calendarGrid.appendChild(header);
    });

    var firstDayOfMonth = new Date(year, month, 1).getDay();
    var daysInMonth = new Date(year, month + 1, 0).getDate();

    for (var i = 0; i < firstDayOfMonth; i++) {
        var emptyDay = document.createElement('div');
        emptyDay.className = 'calendar-day empty-day';
        emptyDay.setAttribute('aria-hidden', 'true');
        calendarGrid.appendChild(emptyDay);
    }

    for (var day = 1; day <= daysInMonth; day++) {
        var dayElement = document.createElement('button');
        dayElement.type = 'button';
        var dow = (firstDayOfMonth + day - 1) % 7;
        var dateStr = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
        var classes = 'calendar-day current-month';
        if (dow === 0 || dow === 6) classes += ' is-weekend';
        if (dateStr === todayStr) classes += ' is-today';
        if (selectedDate === dateStr) classes += ' selected';
        dayElement.className = classes;
        dayElement.setAttribute('data-date', dateStr);
        dayElement.setAttribute('aria-pressed', selectedDate === dateStr ? 'true' : 'false');

        var accessibleLabel = 'Ngày ' + day + '/' + (month + 1) + '/' + year;
        var dayNumber = document.createElement('span');
        dayNumber.className = 'day-number';
        dayNumber.textContent = day;
        dayElement.appendChild(dayNumber);

        if (dailySummary[day]) {
            var amountsBox = document.createElement('div');
            amountsBox.className = 'day-amounts';
            var dayCurs = ['KRW', 'VND'].filter(function(c) { return Boolean(dailySummary[day][c]); });
            var incParts = [];
            var expParts = [];
            var incFull = [];
            var expFull = [];
            dayCurs.forEach(function(cur) {
                var s = dailySummary[day][cur];
                if (s.income > 0) {
                    incParts.push('+' + formatCompactCurrency(s.income, cur));
                    incFull.push(formatCurrency(s.income, cur));
                }
                if (s.expense > 0) {
                    expParts.push('-' + formatCompactCurrency(s.expense, cur));
                    expFull.push(formatCurrency(s.expense, cur));
                }
            });
            if (incParts.length) {
                var incomeSpan = document.createElement('span');
                incomeSpan.className = 'day-income';
                incomeSpan.textContent = incParts.join(' ');
                amountsBox.appendChild(incomeSpan);
                accessibleLabel += ', thu ' + incFull.join(' và ');
            }
            if (expParts.length) {
                var expenseSpan = document.createElement('span');
                expenseSpan.className = 'day-expense';
                expenseSpan.textContent = expParts.join(' ');
                amountsBox.appendChild(expenseSpan);
                accessibleLabel += ', chi ' + expFull.join(' và ');
            }
            dayElement.appendChild(amountsBox);
        }

        dayElement.setAttribute('aria-label', accessibleLabel);
        dayElement.title = accessibleLabel;
        calendarGrid.appendChild(dayElement);
        if (focusedDate === dateStr) dayElement.focus({ preventScroll: true });
    }
}

// ============================================
// 💕 LỜI NHẮN YÊU THƯƠNG (80 lời nhắn — bật/tắt được trong Cài đặt)
// ============================================

var loveMessages = [
    { emoji: '💕', text: 'Anh yêu em nhiều lắm!' },
    { emoji: '🌸', text: 'Em là điều tuyệt vời nhất trong cuộc đời anh.' },
    { emoji: '💖', text: 'Cảm ơn em đã luôn bên cạnh anh.' },
    { emoji: '🥰', text: 'Nhìn thấy em cười là anh thấy cả thế giới.' },
    { emoji: '💗', text: 'Em là ngôi sao sáng nhất trong vũ trụ của anh.' },
    { emoji: '🌷', text: 'Mỗi ngày bên em đều là ngày hạnh phúc.' },
    { emoji: '💝', text: 'Anh sẽ yêu em mãi mãi, không bao giờ thay đổi.' },
    { emoji: '✨', text: 'Em xinh đẹp lắm, vợ ơi!' },
    { emoji: '💐', text: 'Cảm ơn em đã làm vợ của anh nhé!' },
    { emoji: '🌙', text: 'Dù đi đâu, anh cũng chỉ muốn về bên em.' },
    { emoji: '💞', text: 'Em là lý do anh muốn trở thành người tốt hơn.' },
    { emoji: '🍀', text: 'Anh may mắn vì có em trong đời.' },
    { emoji: '💌', text: 'Anh nhớ em mỗi giây mỗi phút.' },
    { emoji: '🌻', text: 'Nụ cười của em tỏa nắng cả ngày của anh.' },
    { emoji: '💎', text: 'Em quý giá hơn mọi thứ trên đời.' },
    { emoji: '🌹', text: 'Mỗi ngày anh đều yêu em nhiều hơn hôm qua.' },
    { emoji: '💑', text: 'Cùng nhau xây tổ ấm, anh thấy thật hạnh phúc.' },
    { emoji: '🫂', text: 'Vợ ơi, anh luôn ở đây vì em!' },
    { emoji: '🔥', text: 'Trái tim anh chỉ đập vì em thôi.' },
    { emoji: '🦋', text: 'Gặp em, anh tin vào tình yêu đích thực.' },
    { emoji: '🪄', text: 'Em chính là phép màu cuộc đời anh.' },
    { emoji: '🌊', text: 'Tình yêu anh dành cho em sâu như đại dương.' },
    { emoji: '⭐', text: 'Em sáng hơn cả vì sao trên trời.' },
    { emoji: '🎭', text: 'Cuộc đời có em, anh không cần gì thêm.' },
    { emoji: '🕊️', text: 'Em là bình yên anh tìm kiếm bấy lâu.' },
    { emoji: '🪻', text: 'Yêu em là điều đúng đắn nhất anh từng làm.' },
    { emoji: '🫶', text: 'Gia đình nhỏ của mình là tất cả của anh.' },
    { emoji: '🏡', text: 'Nhà có em mới thật sự là nhà.' },
    { emoji: '👨‍👩‍👧', text: 'Gia đình mình là điều anh tự hào nhất.' },
    { emoji: '🛋️', text: 'Được về nhà bên em là hạnh phúc nhất.' },
    { emoji: '🍳', text: 'Cơm em nấu là món ngon nhất thế giới!' },
    { emoji: '🧹', text: 'Cảm ơn em đã chăm lo cho gia đình mình.' },
    { emoji: '👶', text: 'Em là người mẹ tuyệt vời nhất!' },
    { emoji: '🏠', text: 'Tổ ấm của mình, anh sẽ giữ gìn mãi.' },
    { emoji: '🛏️', text: 'Nằm cạnh em mỗi tối là giấc mơ đẹp nhất.' },
    { emoji: '☕', text: 'Chúc vợ yêu một ngày thật tuyệt vời nhé!' },
    { emoji: '🌅', text: 'Ngày mới bắt đầu, anh chúc em thật vui!' },
    { emoji: '💪', text: 'Vợ ơi, em giỏi lắm! Anh tự hào về em!' },
    { emoji: '🎯', text: 'Em làm được hết, anh tin em!' },
    { emoji: '🌤️', text: 'Dù trời mưa hay nắng, anh vẫn yêu em!' },
    { emoji: '🍀', text: 'Chúc em hôm nay gặp toàn chuyện may mắn!' },
    { emoji: '🌞', text: 'Em là ánh nắng của đời anh!' },
    { emoji: '🎊', text: 'Mỗi ngày là một ngày đáng mừng vì có em.' },
    { emoji: '🧘', text: 'Vợ ơi, nhớ nghỉ ngơi nha, đừng làm việc quá sức!' },
    { emoji: '💆', text: 'Em vất vả rồi, anh muốn massage cho em!' },
    { emoji: '🥤', text: 'Uống nước đi vợ ơi, giữ sức khỏe nha!' },
    { emoji: '🍎', text: 'Nhớ ăn đủ bữa nha vợ yêu!' },
    { emoji: '😴', text: 'Tối nay ngủ sớm nha, anh thương em!' },
    { emoji: '🌟', text: 'Em xứng đáng được yêu thương mỗi ngày!' },
    { emoji: '🧸', text: 'Ôm em một cái nào, vợ yêu!' },
    { emoji: '🎀', text: 'Hôm nay em có vui không? Anh yêu em!' },
    { emoji: '🌈', text: 'Bên em, ngày nào cũng là ngày đẹp trời.' },
    { emoji: '🎶', text: 'Em là bài hát hay nhất trong cuộc đời anh.' },
    { emoji: '🐰', text: 'Vợ yêu dễ thương như thỏ ấy!' },
    { emoji: '🍰', text: 'Em ngọt ngào hơn cả chiếc bánh kem!' },
    { emoji: '🎁', text: 'Mỗi ngày bên em đều là món quà!' },
    { emoji: '🐾', text: 'Đi đâu anh cũng theo em như cún con!' },
    { emoji: '🫣', text: 'Psst... anh đang nghĩ về em đó!' },
    { emoji: '🤗', text: 'Muốn ôm em thật chặt luôn!' },
    { emoji: '😘', text: 'Gửi em nụ hôn gió nè! Chu~' },
    { emoji: '🎈', text: 'Em vui thì anh vui, đơn giản vậy thôi!' },
    { emoji: '🍫', text: 'Em là chocolate của đời anh — ngọt ngào!' },
    { emoji: '🌮', text: 'Tối nay mình ăn gì? Anh chiều em hết!' },
    { emoji: '🧋', text: 'Đi uống trà sữa với anh không vợ?' },
    { emoji: '📸', text: 'Em đẹp quá, anh muốn chụp ảnh em hoài!' },
    { emoji: '🎠', text: 'Bên em, anh lúc nào cũng thấy trẻ lại.' },
    { emoji: '🦄', text: 'Em độc nhất vô nhị trong cuộc đời anh!' },
    { emoji: '🙏', text: 'Cảm ơn em vì tất cả, anh biết ơn em nhiều lắm.' },
    { emoji: '🤝', text: 'Có em, anh không sợ bất cứ điều gì.' },
    { emoji: '📖', text: 'Câu chuyện đẹp nhất của anh bắt đầu từ ngày gặp em.' },
    { emoji: '🎓', text: 'Em dạy anh thế nào là yêu thương thật sự.' },
    { emoji: '🧭', text: 'Em là la bàn chỉ đường cho anh.' },
    { emoji: '⚓', text: 'Em là bến đỗ bình yên của anh.' },
    { emoji: '🏆', text: 'Giải thưởng lớn nhất đời anh là được cưới em!' },
    { emoji: '🎪', text: 'Đời có vui là nhờ có em bên cạnh.' },
    { emoji: '🌍', text: 'Cả thế giới này, anh chỉ chọn em.' },
    { emoji: '💫', text: 'Em khiến cuộc sống này thêm ý nghĩa.' },
    { emoji: '🎵', text: 'Nhịp tim anh luôn đập theo nhịp của em.' },
    { emoji: '🗝️', text: 'Em nắm giữ chìa khóa trái tim anh.' }
];

function isLoveToastEnabled() {
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
            return localStorage.getItem('app_love_toast') !== 'false';
        }
    } catch (_) {}
    return true;
}

function showLoveToast() {
    if (!document.body) return;
    var msg = loveMessages[Math.floor(Math.random() * loveMessages.length)];
    var toast = document.createElement('div');
    toast.className = 'love-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');

    var emojiSpan = document.createElement('span');
    emojiSpan.className = 'love-toast-emoji';
    emojiSpan.textContent = msg.emoji;
    var textSpan = document.createElement('span');
    textSpan.className = 'love-toast-text';
    textSpan.textContent = msg.text;
    var heartSpan = document.createElement('span');
    heartSpan.className = 'love-toast-hearts';
    heartSpan.setAttribute('aria-hidden', 'true');
    heartSpan.textContent = '💕';

    toast.appendChild(emojiSpan);
    toast.appendChild(textSpan);
    toast.appendChild(heartSpan);
    document.body.appendChild(toast);

    function dismiss() {
        toast.classList.remove('love-toast-show');
        toast.classList.add('love-toast-hide');
        setTimeout(function() { if (toast.parentNode) toast.remove(); }, 300);
    }
    toast.addEventListener('click', dismiss);

    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(function() { toast.classList.add('love-toast-show'); });
    } else {
        toast.classList.add('love-toast-show');
    }
    setTimeout(dismiss, 4800);
}

// ============================================
// 🌸☀️🍁❄️ THEME SYSTEM — 4 MÙA HÀN QUỐC + DARK MODE (ZERO-LAG)
// ============================================

var THEME_ICONS = {
    spring: '🌸',
    summer: '☀️',
    autumn: '🍁',
    winter: '❄️'
};

var THEME_COLORS = {
    spring: '#c93b6b',
    summer: '#0277b5',
    autumn: '#c24b24',
    winter: '#2266b8'
};

var DARK_THEME_COLORS = {
    spring: '#151116',
    summer: '#0d161f',
    autumn: '#17120f',
    winter: '#0e141d'
};

var currentTheme = 'spring';
var currentColorMode = 'auto';
var particleContainer = null;

function isSeasonEffectsEnabled() {
    try {
        return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
            && localStorage.getItem('app_season_effects') === 'true';
    } catch (_) {
        return false;
    }
}

function detectSeason() {
    var month = new Date().getMonth();
    if (month >= 2 && month <= 4) return 'spring';
    if (month >= 5 && month <= 7) return 'summer';
    if (month >= 8 && month <= 10) return 'autumn';
    return 'winter';
}

function resolveEffectiveColorMode(pref) {
    if (pref === 'dark') return 'dark';
    if (pref === 'light') return 'light';
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
}

function updateMetaThemeColor() {
    var resolved = resolveEffectiveColorMode(currentColorMode);
    var metaTheme = document.querySelector && document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
        metaTheme.setAttribute('content', resolved === 'dark' ? DARK_THEME_COLORS[currentTheme] : THEME_COLORS[currentTheme]);
    }
}

function applyColorMode(modePref) {
    if (modePref !== 'light' && modePref !== 'dark' && modePref !== 'auto') modePref = 'auto';
    currentColorMode = modePref;
    var effective = resolveEffectiveColorMode(modePref);
    if (document.documentElement) {
        document.documentElement.setAttribute('data-color-mode', effective);
    }
    if (typeof document.querySelectorAll === 'function') {
        document.querySelectorAll('.color-mode-btn').forEach(function(btn) {
            btn.classList.toggle('active', btn.getAttribute('data-color-mode') === modePref);
        });
    }
    updateMetaThemeColor();
}

function renderSeasonParticles(theme) {
    if (particleContainer && particleContainer.parentNode) {
        particleContainer.remove();
    }
    particleContainer = null;
    if (!document.body || !isSeasonEffectsEnabled()) return;

    particleContainer = document.createElement('div');
    particleContainer.className = 'season-particles';
    particleContainer.setAttribute('aria-hidden', 'true');

    var count = (typeof window !== 'undefined' && window.innerWidth < 600) ? 5 : 8;
    var symbols = {
        winter: ['❄', '❅', '✦'],
        autumn: ['🍁', '🍂']
    };
    for (var i = 0; i < count; i++) {
        var node = document.createElement('div');
        node.className = 'season-particle ' + (
            theme === 'winter' ? 'is-snow' :
            theme === 'autumn' ? 'is-leaf' :
            theme === 'summer' ? 'is-spark' : 'is-petal'
        );
        if (symbols[theme]) {
            node.textContent = symbols[theme][i % symbols[theme].length];
        }
        node.style.left = ((i * (100 / count)) + 4 + (i % 3) * 3) + '%';
        node.style.animationDuration = (11 + (i % 4) * 3) + 's';
        node.style.animationDelay = -(i * 1.9) + 's';
        particleContainer.appendChild(node);
    }
    document.body.appendChild(particleContainer);
}

function applyTheme(theme) {
    if (!THEME_ICONS[theme]) theme = 'spring';
    currentTheme = theme;
    if (document.documentElement) {
        document.documentElement.setAttribute('data-theme', theme);
    }
    updateMetaThemeColor();

    var btn = document.getElementById('theme-switcher-btn');
    if (btn) btn.textContent = THEME_ICONS[theme];

    if (typeof document.querySelectorAll === 'function') {
        document.querySelectorAll('.theme-option, .theme-preview-card').forEach(function(opt) {
            opt.classList.toggle('active', opt.getAttribute('data-theme') === theme);
        });
    }
    renderSeasonParticles(theme);
}

function setupPwaInstallButtons() {
    var menuBtn = document.getElementById('pwa-install-menu-btn');
    var settingsWrap = document.getElementById('pwa-install-settings-wrap');
    var settingsBtn = document.getElementById('pwa-install-settings-btn');

    function syncVisibility() {
        var available = Boolean(typeof window !== 'undefined' && window.__deferredInstallPrompt);
        if (menuBtn) menuBtn.hidden = !available;
        if (settingsWrap) settingsWrap.hidden = !available;
    }

    function triggerInstall() {
        if (typeof window === 'undefined' || !window.__deferredInstallPrompt) return;
        var promptEvent = window.__deferredInstallPrompt;
        promptEvent.prompt();
        promptEvent.userChoice.then(function() {
            window.__deferredInstallPrompt = null;
            syncVisibility();
        });
    }

    if (menuBtn) menuBtn.addEventListener('click', triggerInstall);
    if (settingsBtn) settingsBtn.addEventListener('click', triggerInstall);
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('pwa-install-available', syncVisibility);
        window.addEventListener('pwa-install-completed', function() {
            syncVisibility();
            showAppToast('Đã cài đặt ứng dụng ra màn hình chính!', 'success');
        });
    }
    syncVisibility();
}

function setupNetworkStatusBadge() {
    var badge = document.getElementById('offline-badge');
    if (!badge || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    function syncOnlineState() {
        var offline = typeof navigator !== 'undefined' && navigator.onLine === false;
        badge.hidden = !offline;
    }
    window.addEventListener('online', function() {
        syncOnlineState();
        showAppToast('Đã kết nối mạng — dữ liệu đang tự động đồng bộ.', 'success');
    });
    window.addEventListener('offline', function() {
        syncOnlineState();
        showAppToast('Đang ngoại tuyến — bạn vẫn có thể ghi chép bình thường.', 'error');
    });
    syncOnlineState();
}

function initThemeSystem() {
    var savedTheme = null;
    var savedMode = 'auto';
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
            savedTheme = localStorage.getItem('app_theme');
            savedMode = localStorage.getItem('app_color_mode') || 'auto';
        }
    } catch (_) {}

    applyColorMode(savedMode);
    applyTheme(savedTheme || detectSeason());

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        var mq = window.matchMedia('(prefers-color-scheme: dark)');
        if (mq && typeof mq.addEventListener === 'function') {
            mq.addEventListener('change', function() {
                if (currentColorMode === 'auto') applyColorMode('auto');
            });
        }
    }

    var btn = document.getElementById('theme-switcher-btn');
    var menu = document.getElementById('theme-menu');
    if (btn && menu) {
        btn.addEventListener('click', function(e) {
            e.stopPropagation();
            var open = menu.classList.toggle('show');
            btn.setAttribute('aria-expanded', String(open));
            var accountPopover = document.getElementById('account-popover');
            if (accountPopover) accountPopover.classList.remove('show');
        });
        menu.addEventListener('click', function(e) { e.stopPropagation(); });
        document.addEventListener('click', function() {
            menu.classList.remove('show');
            btn.setAttribute('aria-expanded', 'false');
        });
    }

    if (typeof document.querySelectorAll === 'function') {
        document.querySelectorAll('.theme-option, .theme-preview-card').forEach(function(opt) {
            opt.addEventListener('click', function() {
                var theme = this.getAttribute('data-theme');
                applyTheme(theme);
                try {
                    if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
                        localStorage.setItem('app_theme', theme);
                    }
                } catch (_) {}
                if (menu) menu.classList.remove('show');
                if (btn) btn.setAttribute('aria-expanded', 'false');
            });
        });

        document.querySelectorAll('.color-mode-btn').forEach(function(modeBtn) {
            modeBtn.addEventListener('click', function() {
                var mode = this.getAttribute('data-color-mode');
                applyColorMode(mode);
                try {
                    if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
                        localStorage.setItem('app_color_mode', mode);
                    }
                } catch (_) {}
            });
        });
    }

    var effectsToggle = document.getElementById('season-effects-toggle');
    if (effectsToggle) {
        effectsToggle.checked = isSeasonEffectsEnabled();
        effectsToggle.addEventListener('change', function() {
            try {
                if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
                    localStorage.setItem('app_season_effects', this.checked ? 'true' : 'false');
                }
            } catch (_) {}
            renderSeasonParticles(currentTheme);
        });
    }

    var loveToggle = document.getElementById('love-toast-toggle');
    if (loveToggle) {
        loveToggle.checked = isLoveToastEnabled();
        loveToggle.addEventListener('change', function() {
            try {
                if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
                    localStorage.setItem('app_love_toast', this.checked ? 'true' : 'false');
                }
            } catch (_) {}
            showAppToast(this.checked ? 'Đã bật lời nhắn yêu thương 💕' : 'Đã tắt lời nhắn khi mở ứng dụng.', 'success');
        });
    }

    setupPwaInstallButtons();
    setupNetworkStatusBadge();
}

document.addEventListener('DOMContentLoaded', initThemeSystem);

// Apply saved theme & color mode immediately before paint to prevent theme flash
(function() {
    try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function' && document.documentElement) {
            var saved = localStorage.getItem('app_theme');
            if (saved) document.documentElement.setAttribute('data-theme', saved);
            var savedMode = localStorage.getItem('app_color_mode') || 'auto';
            document.documentElement.setAttribute('data-color-mode', resolveEffectiveColorMode(savedMode));
        }
    } catch (_) {}
})();

// Zero-overhead tab visibility pause (CSS toggles display:none cleanly, no interval leak!)
document.addEventListener('visibilitychange', function() {
    if (document.body) {
        document.body.classList.toggle('tab-hidden', Boolean(document.hidden));
    }
});

// Keep focused modal inputs visible above mobile soft keyboard without causing viewport jump
document.addEventListener('focusin', function(e) {
    var target = e.target;
    if (!target || typeof target.matches !== 'function' || !target.matches('input, select, textarea')) return;
    var modal = typeof target.closest === 'function' ? target.closest('.modal-overlay') : null;
    if (!modal || modal.style.display !== 'flex') return;
    if (typeof isTouchViewport === 'function' && isTouchViewport() && typeof target.scrollIntoView === 'function') {
        setTimeout(function() {
            if (document.activeElement === target) {
                target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        }, 300);
    }
});
