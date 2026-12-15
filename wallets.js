// Settings edits are applied to the latest server snapshot on every retry.
var pendingWalletSelection = null;
var walletDrag = null;
var walletOrderSaving = false;
var modalReturnFocus = new Map();

function resetWalletUiState() {
    pendingWalletSelection = null;
    walletOrderSaving = false;
    cancelWalletDrag();
    modalReturnFocus.clear();
    announceWalletOrder('');
}

function isBrowserOffline() {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function awaitWithOfflineQueue(promise, timeoutMs) {
    if (!isBrowserOffline()) return promise;
    var ms = timeoutMs || 450;
    return new Promise(function(resolve, reject) {
        var settled = false;
        var timer = setTimeout(function() {
            if (!settled) {
                settled = true;
                resolve({ queuedOffline: true });
            }
        }, ms);
        Promise.resolve(promise).then(function(res) {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                resolve(res);
            }
        }, function(err) {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                reject(err);
            }
        });
    });
}

async function mutateSettings(mutator) {
    var token = getSessionToken();
    if (!settingsReady || !transactionsReady || !isSessionCurrent(token)) {
        throw new Error('Vui lòng đợi dữ liệu tải xong.');
    }
    var ref = getUserSettingsDoc();
    if (isBrowserOffline() && typeof ref.set === 'function') {
        var fallbackData = {
            categories: Array.isArray(categories) ? categories.slice() : [],
            sources: Array.isArray(sources) ? sources.slice() : [],
            wallets: Array.isArray(wallets) ? wallets.slice() : [],
            members: typeof members !== 'undefined' && Array.isArray(members) ? members.slice() : [],
            budgets: typeof budgets !== 'undefined' && budgets ? Object.assign({}, budgets) : {},
            recurring: typeof recurringTemplates !== 'undefined' && Array.isArray(recurringTemplates) ? recurringTemplates.slice() : []
        };
        var offlinePatch = mutator(fallbackData);
        if (offlinePatch) {
            await awaitWithOfflineQueue(ref.set(offlinePatch, { merge: true }));
        }
        return;
    }
    return db.runTransaction(async function(transaction) {
        var snapshot = await transaction.get(ref);
        if (!isSessionCurrent(token)) throw new Error('Phiên đăng nhập đã thay đổi.');
        if (!snapshot.exists) throw new Error('Chưa tải được cài đặt. Vui lòng thử lại.');
        var patch = mutator(snapshot.data());
        if (patch) transaction.update(ref, patch);
    });
}

function showSettingsStatus(message, error) {
    var status = document.getElementById('app-status');
    if (status) {
        status.hidden = false;
        status.dataset.state = 'mutation';
        status.textContent = message;
        status.classList.toggle('status-error', Boolean(error));
    }
}

async function runSettingsAction(form, action, onSuccess) {
    if (form && form.dataset.saving === 'true') return false;
    var token = getSessionToken();
    if (!isSessionCurrent(token)) return false;
    if (form) {
        form.dataset.saving = 'true';
        Array.from(form.elements).forEach(function(control) { control.disabled = true; });
    }
    showSettingsStatus('Đang lưu thay đổi…');
    try {
        await action();
        if (!isSessionCurrent(token)) return false;
        showSettingsStatus(isBrowserOffline() ? 'Đã lưu tạm (sẽ tự đồng bộ khi có mạng).' : 'Đã lưu thay đổi.');
        if (onSuccess) onSuccess();
        return true;
    } catch (error) {
        if (isSessionCurrent(token)) {
            pendingWalletSelection = null;
            showSettingsStatus('Không lưu được: ' + error.message, true);
            if (typeof showAppToast === 'function') {
                showAppToast('Không lưu được: ' + error.message, 'error');
            }
        }
        return false;
    } finally {
        if (form && isSessionCurrent(token)) {
            delete form.dataset.saving;
            Array.from(form.elements).forEach(function(control) { control.disabled = false; });
            updateAppReadiness();
        }
    }
}

function normalizeTagCompare(val) {
    return String(val || '').trim().toLocaleLowerCase('vi');
}

async function addSettingValue(field, value, form) {
    var trimmed = String(value || '').trim();
    if (!trimmed) return false;
    return runSettingsAction(form, function() {
        return mutateSettings(function(data) {
            var values = Array.isArray(data[field]) ? data[field] : [];
            var targetNorm = normalizeTagCompare(trimmed);
            var exists = values.some(function(item) {
                return normalizeTagCompare(item) === targetNorm;
            });
            if (exists) {
                throw new Error('"' + trimmed + '" đã tồn tại trong danh sách.');
            }
            var patch = {};
            patch[field] = values.concat(trimmed);
            return patch;
        });
    }, function() {
        if (form && typeof form.reset === 'function') form.reset();
        if (typeof showAppToast === 'function') showAppToast('Đã thêm "' + trimmed + '".', 'success');
    });
}

async function removeSettingValue(field, value) {
    return runSettingsAction(null, function() {
        return mutateSettings(function(data) {
            var patch = {};
            patch[field] = (data[field] || []).filter(function(item) { return item !== value; });
            return patch;
        });
    }, function() {
        if (typeof showAppToast === 'function') showAppToast('Đã xóa "' + value + '".', 'success');
    });
}

async function batchUpdateTransactionsField(filterFn, buildUpdateFn) {
    var col = typeof getUserTransactionsCol === 'function' ? getUserTransactionsCol() : null;
    if (!col || !Array.isArray(transactions)) return 0;
    var targets = transactions.filter(filterFn);
    if (!targets.length) return 0;

    if (typeof db.batch !== 'function') {
        for (var i = 0; i < targets.length; i++) {
            var patch = buildUpdateFn(targets[i]);
            if (patch === null) {
                await awaitWithOfflineQueue(col.doc(targets[i].id).delete());
            } else {
                await awaitWithOfflineQueue(col.doc(targets[i].id).update(patch));
            }
        }
        return targets.length;
    }

    var batch = db.batch();
    var countInBatch = 0;
    var commits = [];
    targets.forEach(function(tx) {
        var ref = col.doc(tx.id);
        var patch = buildUpdateFn(tx);
        if (patch === null) {
            batch.delete(ref);
        } else {
            batch.update(ref, patch);
        }
        countInBatch++;
        if (countInBatch >= 450) {
            commits.push(awaitWithOfflineQueue(batch.commit()));
            batch = db.batch();
            countInBatch = 0;
        }
    });
    if (countInBatch > 0) {
        commits.push(awaitWithOfflineQueue(batch.commit()));
    }
    await Promise.all(commits);
    return targets.length;
}

async function renameSettingValue(field, txField, oldName, newName, migrateExisting, form) {
    var trimmed = String(newName || '').trim();
    if (!trimmed || trimmed === oldName) return false;
    var updatedTxCount = 0;
    return runSettingsAction(form, async function() {
        await mutateSettings(function(data) {
            var values = Array.isArray(data[field]) ? data[field] : [];
            var targetNorm = normalizeTagCompare(trimmed);
            var oldNorm = normalizeTagCompare(oldName);
            var replaced = [];
            var seen = new Set();
            values.forEach(function(item) {
                var nextVal = normalizeTagCompare(item) === oldNorm ? trimmed : item;
                var norm = normalizeTagCompare(nextVal);
                if (!seen.has(norm)) {
                    seen.add(norm);
                    replaced.push(nextVal);
                }
            });
            if (!seen.has(targetNorm)) replaced.push(trimmed);
            var patch = {};
            patch[field] = replaced;

            // Also rename inside recurring templates if applicable
            if (txField && Array.isArray(data.recurring)) {
                patch.recurring = data.recurring.map(function(tpl) {
                    if (tpl && tpl[txField] === oldName) {
                        var copy = Object.assign({}, tpl);
                        copy[txField] = trimmed;
                        return copy;
                    }
                    return tpl;
                });
            }
            return patch;
        });

        if (migrateExisting && txField) {
            updatedTxCount = await batchUpdateTransactionsField(
                function(tx) { return tx[txField] === oldName; },
                function() {
                    var patch = {};
                    patch[txField] = trimmed;
                    return patch;
                }
            );
        }
    }, function() {
        if (typeof showAppToast === 'function') {
            var extra = updatedTxCount > 0 ? (' (đã cập nhật ' + updatedTxCount + ' giao dịch)') : '';
            showAppToast('Đã đổi "' + oldName + '" → "' + trimmed + '"' + extra + '.', 'success');
        }
    });
}

function createWalletAction(className, text, label, action) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = text;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.dataset.action = action;
    return button;
}

function focusWalletAction(id, action) {
    var item = Array.from(walletTabsContainer.children).find(function(node) { return node.dataset.wallet === id; });
    if (item) {
        var button = Array.from(item.querySelectorAll('button')).find(function(node) { return node.dataset.action === action; });
        if (button) button.focus({ preventScroll: true });
    }
}

function announceWalletOrder(message) {
    var status = document.getElementById('wallet-reorder-status');
    if (status) status.textContent = message;
}

// Move only the requested wallet relative to an anchor; preserve concurrent additions/edits.
function moveWalletInList(latest, id, anchorId, after) {
    var moved = latest.find(function(wallet) { return wallet.id === id; });
    if (!moved || id === anchorId) return latest;
    var rest = latest.filter(function(wallet) { return wallet.id !== id; });
    var anchor = rest.findIndex(function(wallet) { return wallet.id === anchorId; });
    if (anchor < 0) return latest;
    rest.splice(anchor + (after ? 1 : 0), 0, moved);
    return rest;
}

async function reorderWallet(id, anchorId, after) {
    if (walletOrderSaving) return;
    var token = getSessionToken();
    walletOrderSaving = true;
    announceWalletOrder('Đang lưu thứ tự ví…');
    var saved = await runSettingsAction(null, function() {
        return mutateSettings(function(data) {
            return { wallets: moveWalletInList(data.wallets || [], id, anchorId, after) };
        });
    });
    if (isSessionCurrent(token)) {
        walletOrderSaving = false;
        announceWalletOrder(saved ? 'Đã lưu thứ tự ví.' : 'Không lưu được thứ tự ví. Vui lòng thử lại.');
        focusWalletAction(id, 'move');
    }
}

function handleWalletMoveKey(event, id) {
    var index = wallets.findIndex(function(wallet) { return wallet.id === id; });
    var destination;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') destination = index - 1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') destination = index + 1;
    if (event.key === 'Home') destination = 0;
    if (event.key === 'End') destination = wallets.length - 1;
    if (destination === undefined) return;
    event.preventDefault();
    if (destination < 0 || destination >= wallets.length || destination === index) return;
    reorderWallet(id, wallets[destination].id, destination > index);
}

function startWalletDrag(event, id) {
    if (event.button !== 0 || walletOrderSaving || !settingsReady || !transactionsReady) return;
    cancelWalletDrag();
    var handle = event.currentTarget;
    walletDrag = { id: id, handle: handle, pointerId: event.pointerId, x: event.clientX, y: event.clientY,
        anchorId: null, after: false, moved: false, token: getSessionToken() };
    handle.setPointerCapture(event.pointerId);
    document.addEventListener('pointermove', moveWalletDrag, { passive: false });
    document.addEventListener('pointerup', finishWalletDrag);
    document.addEventListener('pointercancel', cancelWalletDrag);
    document.addEventListener('keydown', cancelWalletDragOnEscape);
}

function moveWalletDrag(event) {
    if (!walletDrag || event.pointerId !== walletDrag.pointerId) return;
    if (!isSessionCurrent(walletDrag.token)) { cancelWalletDrag(); return; }
    if (!walletDrag.moved && Math.hypot(event.clientX - walletDrag.x, event.clientY - walletDrag.y) < 6) return;
    event.preventDefault();
    walletDrag.moved = true;
    walletDrag.handle.closest('.wallet-item').classList.add('is-dragging');
    var hit = document.elementFromPoint(event.clientX, event.clientY);
    var target = hit && hit.closest('.wallet-item');
    walletTabsContainer.querySelectorAll('.is-drop-target').forEach(function(item) { item.classList.remove('is-drop-target'); });
    walletDrag.anchorId = null;
    if (target && walletTabsContainer.contains(target) && target.dataset.wallet !== walletDrag.id) {
        walletDrag.anchorId = target.dataset.wallet;
        var rect = target.getBoundingClientRect();
        var singleColumn = rect.width >= walletTabsContainer.clientWidth * 0.85;
        walletDrag.after = singleColumn ? event.clientY >= rect.top + rect.height / 2 : event.clientX >= rect.left + rect.width / 2;
        target.classList.add('is-drop-target');
        target.dataset.dropPosition = walletDrag.after ? 'after' : 'before';
        announceWalletOrder((walletDrag.after ? 'Đặt sau ' : 'Đặt trước ') + getWalletName(walletDrag.anchorId));
    }
}

function finishWalletDrag(event) {
    if (!walletDrag || event.pointerId !== walletDrag.pointerId) return;
    var drag = walletDrag;
    cancelWalletDrag();
    if (drag.moved && drag.anchorId !== null && isSessionCurrent(drag.token)) {
        reorderWallet(drag.id, drag.anchorId, drag.after);
    }
}

function cancelWalletDragOnEscape(event) {
    if (event.key === 'Escape') cancelWalletDrag();
}

function cancelWalletDrag() {
    if (walletDrag && walletDrag.handle.hasPointerCapture(walletDrag.pointerId)) {
        walletDrag.handle.releasePointerCapture(walletDrag.pointerId);
    }
    walletDrag = null;
    document.removeEventListener('pointermove', moveWalletDrag);
    document.removeEventListener('pointerup', finishWalletDrag);
    document.removeEventListener('pointercancel', cancelWalletDrag);
    document.removeEventListener('keydown', cancelWalletDragOnEscape);
    if (walletTabsContainer && typeof walletTabsContainer.querySelectorAll === 'function') {
        walletTabsContainer.querySelectorAll('.is-dragging, .is-drop-target').forEach(function(item) {
            item.classList.remove('is-dragging', 'is-drop-target');
            delete item.dataset.dropPosition;
        });
    }
}

function isTouchViewport() {
    if (typeof window === 'undefined') return false;
    var coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    return coarse || ('ontouchstart' in window && window.innerWidth < 900);
}

function showAppModal(id) {
    var modal = document.getElementById(id);
    if (!modal) return;
    var active = document.activeElement;
    var walletItem = active && typeof active.closest === 'function' ? active.closest('.wallet-item') : null;
    var transactionList = active && typeof active.closest === 'function' ? active.closest('#report-results, #transaction-list') : null;
    modalReturnFocus.set(id, {
        element: active,
        walletId: walletItem ? walletItem.dataset.wallet : null,
        action: active && active.dataset ? active.dataset.action : null,
        transactionId: active && active.dataset ? active.dataset.transactionId : null,
        listId: transactionList && transactionList.id
    });
    modal.style.display = 'flex';
    document.body.classList.add('modal-open');
    // On mobile touch screens, focus the modal container instead of an input so the virtual keyboard & Safari zoom don't pop up unexpectedly
    if (isTouchViewport()) {
        modal.focus({ preventScroll: true });
    } else {
        var first = modal.querySelector('input:not([type="hidden"]):not(:disabled), select:not(.visually-hidden):not(:disabled), button:not(:disabled)');
        if (first) first.focus({ preventScroll: true });
    }
}

function hideAppModal(id, restoreFocus) {
    var modal = document.getElementById(id);
    if (!modal) return;
    modal.style.display = 'none';
    var previous = modalReturnFocus.get(id);
    modalReturnFocus.delete(id);
    if (!Array.from(document.querySelectorAll('.modal-overlay')).some(function(item) { return item.style.display === 'flex'; })) {
        document.body.classList.remove('modal-open');
    }
    if (restoreFocus !== false && previous) {
        if (previous.element && previous.element.isConnected && !previous.element.disabled) {
            previous.element.focus({ preventScroll: true });
        } else if (previous.walletId !== null) {
            focusWalletAction(previous.walletId, previous.action);
        } else if (previous.transactionId && previous.listId) {
            var list = document.getElementById(previous.listId);
            var replacement = list && Array.from(list.querySelectorAll('.edit-btn')).find(function(button) {
                return button.dataset.transactionId === previous.transactionId;
            });
            if (replacement) replacement.focus({ preventScroll: true });
            else if (list) {
                list.tabIndex = -1;
                list.focus({ preventScroll: true });
            }
        }
    }
}

document.addEventListener('keydown', function(event) {
    var modals = Array.from(document.querySelectorAll('.modal-overlay')).filter(function(item) { return item.style.display === 'flex'; });
    var modal = modals[modals.length - 1];
    if (!modal) return;
    if (event.key === 'Escape') {
        event.preventDefault();
        hideAppModal(modal.id);
    } else if (event.key === 'Tab') {
        var controls = Array.from(modal.querySelectorAll('button:not(:disabled), input:not([type="hidden"]):not(:disabled), select:not(.visually-hidden):not(:disabled), [tabindex="0"]')).filter(function(el) {
            return !el.closest('[hidden]');
        });
        if (!controls.length) { event.preventDefault(); return; }
        var first = controls[0];
        var last = controls[controls.length - 1];
        if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
            event.preventDefault(); last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
            event.preventDefault(); first.focus();
        }
    }
});
