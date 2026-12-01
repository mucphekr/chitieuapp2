// script.js — FIREBASE COMPAT + MULTI-USER AUTH + OPTIMIZED UI & MULTI-CURRENCY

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

// 2. KHỞI TẠO FIREBASE
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth();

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
        wallets: [
            { id: 'chung', icon: '🏠', name: 'Ví Chung' },
            { id: 'canhan', icon: '👤', name: 'Cá Nhân' }
        ]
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

// === CHỨC NĂNG DI CHUYỂN DỮ LIỆU CŨ ===
var isMigrating = false;

function migrateOldData() {
    if (!currentUser) {
        alert('Vui lòng đăng nhập trước khi di chuyển dữ liệu!');
        return;
    }
    if (isMigrating) {
        alert('Đang di chuyển dữ liệu, vui lòng đợi...');
        return;
    }
    if (!confirm('Bạn có muốn di chuyển dữ liệu cũ (từ tài khoản vietnhung) sang tài khoản hiện tại?\n\nLưu ý: Thao tác này sẽ sao chép dữ liệu cũ vào tài khoản của bạn.')) {
        return;
    }

    isMigrating = true;
    var migrationSession = getSessionToken();
    var oldTransactionsCol = db.collection('transactions');
    var oldSettingsDoc = db.collection('settings').doc('appData');
    var userDocRef = db.collection('users').doc(currentUser.uid);
    var migratedTransactions = 0;

    oldSettingsDoc.get().then(function(docSnap) {
        if (!isSessionCurrent(migrationSession)) throw new Error('Session changed');
        if (docSnap.exists) {
            return userDocRef.collection('settings').doc('appData').set(docSnap.data(), { merge: true });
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
            batch.set(newDocRef, doc.data());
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
        alert('Di chuyển dữ liệu thành công! Đã sao chép ' + migratedTransactions + ' giao dịch.');
        if (typeof location !== 'undefined' && typeof location.reload === 'function') location.reload();
    }).catch(function(error) {
        if (!isSessionCurrent(migrationSession)) return;
        isMigrating = false;
        console.error('Lỗi khi di chuyển dữ liệu:', error);
        alert('Có lỗi xảy ra khi di chuyển dữ liệu: ' + error.message);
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
            var email = document.getElementById('login-email').value.trim();
            if (!email) {
                email = prompt('Nhập email của bạn để nhận link đặt lại mật khẩu:');
            }
            if (!email || !email.includes('@')) {
                showAuthError('Vui lòng nhập email hợp lệ!');
                return;
            }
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
                });
        });
    }

    if (loginForm) {
        loginForm.addEventListener('submit', function(e) {
            e.preventDefault();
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
                });
        });
    }

    if (registerForm) {
        registerForm.addEventListener('submit', function(e) {
            e.preventDefault();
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
                    alert('Lỗi khi đăng xuất! Vui lòng thử lại.');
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

        initializeApp();
        if (typeof showLoveToast === 'function') {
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

function switchAppView(viewName) {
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
    if (viewName === 'reports' && reportsDirty && typeof renderReports === 'function') {
        reportsDirty = false;
        renderReports();
    }
}

function resetSessionState() {
    appInitialized = false;
    currentUserData = null;
    transactions = [];
    categories = [];
    sources = [];
    wallets = [];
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
    ['wallet-tabs', 'wallet', 'category', 'source', 'category-list', 'source-list',
        'transaction-list', 'selected-date-summary', 'selected-date-text',
        'edit-category', 'edit-source', 'calendar-month-summary'].forEach(function(id) {
        var element = document.getElementById(id);
        if (element) element.replaceChildren();
    });
    ['edit-wallet-id', 'edit-transaction-id'].forEach(function(id) {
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
    var toggleManageBtn = document.getElementById('toggle-wallet-manage');
    if (toggleManageBtn && typeof toggleManageBtn.setAttribute === 'function') {
        toggleManageBtn.setAttribute('aria-expanded', 'false');
    }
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

    // Handle PWA shortcut ?action=add-expense once ready
    if (ready && !pendingShortcutHandled && typeof window !== 'undefined' && window.location && window.location.search) {
        pendingShortcutHandled = true;
        if (window.location.search.indexOf('action=add-expense') !== -1) {
            openAddTransactionModal();
        }
    }
}

function initializeApp() {
    if (appInitialized || !currentUser) return;
    appInitialized = true;

    setupRealtimeListeners();
    renderCalendar();
    initDatePicker();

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

        var goReportsBtn = document.getElementById('go-to-reports-btn');
        if (goReportsBtn) {
            goReportsBtn.addEventListener('click', function() { switchAppView('reports'); });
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
let wallets = [];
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

    monthSelect.addEventListener('change', updateDaysInMonth);
    yearSelect.addEventListener('change', updateDaysInMonth);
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

function syncSegmentToSelect(selectId) {
    var select = document.getElementById(selectId);
    var segment = document.querySelector('.type-segment[data-sync-select="' + selectId + '"]');
    if (!select || !segment) return;
    segment.querySelectorAll('.type-segment-btn').forEach(function(btn) {
        btn.classList.toggle('active', btn.getAttribute('data-value') === select.value);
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

function setupEnhancedFormControls() {
    // Segmented Chi tiêu / Thu nhập controls
    document.querySelectorAll('.type-segment').forEach(function(segment) {
        var selectId = segment.getAttribute('data-sync-select');
        segment.querySelectorAll('.type-segment-btn').forEach(function(btn) {
            btn.addEventListener('click', function() {
                var select = document.getElementById(selectId);
                if (!select) return;
                select.value = this.getAttribute('data-value');
                syncSegmentToSelect(selectId);
            });
        });
    });

    // Live formatted amount preview
    var addAmount = document.getElementById('amount');
    var addCurrency = document.getElementById('currency');
    if (addAmount) {
        addAmount.addEventListener('input', function() { updateAmountPreview('amount', 'currency', 'add-amount-preview'); });
    }
    if (addCurrency) {
        addCurrency.addEventListener('change', function() { updateAmountPreview('amount', 'currency', 'add-amount-preview'); });
    }

    var editAmount = document.getElementById('edit-amount');
    var editCurrency = document.getElementById('edit-currency');
    if (editAmount) {
        editAmount.addEventListener('input', function() { updateAmountPreview('edit-amount', 'edit-currency', 'edit-amount-preview'); });
    }
    if (editCurrency) {
        editCurrency.addEventListener('change', function() { updateAmountPreview('edit-amount', 'edit-currency', 'edit-amount-preview'); });
    }

    // Quick amount chips in Add modal
    document.querySelectorAll('.quick-amt-chip').forEach(function(chip) {
        chip.addEventListener('click', function() {
            var input = document.getElementById('amount');
            if (!input || input.disabled) return;
            var current = parseFloat(input.value) || 0;
            var addVal = parseFloat(this.getAttribute('data-amt-add'));
            var mulVal = parseFloat(this.getAttribute('data-amt-mul'));
            if (Number.isFinite(addVal)) {
                input.value = current + addVal;
            } else if (Number.isFinite(mulVal) && current > 0) {
                input.value = current * mulVal;
            }
            updateAmountPreview('amount', 'currency', 'add-amount-preview');
            if (!(typeof isTouchViewport === 'function' && isTouchViewport())) {
                input.focus({ preventScroll: true });
            }
        });
    });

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

function setupEventListeners() {
    var addTxForm = document.getElementById('add-transaction-form');
    var addCatForm = document.getElementById('add-category-form');
    var addSrcForm = document.getElementById('add-source-form');
    var addWalletForm = document.getElementById('add-wallet-form');
    var editWalletForm = document.getElementById('edit-wallet-form');
    var editTxForm = document.getElementById('edit-transaction-form');

    if (addTxForm) addTxForm.addEventListener('submit', handleAddTransaction);
    if (addCatForm) addCatForm.addEventListener('submit', handleAddCategory);
    if (addSrcForm) addSrcForm.addEventListener('submit', handleAddSource);
    if (addWalletForm) addWalletForm.addEventListener('submit', handleAddWallet);
    if (editWalletForm) editWalletForm.addEventListener('submit', handleEditWallet);
    if (editTxForm) editTxForm.addEventListener('submit', handleEditTransaction);

    var editWalletModal = document.getElementById('edit-wallet-modal');
    if (editWalletModal) {
        editWalletModal.addEventListener('click', function(e) {
            if (e.target === this) closeEditWalletModal();
        });
    }
    var editTxModal = document.getElementById('edit-transaction-modal');
    if (editTxModal) {
        editTxModal.addEventListener('click', function(e) {
            if (e.target === this) closeEditTransactionModal();
        });
    }
    var addTxModal = document.getElementById('add-transaction-modal');
    if (addTxModal) {
        addTxModal.addEventListener('click', function(e) {
            if (e.target === this) closeAddTransactionModal();
        });
    }
}

// === FAB BUTTON ===
function setupFabButton() {
    var fabBtn = document.getElementById('fab-add-transaction');
    if (!fabBtn) return;
    fabBtn.addEventListener('click', function() { openAddTransactionModal(); });
}

// === ADD TRANSACTION MODAL ===
function openAddTransactionModal(prefillDate) {
    var wSelect = document.getElementById('wallet');
    if (wSelect && currentWallet) {
        wSelect.value = currentWallet;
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

// --- 5. HÀM LẮNG NGHE DỮ LIỆU THỜI GIAN THỰC ---
var transactionsUnsubscribe = null;
var settingsUnsubscribe = null;

var _renderScheduled = false;
function scheduleRender() {
    if (_renderScheduled) return;
    _renderScheduled = true;
    var runner = function() {
        _renderScheduled = false;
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

    transactionsUnsubscribe = transactionsCol.onSnapshot(function(snapshot) {
        if (!isSessionCurrent(token)) return;
        transactions = [];
        snapshot.forEach(function(doc) {
            var data = doc.data();
            if (data.wallet === undefined || data.wallet === null) {
                data.wallet = 'chung';
            }
            transactions.push({ ...data, id: doc.id });
        });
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
            wallets = Array.isArray(data.wallets) ? data.wallets : [
                { id: 'chung', icon: '🏠', name: 'Ví Chung' }
            ];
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
    walletSelect.replaceChildren();
    wallets.forEach(function(wallet) {
        walletSelect.add(new Option(wallet.icon + ' ' + wallet.name, wallet.id));
    });
    walletSelect.value = currentWallet;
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

    walletSelect.value = walletId;
    updateCurrentWalletDisplay();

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

async function deleteWallet(walletId) {
    if (wallets.length <= 1) {
        alert('Phải có ít nhất 1 ví!');
        return;
    }
    var wallet = wallets.find(function(w) { return w.id === walletId; });
    var walletName = wallet ? wallet.icon + ' ' + wallet.name : walletId;
    var transactionCount = transactions.filter(function(t) { return t.wallet === walletId; }).length;
    var confirmMsg = 'Bạn có chắc muốn xóa ví "' + walletName + '"?';
    if (transactionCount > 0) {
        confirmMsg += '\n\nVí này có ' + transactionCount + ' giao dịch. Các giao dịch sẽ không bị xóa nhưng sẽ không hiển thị.';
    }
    if (confirm(confirmMsg)) {
        await runSettingsAction(null, function() {
            return mutateSettings(function(data) {
                var latest = data.wallets || [];
                if (latest.length <= 1) throw new Error('Phải có ít nhất 1 ví.');
                return { wallets: latest.filter(function(w) { return w.id !== walletId; }) };
            });
        });
    }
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
            return {
                wallets: latest.map(function(w) {
                    return w.id === walletId ? Object.assign({}, w, { icon: newIcon, name: newName }) : w;
                })
            };
        });
    }, closeEditWalletModal);
}


// --- 7. TÍNH TOÁN & HIỂN THỊ CHUNG ---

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

// Group financial sums accurately by currency — never adds raw KRW + VND together
function aggregateByCurrency(items) {
    var map = {};
    (items || []).forEach(function(t) {
        var cur = t.currency === 'VND' ? 'VND' : 'KRW';
        if (!map[cur]) map[cur] = { income: 0, expense: 0, net: 0 };
        var amt = Number(t.amount) || 0;
        if (t.type === 'income') map[cur].income += amt;
        else if (t.type === 'expense') map[cur].expense += amt;
        map[cur].net = map[cur].income - map[cur].expense;
    });
    var currencies = ['KRW', 'VND'].filter(function(c) { return Boolean(map[c]); });
    if (!currencies.length) {
        map.KRW = { income: 0, expense: 0, net: 0 };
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
    return transactions.filter(function(t) { return t.wallet === currentWallet; });
}

function showAppToast(message, variant) {
    var container = document.getElementById('app-toast-container');
    if (!container || typeof document.createElement !== 'function') return;
    var toast = document.createElement('div');
    toast.className = 'app-toast' + (variant ? ' is-' + variant : '');
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    toast.addEventListener('click', function() {
        toast.classList.remove('show');
        setTimeout(function() { if (toast.parentNode) toast.remove(); }, 200);
    });
    container.appendChild(toast);
    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(function() { toast.classList.add('show'); });
    } else {
        toast.classList.add('show');
    }
    setTimeout(function() {
        toast.classList.remove('show');
        setTimeout(function() { if (toast.parentNode) toast.remove(); }, 250);
    }, 3000);
}

function calculateSummary() {
    var filteredTransactions = getFilteredTransactions();
    var allAgg = aggregateByCurrency(filteredTransactions);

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

function updateMonthlySummaryBadges(walletTransactions) {
    var year = currentMonth.getFullYear();
    var month = currentMonth.getMonth();
    var monthPrefix = year + '-' + String(month + 1).padStart(2, '0');
    var monthLabel = 'Tháng ' + (month + 1);

    var monthItems = (walletTransactions || getFilteredTransactions()).filter(function(t) {
        return typeof t.date === 'string' && t.date.slice(0, 7) === monthPrefix;
    });
    var monthAgg = aggregateByCurrency(monthItems);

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

    // Fast O(1) highlight swap instead of destroying/rebuilding the entire calendar!
    if (!updateCalendarSelectionVisual(previousDate, dateStr)) {
        renderCalendar();
    }
    renderTransactionsForDate(dateStr);

    // On stacked mobile layouts, gently scroll detail into view if off-screen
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

    // Sort newest created first within the same date
    dayTransactions.sort(function(a, b) {
        return (getTransactionTimestamp(b) - getTransactionTimestamp(a))
            || String(b.id || '').localeCompare(String(a.id || ''));
    });

    if (summaryEl) {
        summaryEl.replaceChildren();
        if (dayTransactions.length > 0) {
            var agg = aggregateByCurrency(dayTransactions);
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
    var card = document.createElement('div');
    card.className = 'transaction-card ' + (transaction.type === 'income' ? 'income' : 'expense');

    var icon = document.createElement('div');
    icon.className = 'transaction-icon';
    icon.textContent = transaction.type === 'income' ? '↗' : '↘';
    icon.setAttribute('aria-hidden', 'true');
    card.appendChild(icon);

    var details = document.createElement('div');
    details.className = 'transaction-details';
    var description = document.createElement('div');
    description.className = 'transaction-description';
    description.textContent = transaction.description || 'Không có mô tả';
    details.appendChild(description);

    var meta = document.createElement('div');
    meta.className = 'transaction-meta';
    var metadata = [transaction.category, transaction.source];
    if (includeDate) metadata.unshift(transaction.date);
    metadata.forEach(function(value) {
        var span = document.createElement('span');
        span.textContent = value || 'Chưa phân loại';
        meta.appendChild(span);
    });
    details.appendChild(meta);
    card.appendChild(details);

    var amount = document.createElement('div');
    amount.className = 'transaction-amount';
    amount.textContent = (transaction.type === 'income' ? '+' : '-') + formatCurrency(transaction.amount, transaction.currency);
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
        if (!confirm('Bạn có chắc muốn xóa giao dịch này?')) return;
        var collection = getUserTransactionsCol();
        if (!collection) return;
        deleteButton.disabled = true;
        collection.doc(transaction.id).delete().then(function() {
            if (isSessionCurrent(session)) showAppToast('Đã xóa giao dịch.', 'success');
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
    document.getElementById('edit-date-month').addEventListener('change', updateEditDaysInMonth);
    document.getElementById('edit-date-year').addEventListener('change', updateEditDaysInMonth);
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

    var editCategorySelect = document.getElementById('edit-category');
    var editSourceSelect = document.getElementById('edit-source');
    editCategorySelect.required = Boolean(transaction.category);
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

    document.getElementById('edit-transaction-id').value = transactionId;
    document.getElementById('edit-type').value = transaction.type;
    document.getElementById('edit-amount').value = transaction.amount;
    document.getElementById('edit-currency').value = transaction.currency || 'KRW';
    document.getElementById('edit-description').value = transaction.description;
    document.getElementById('edit-category').value = transaction.category || '';
    document.getElementById('edit-source').value = transaction.source || '';

    var dateParts = transaction.date.split('-');
    ensureDateYearOption(document.getElementById('edit-date-year'), Number(dateParts[0]));
    document.getElementById('edit-date-year').value = parseInt(dateParts[0], 10);
    document.getElementById('edit-date-month').value = parseInt(dateParts[1], 10);
    updateEditDaysInMonth();
    document.getElementById('edit-date-day').value = parseInt(dateParts[2], 10);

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
    var day = document.getElementById('edit-date-day').value;
    var month = document.getElementById('edit-date-month').value;
    var year = document.getElementById('edit-date-year').value;
    var dateStr = year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');

    var updatedData = {
        type: document.getElementById('edit-type').value,
        date: dateStr,
        amount: parseFloat(document.getElementById('edit-amount').value),
        currency: document.getElementById('edit-currency').value || 'KRW',
        description: document.getElementById('edit-description').value,
        category: document.getElementById('edit-category').value,
        source: document.getElementById('edit-source').value,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };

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
        await transactionsCol.doc(transactionId).update(updatedData);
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
    var selectedCategory = categorySelect.value;
    var selectedSource = sourceSelect.value;
    categorySelect.replaceChildren();
    categories.forEach(function(cat) {
        categorySelect.add(new Option(cat, cat));
    });
    if (selectedCategory) {
        if (!categories.includes(selectedCategory)) categorySelect.add(new Option(selectedCategory + ' (đã chọn)', selectedCategory));
        categorySelect.value = selectedCategory;
    }

    sourceSelect.replaceChildren();
    sources.forEach(function(src) {
        sourceSelect.add(new Option(src, src));
    });
    if (selectedSource) {
        if (!sources.includes(selectedSource)) sourceSelect.add(new Option(selectedSource + ' (đã chọn)', selectedSource));
        sourceSelect.value = selectedSource;
    }
}

function renderTags() {
    var categoryList = document.getElementById('category-list');
    var sourceList = document.getElementById('source-list');
    if (categoryList) {
        categoryList.replaceChildren();
        categories.forEach(function(cat) {
            categoryList.appendChild(createTagElement(cat, 'category'));
        });
    }
    if (sourceList) {
        sourceList.replaceChildren();
        sources.forEach(function(src) {
            sourceList.appendChild(createTagElement(src, 'source'));
        });
    }
}

function createTagElement(name, type) {
    var tag = document.createElement('span');
    tag.textContent = name;
    var removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.textContent = '×';
    removeButton.className = 'remove-tag';
    removeButton.setAttribute('aria-label', 'Xóa ' + name);
    removeButton.setAttribute('data-name', name);
    removeButton.setAttribute('data-type', type);
    removeButton.addEventListener('click', function() {
        var tagName = this.getAttribute('data-name');
        var tagType = this.getAttribute('data-type');
        if (confirm('Bạn có chắc muốn xóa "' + tagName + '"?')) {
            if (tagType === 'category') removeSettingValue('categories', tagName);
            else removeSettingValue('sources', tagName);
        }
    });
    tag.appendChild(removeButton);
    return tag;
}


// --- 8. LOGIC THÊM / XÓA GIAO DỊCH ---

async function handleAddTransaction(e) {
    e.preventDefault();
    if (transactionSaveState.add || !settingsReady || !transactionsReady) return;

    var transactionsCol = getUserTransactionsCol();
    if (!transactionsCol) {
        setTransactionStatus('transaction-save-status', 'Lỗi: Vui lòng đăng nhập lại!', true);
        return;
    }

    var newTransaction = {
        wallet: document.getElementById('wallet').value,
        type: document.getElementById('type').value,
        date: getSelectedDate(),
        amount: parseFloat(document.getElementById('amount').value),
        currency: (document.getElementById('currency') && document.getElementById('currency').value) || 'KRW',
        description: document.getElementById('description').value,
        category: document.getElementById('category').value,
        source: document.getElementById('source').value,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };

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
        await transactionsCol.add(newTransaction);
        if (!isSessionCurrent(session)) return;
        var savedDate = selectedDate;
        e.target.reset();
        initDatePicker();
        if (savedDate && typeof setSelectedDate === 'function') setSelectedDate(savedDate);
        document.getElementById('wallet').value = currentWallet;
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
    var focusedDate = calendarGrid.contains(document.activeElement) ? document.activeElement.getAttribute('data-date') : null;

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
        if (!dailySummary[day][cur]) dailySummary[day][cur] = { income: 0, expense: 0 };
        var amt = Number(t.amount) || 0;
        if (t.type === 'income') dailySummary[day][cur].income += amt;
        else if (t.type === 'expense') dailySummary[day][cur].expense += amt;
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
// 💕 LỜI NHẮN YÊU THƯƠNG (80 lời nhắn cho vợ yêu)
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
// 🌸☀️🍁❄️ THEME SYSTEM — 4 MÙA HÀN QUỐC (ZERO-LAG)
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

var currentTheme = 'spring';
var particleContainer = null;

function isSeasonEffectsEnabled() {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
        && localStorage.getItem('app_season_effects') === 'true';
}

function detectSeason() {
    var month = new Date().getMonth();
    if (month >= 2 && month <= 4) return 'spring';
    if (month >= 5 && month <= 7) return 'summer';
    if (month >= 8 && month <= 10) return 'autumn';
    return 'winter';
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

    // Tiny fixed pool of 8 GPU-only nodes — ZERO setInterval, ZERO DOM churn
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
    var metaTheme = document.querySelector && document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', THEME_COLORS[theme]);

    var btn = document.getElementById('theme-switcher-btn');
    if (btn) btn.textContent = THEME_ICONS[theme];

    if (typeof document.querySelectorAll === 'function') {
        document.querySelectorAll('.theme-option, .theme-preview-card').forEach(function(opt) {
            opt.classList.toggle('active', opt.getAttribute('data-theme') === theme);
        });
    }
    renderSeasonParticles(theme);
}

function initThemeSystem() {
    var saved = (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function')
        ? localStorage.getItem('app_theme')
        : null;
    applyTheme(saved || detectSeason());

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
                if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
                    localStorage.setItem('app_theme', theme);
                }
                if (menu) menu.classList.remove('show');
                if (btn) btn.setAttribute('aria-expanded', 'false');
            });
        });
    }

    var effectsToggle = document.getElementById('season-effects-toggle');
    if (effectsToggle) {
        effectsToggle.checked = isSeasonEffectsEnabled();
        effectsToggle.addEventListener('change', function() {
            if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
                localStorage.setItem('app_season_effects', this.checked ? 'true' : 'false');
            }
            renderSeasonParticles(currentTheme);
        });
    }
}

document.addEventListener('DOMContentLoaded', initThemeSystem);

// Apply saved theme immediately before paint to prevent theme flash
(function() {
    if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function' && document.documentElement) {
        var saved = localStorage.getItem('app_theme');
        if (saved) document.documentElement.setAttribute('data-theme', saved);
    }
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
