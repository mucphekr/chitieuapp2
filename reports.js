// Reports use the same in-memory snapshot and wallet as the calendar.
var reportState = createReportState();
var reportDom = null;
var reportChoiceKeys = { category: '', source: '', member: '' };

function createReportState() {
    return {
        query: '',
        type: '',
        category: '',
        source: '',
        member: '',
        period: 'month',
        month: localDateString(new Date()).slice(0, 7),
        start: '',
        end: '',
        page: 1,
        pageSize: 20,
        wallet: null,
        chartCurrency: 'KRW'
    };
}

function normalizeReportText(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/đ/g, 'd');
}

function getTransactionSearchText(transaction) {
    var raw = [
        transaction.description,
        transaction.category,
        transaction.source,
        transaction.member,
        transaction.amount,
        transaction.date
    ].join(' ');
    if (transaction._searchRaw === raw && typeof transaction._searchNorm === 'string') {
        return transaction._searchNorm;
    }
    var norm = normalizeReportText(raw);
    try {
        transaction._searchRaw = raw;
        transaction._searchNorm = norm;
    } catch (_) {}
    return norm;
}

function getReportTransactions(items, filters) {
    items = items || getFilteredTransactions();
    filters = filters || reportState;
    var query = normalizeReportText(filters.query).trim();
    if (filters.period === 'custom' && filters.start && filters.end && filters.start > filters.end) return [];
    if (filters.period === 'month' && !/^\d{4}-\d{2}$/.test(filters.month || '')) return [];
    return items.filter(function(transaction) {
        if (filters.type && transaction.type !== filters.type) return false;
        if (filters.category && transaction.category !== filters.category) return false;
        if (filters.source && transaction.source !== filters.source) return false;
        if (filters.member && (transaction.member || '') !== filters.member) return false;
        if (filters.period === 'month' && String(transaction.date || '').slice(0, 7) !== filters.month) return false;
        if (filters.period === 'custom' && filters.start && transaction.date < filters.start) return false;
        if (filters.period === 'custom' && filters.end && transaction.date > filters.end) return false;
        return !query || getTransactionSearchText(transaction).includes(query);
    }).slice().sort(function(a, b) {
        return String(b.date || '').localeCompare(String(a.date || '')) || String(b.id || '').localeCompare(String(a.id || ''));
    });
}

function reportElement(tag, className, text) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

function getMonthKeyOffset(monthOffset, baseYearMonth) {
    var y, m;
    if (baseYearMonth && /^\d{4}-\d{2}$/.test(baseYearMonth)) {
        var parts = baseYearMonth.split('-');
        y = parseInt(parts[0], 10);
        m = parseInt(parts[1], 10) - 1;
    } else {
        var now = new Date();
        y = now.getFullYear();
        m = now.getMonth();
    }
    var target = new Date(y, m + monthOffset, 1);
    return target.getFullYear() + '-' + String(target.getMonth() + 1).padStart(2, '0');
}

function initializeReports() {
    var section = document.getElementById('reports-section');
    if (!section || reportDom) return;
    var contentContainer = document.getElementById('reports-content') || section;

    var toolbar = reportElement('div', 'report-toolbar');
    var walletLabel = reportElement('p', 'report-wallet');
    toolbar.appendChild(walletLabel);
    contentContainer.appendChild(toolbar);

    // Quick period chips
    var quickPeriods = reportElement('div', 'report-quick-periods');
    quickPeriods.setAttribute('role', 'group');
    quickPeriods.setAttribute('aria-label', 'Chọn nhanh kỳ thống kê');
    var quickButtons = [];
    [
        { key: 'this-month', label: 'Tháng này' },
        { key: 'last-month', label: 'Tháng trước' },
        { key: 'all', label: 'Toàn bộ' },
        { key: 'custom', label: 'Khoảng ngày' }
    ].forEach(function(item) {
        var btn = reportElement('button', 'period-chip', item.label);
        btn.type = 'button';
        btn.dataset.quickPeriod = item.key;
        btn.addEventListener('click', function() {
            if (item.key === 'this-month') {
                reportState.period = 'month';
                reportState.month = getMonthKeyOffset(0);
            } else if (item.key === 'last-month') {
                reportState.period = 'month';
                reportState.month = getMonthKeyOffset(-1);
            } else if (item.key === 'all') {
                reportState.period = 'all';
            } else {
                reportState.period = 'custom';
            }
            reportState.page = 1;
            renderReports();
        });
        quickPeriods.appendChild(btn);
        quickButtons.push(btn);
    });
    contentContainer.appendChild(quickPeriods);

    var filters = reportElement('form', 'report-filters');
    filters.setAttribute('aria-label', 'Bộ lọc giao dịch');
    filters.addEventListener('submit', function(event) { event.preventDefault(); });
    contentContainer.appendChild(filters);

    reportDom = {
        section: section,
        contentContainer: contentContainer,
        filters: filters,
        walletLabel: walletLabel,
        quickButtons: quickButtons,
        inputs: {},
        fields: {}
    };

    function field(name, title, type, options) {
        var wrapper = reportElement('div', 'report-field');
        var label = reportElement('label', '', title);
        label.htmlFor = 'report-' + name;
        var input = document.createElement(options ? 'select' : 'input');
        input.id = 'report-' + name;
        input.name = name;
        if (!options) input.type = type;
        if (options) options.forEach(function(option) { input.add(new Option(option[1], option[0])); });
        if (name === 'query') input.placeholder = 'Tìm mô tả, danh mục, thành viên, số tiền...';
        wrapper.appendChild(label);
        wrapper.appendChild(input);
        filters.appendChild(wrapper);
        reportDom.inputs[name] = input;
        reportDom.fields[name] = wrapper;
        input.addEventListener(options ? 'change' : 'input', function() {
            reportState[name] = input.value;
            reportState.page = 1;
            renderReports();
        });
    }

    field('query', 'Tìm kiếm', 'search');
    field('period', 'Kỳ thống kê', null, [['month', 'Theo tháng'], ['all', 'Toàn bộ thời gian'], ['custom', 'Khoảng ngày']]);
    field('month', 'Tháng', 'month');
    field('start', 'Từ ngày', 'date');
    field('end', 'Đến ngày', 'date');
    field('type', 'Loại giao dịch', null, [['', 'Tất cả'], ['income', 'Thu nhập'], ['expense', 'Chi tiêu'], ['transfer', 'Chuyển ví']]);
    field('category', 'Danh mục', null, [['', 'Tất cả danh mục']]);
    field('source', 'Nguồn tiền', null, [['', 'Tất cả nguồn tiền']]);
    field('member', 'Thành viên', null, [['', 'Tất cả thành viên']]);

    var reset = reportElement('button', 'report-reset', 'Đặt lại bộ lọc');
    reset.type = 'button';
    reset.addEventListener('click', function() {
        reportState = createReportState();
        syncReportInputs();
        renderReports();
    });
    filters.appendChild(reset);

    // Status + Export bar
    var statusRow = reportElement('div', 'report-status-row');
    reportDom.status = reportElement('p', 'report-status');
    reportDom.status.setAttribute('role', 'status');
    reportDom.status.setAttribute('aria-live', 'polite');
    statusRow.appendChild(reportDom.status);

    reportDom.exportBtn = reportElement('button', 'report-export-btn', '📥 Tải CSV (theo bộ lọc)');
    reportDom.exportBtn.type = 'button';
    reportDom.exportBtn.title = 'Xuất kết quả đang lọc ra file CSV (mở được bằng Excel)';
    reportDom.exportBtn.addEventListener('click', function() { exportCSV(); });
    statusRow.appendChild(reportDom.exportBtn);
    contentContainer.appendChild(statusRow);

    reportDom.totals = reportElement('div', 'report-totals');
    contentContainer.appendChild(reportDom.totals);

    // 6-Month Income vs Expense Trend Bar Chart
    reportDom.trendSection = reportElement('div', 'report-trend-section');
    reportDom.trendSection.style.display = 'none';
    var trendHead = reportElement('div', 'chart-head-row');
    reportDom.trendTitle = reportElement('h3', '', 'Xu hướng Thu - Chi 6 tháng');
    trendHead.appendChild(reportDom.trendTitle);

    var trendRight = reportElement('div', 'trend-legend');
    var incLeg = reportElement('span', '');
    incLeg.appendChild(reportElement('span', 'trend-legend-dot income'));
    incLeg.appendChild(reportElement('span', '', 'Thu'));
    var expLeg = reportElement('span', '');
    expLeg.appendChild(reportElement('span', 'trend-legend-dot expense'));
    expLeg.appendChild(reportElement('span', '', 'Chi'));
    trendRight.appendChild(incLeg);
    trendRight.appendChild(expLeg);
    reportDom.trendCurrencyTabs = reportElement('div', 'chart-currency-tabs');
    trendRight.appendChild(reportDom.trendCurrencyTabs);
    trendHead.appendChild(trendRight);
    reportDom.trendSection.appendChild(trendHead);

    reportDom.trendBars = reportElement('div', 'trend-bars-grid');
    reportDom.trendSection.appendChild(reportDom.trendBars);
    contentContainer.appendChild(reportDom.trendSection);

    // Analytics Grid: Donut chart (Left) + Category Breakdown (Right)
    var analyticsGrid = reportElement('div', 'report-analytics-grid');
    reportDom.chartSection = reportElement('div', 'report-chart-section');
    reportDom.chartSection.style.display = 'none';
    var chartHead = reportElement('div', 'chart-head-row');
    reportDom.chartTitle = reportElement('h3', '', 'Cơ cấu chi tiêu theo danh mục');
    chartHead.appendChild(reportDom.chartTitle);
    reportDom.chartCurrencyTabs = reportElement('div', 'chart-currency-tabs');
    chartHead.appendChild(reportDom.chartCurrencyTabs);
    reportDom.chartSection.appendChild(chartHead);

    var pieLayout = reportElement('div', 'pie-chart-layout');
    reportDom.chartContainer = reportElement('div', 'pie-chart-container');
    pieLayout.appendChild(reportDom.chartContainer);
    reportDom.chartLegend = reportElement('div', 'pie-chart-legend');
    pieLayout.appendChild(reportDom.chartLegend);
    reportDom.chartSection.appendChild(pieLayout);
    analyticsGrid.appendChild(reportDom.chartSection);

    reportDom.breakdown = reportElement('div', 'report-breakdown');
    analyticsGrid.appendChild(reportDom.breakdown);
    contentContainer.appendChild(analyticsGrid);

    reportDom.results = reportElement('div', 'report-results');
    reportDom.results.id = 'report-results';
    reportDom.results.setAttribute('aria-label', 'Kết quả tra cứu giao dịch');
    contentContainer.appendChild(reportDom.results);

    reportDom.pagination = reportElement('nav', 'report-pagination');
    reportDom.pagination.setAttribute('aria-label', 'Phân trang giao dịch');
    reportDom.previous = reportElement('button', '', '← Trang trước');
    reportDom.next = reportElement('button', '', 'Trang sau →');
    reportDom.pageLabel = reportElement('span', 'report-page-label');
    reportDom.pageLabel.setAttribute('aria-live', 'polite');
    [reportDom.previous, reportDom.next].forEach(function(button) {
        button.type = 'button';
        button.setAttribute('aria-controls', 'report-results');
    });
    reportDom.previous.addEventListener('click', function() { reportState.page--; renderReports(); });
    reportDom.next.addEventListener('click', function() { reportState.page++; renderReports(); });
    reportDom.pagination.appendChild(reportDom.previous);
    reportDom.pagination.appendChild(reportDom.pageLabel);
    reportDom.pagination.appendChild(reportDom.next);
    contentContainer.appendChild(reportDom.pagination);

    syncReportInputs();
    renderReports();
}

function syncReportInputs() {
    if (!reportDom) return;
    Object.keys(reportDom.inputs).forEach(function(name) {
        reportDom.inputs[name].value = reportState[name] || '';
    });
    if (reportDom.quickButtons) {
        var thisMonth = getMonthKeyOffset(0);
        var lastMonth = getMonthKeyOffset(-1);
        reportDom.quickButtons.forEach(function(btn) {
            var key = btn.dataset.quickPeriod;
            var active = (key === 'this-month' && reportState.period === 'month' && reportState.month === thisMonth)
                || (key === 'last-month' && reportState.period === 'month' && reportState.month === lastMonth)
                || (key === 'all' && reportState.period === 'all')
                || (key === 'custom' && reportState.period === 'custom');
            btn.classList.toggle('active', active);
        });
    }
}

function updateReportChoices(name, values, title) {
    var select = reportDom.inputs[name];
    if (!select) return;
    var unique = Array.from(new Set(values.filter(function(value) { return typeof value === 'string' && value.length; })));
    if (reportState[name] && !unique.includes(reportState[name])) unique.push(reportState[name]);
    unique.sort(function(a, b) { return a.localeCompare(b, 'vi'); });
    var cacheKey = title + '|' + unique.join('\u0001');
    if (reportChoiceKeys[name] !== cacheKey) {
        reportChoiceKeys[name] = cacheKey;
        select.replaceChildren(new Option(title, ''));
        unique.forEach(function(value) { select.add(new Option(value, value)); });
    }
    select.value = reportState[name] || '';
}

function resetReportsState() {
    reportState = createReportState();
    reportChoiceKeys = { category: '', source: '', member: '' };
    if (!reportDom) return;
    reportDom.walletLabel.textContent = '';
    reportDom.status.textContent = '';
    reportDom.totals.replaceChildren();
    reportDom.breakdown.replaceChildren();
    reportDom.results.replaceChildren();
    if (reportDom.chartSection) reportDom.chartSection.style.display = 'none';
    if (reportDom.trendSection) reportDom.trendSection.style.display = 'none';
    reportDom.pagination.hidden = true;
    updateReportChoices('category', [], 'Tất cả danh mục');
    updateReportChoices('source', [], 'Tất cả nguồn tiền');
    updateReportChoices('member', [], 'Tất cả thành viên');
    syncReportInputs();
}

function rankCategoryAmount(krwAmt, vndAmt) {
    if (typeof approximateKrwRank === 'function') {
        return approximateKrwRank(krwAmt, vndAmt);
    }
    return (Number(krwAmt) || 0) + ((Number(vndAmt) || 0) / 18);
}

function renderReports() {
    if (!reportDom) return;
    syncReportInputs();
    var ready = !!currentUser && settingsReady && transactionsReady;
    Array.from(reportDom.filters.elements).forEach(function(control) { control.disabled = !ready; });
    reportDom.fields.month.hidden = reportState.period !== 'month';
    reportDom.fields.start.hidden = reportState.period !== 'custom';
    reportDom.fields.end.hidden = reportState.period !== 'custom';
    if (!ready) {
        reportDom.totals.replaceChildren();
        reportDom.breakdown.replaceChildren();
        reportDom.results.replaceChildren();
        if (reportDom.chartSection) reportDom.chartSection.style.display = 'none';
        if (reportDom.trendSection) reportDom.trendSection.style.display = 'none';
        reportDom.pagination.hidden = true;
        reportDom.status.textContent = currentUser ? 'Đang tải dữ liệu báo cáo...' : '';
        return;
    }

    var wallet = wallets.find(function(item) { return item.id === currentWallet; });
    reportDom.walletLabel.textContent = wallet ? ('Ví đang xem: ' + wallet.icon + ' ' + wallet.name) : 'Chưa có ví được chọn';
    if (reportState.wallet !== currentWallet) {
        reportState.wallet = currentWallet;
        reportState.page = 1;
        reportState.category = '';
        reportState.source = '';
        reportState.member = '';
    }

    var walletTransactions = getFilteredTransactions();
    var configuredMembers = typeof getSafeMembers === 'function' ? getSafeMembers() : [];
    updateReportChoices('category', categories.concat(walletTransactions.map(function(t) { return t.category; })), 'Tất cả danh mục');
    updateReportChoices('source', sources.concat(walletTransactions.map(function(t) { return t.source; })), 'Tất cả nguồn tiền');
    updateReportChoices('member', configuredMembers.concat(walletTransactions.map(function(t) { return t.member; })), 'Tất cả thành viên');

    var invalidRange = reportState.period === 'custom' && reportState.start && reportState.end && reportState.start > reportState.end;
    var missingMonth = reportState.period === 'month' && !reportState.month;
    var results = getReportTransactions(walletTransactions, reportState);
    var periodLabel = reportState.period === 'month'
        ? ('tháng ' + reportState.month)
        : reportState.period === 'all'
            ? 'toàn bộ thời gian'
            : ('từ ' + (reportState.start || 'đầu dữ liệu') + ' đến ' + (reportState.end || 'cuối dữ liệu'));

    reportDom.status.textContent = invalidRange
        ? 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.'
        : missingMonth
            ? 'Vui lòng chọn tháng thống kê.'
            : (results.length + ' giao dịch phù hợp · ' + periodLabel);
    reportDom.status.classList.toggle('error', !!(invalidRange || missingMonth));

    // Accurate multi-currency aggregation
    var agg = aggregateByCurrency(results, currentWallet);
    var byCategory = new Map();
    var expenseByCurrencyAndCategory = { KRW: new Map(), VND: new Map() };

    results.forEach(function(transaction) {
        if (transaction.type === 'transfer') return;
        var cur = transaction.currency === 'VND' ? 'VND' : 'KRW';
        var amount = Number(transaction.amount) || 0;
        var category = transaction.category || 'Chưa phân loại';
        if (!byCategory.has(category)) {
            byCategory.set(category, { KRW: { income: 0, expense: 0 }, VND: { income: 0, expense: 0 } });
        }
        var entry = byCategory.get(category);
        if (transaction.type === 'income' || transaction.type === 'expense') {
            entry[cur][transaction.type] += amount;
        }
        if (transaction.type === 'expense' && amount > 0) {
            var curMap = expenseByCurrencyAndCategory[cur];
            curMap.set(category, (curMap.get(category) || 0) + amount);
        }
    });

    // Totals cards
    reportDom.totals.replaceChildren();
    [
        ['Thu nhập', 'income', 'income'],
        ['Chi tiêu', 'expense', 'expense'],
        ['Chênh lệch ròng', 'net', 'balance']
    ].forEach(function(item) {
        var card = reportElement('div', 'report-total ' + item[2]);
        card.appendChild(reportElement('span', '', item[0]));
        var strong = document.createElement('strong');
        renderAggregatedKpi(strong, agg, item[1]);
        card.appendChild(strong);
        reportDom.totals.appendChild(card);
    });

    // Category Breakdown (multi-currency normalized sort)
    reportDom.breakdown.replaceChildren();
    if (byCategory.size) {
        reportDom.breakdown.appendChild(reportElement('h3', '', 'Tổng theo danh mục'));
        Array.from(byCategory.entries()).sort(function(a, b) {
            var expRankB = rankCategoryAmount(b[1].KRW.expense, b[1].VND.expense);
            var expRankA = rankCategoryAmount(a[1].KRW.expense, a[1].VND.expense);
            if (expRankB !== expRankA) return expRankB - expRankA;
            var allRankB = rankCategoryAmount(b[1].KRW.income + b[1].KRW.expense, b[1].VND.income + b[1].VND.expense);
            var allRankA = rankCategoryAmount(a[1].KRW.income + a[1].KRW.expense, a[1].VND.income + a[1].VND.expense);
            return allRankB - allRankA;
        }).forEach(function(entry) {
            var catName = entry[0];
            var data = entry[1];
            var row = reportElement('div', 'report-category-row');
            row.appendChild(reportElement('span', 'report-category-name', catName));

            var incTexts = [];
            var expTexts = [];
            ['KRW', 'VND'].forEach(function(cur) {
                if (data[cur].income > 0) incTexts.push(formatCurrency(data[cur].income, cur));
                if (data[cur].expense > 0) expTexts.push(formatCurrency(data[cur].expense, cur));
            });
            if (incTexts.length) {
                row.appendChild(reportElement('span', 'income', 'Thu: ' + incTexts.join(' · ')));
            }
            if (expTexts.length) {
                row.appendChild(reportElement('span', 'expense', 'Chi: ' + expTexts.join(' · ')));
            }
            reportDom.breakdown.appendChild(row);
        });
    }

    // Paginated results list
    var pageCount = Math.max(1, Math.ceil(results.length / reportState.pageSize));
    reportState.page = Math.min(Math.max(1, reportState.page), pageCount);
    reportDom.results.replaceChildren();
    var pageSlice = results.slice((reportState.page - 1) * reportState.pageSize, reportState.page * reportState.pageSize);
    pageSlice.forEach(function(transaction) {
        reportDom.results.appendChild(createTransactionCard(transaction, true));
    });
    if (!results.length) {
        reportDom.results.appendChild(reportElement('p', 'report-empty', 'Không có giao dịch phù hợp với bộ lọc.'));
    }

    reportDom.pagination.hidden = results.length <= reportState.pageSize;
    reportDom.previous.disabled = reportState.page <= 1;
    reportDom.next.disabled = reportState.page >= pageCount;
    reportDom.pageLabel.textContent = 'Trang ' + reportState.page + ' / ' + pageCount;

    renderMonthlyTrendChart(walletTransactions);
    renderPieChart(expenseByCurrencyAndCategory);
    if (reportDom.exportBtn) reportDom.exportBtn.disabled = !results.length;
}

// === 6-MONTH TREND BAR CHART (MULTI-CURRENCY SAFE, ZERO LIBRARY) ===

function renderMonthlyTrendChart(walletTransactions) {
    if (!reportDom || !reportDom.trendSection || !reportDom.trendBars) return;

    var anchorMonth = (reportState.period === 'month' && /^\d{4}-\d{2}$/.test(reportState.month || ''))
        ? reportState.month
        : localDateString(new Date()).slice(0, 7);

    var monthKeys = [];
    for (var offset = -5; offset <= 0; offset++) {
        monthKeys.push(getMonthKeyOffset(offset, anchorMonth));
    }
    var monthSet = new Set(monthKeys);

    var buckets = { KRW: {}, VND: {} };
    var hasActivity = { KRW: false, VND: false };
    monthKeys.forEach(function(mk) {
        buckets.KRW[mk] = { income: 0, expense: 0 };
        buckets.VND[mk] = { income: 0, expense: 0 };
    });

    (walletTransactions || []).forEach(function(t) {
        if (t.type !== 'income' && t.type !== 'expense') return;
        var mk = String(t.date || '').slice(0, 7);
        if (!monthSet.has(mk)) return;
        var cur = t.currency === 'VND' ? 'VND' : 'KRW';
        var amt = Number(t.amount) || 0;
        if (amt > 0) {
            buckets[cur][mk][t.type] += amt;
            hasActivity[cur] = true;
        }
    });

    var activeCurs = ['KRW', 'VND'].filter(function(c) { return hasActivity[c]; });
    if (!activeCurs.length) {
        reportDom.trendSection.style.display = 'none';
        return;
    }

    if (!activeCurs.includes(reportState.chartCurrency)) {
        reportState.chartCurrency = activeCurs[0];
    }
    var cur = reportState.chartCurrency;
    reportDom.trendSection.style.display = '';

    if (reportDom.trendCurrencyTabs) {
        reportDom.trendCurrencyTabs.replaceChildren();
        if (activeCurs.length > 1) {
            activeCurs.forEach(function(c) {
                var btn = reportElement('button', 'chart-currency-btn' + (c === cur ? ' active' : ''), c === 'VND' ? '₫ VND' : '₩ KRW');
                btn.type = 'button';
                btn.addEventListener('click', function() {
                    reportState.chartCurrency = c;
                    renderReports();
                });
                reportDom.trendCurrencyTabs.appendChild(btn);
            });
        }
    }

    var maxVal = 1;
    monthKeys.forEach(function(mk) {
        maxVal = Math.max(maxVal, buckets[cur][mk].income, buckets[cur][mk].expense);
    });

    reportDom.trendBars.replaceChildren();
    monthKeys.forEach(function(mk) {
        var data = buckets[cur][mk];
        var net = data.income - data.expense;
        var col = reportElement('div', 'trend-month-col' + (reportState.period === 'month' && reportState.month === mk ? ' active' : ''));
        col.title = 'Tháng ' + mk + ' · Thu ' + formatCurrency(data.income, cur) + ' / Chi ' + formatCurrency(data.expense, cur) + ' (Bấm để lọc)';
        col.addEventListener('click', function() {
            reportState.period = 'month';
            reportState.month = mk;
            reportState.page = 1;
            renderReports();
        });

        var pair = reportElement('div', 'trend-pair');
        var incBar = reportElement('div', 'trend-bar income');
        var expBar = reportElement('div', 'trend-bar expense');
        var incPct = data.income > 0 ? Math.max(4, Math.round((data.income / maxVal) * 100)) : 0;
        var expPct = data.expense > 0 ? Math.max(4, Math.round((data.expense / maxVal) * 100)) : 0;
        incBar.style.height = incPct + '%';
        expBar.style.height = expPct + '%';
        pair.appendChild(incBar);
        pair.appendChild(expBar);
        col.appendChild(pair);

        var shortLabel = 'T' + parseInt(mk.slice(5, 7), 10) + '/' + mk.slice(2, 4);
        col.appendChild(reportElement('span', 'trend-month-label', shortLabel));

        var netText = (data.income === 0 && data.expense === 0)
            ? '—'
            : ((net >= 0 ? '+' : '-') + formatCompactCurrency(Math.abs(net), cur));
        var netClass = 'trend-month-net' + (net > 0 ? ' positive' : net < 0 ? ' negative' : '');
        col.appendChild(reportElement('span', netClass, netText));

        reportDom.trendBars.appendChild(col);
    });
}

// === PIE CHART (MULTI-CURRENCY SAFE) ===

var CHART_PALETTE = [
    '#e05780', '#0284c7', '#e67e22', '#10b981',
    '#6366f1', '#f59e0b', '#ec4899', '#14b8a6',
    '#8b5cf6', '#ef4444'
];

function getCategoryColor(index, total) {
    if (index < CHART_PALETTE.length) return CHART_PALETTE[index];
    var hue = (index * (360 / Math.max(total, 1)) + 200) % 360;
    return 'hsl(' + hue + ', 65%, 52%)';
}

function renderPieChart(expenseByCurrencyAndCategory) {
    if (!reportDom || !reportDom.chartContainer) return;

    var activeCurrencies = ['KRW', 'VND'].filter(function(cur) {
        return expenseByCurrencyAndCategory[cur] && expenseByCurrencyAndCategory[cur].size > 0;
    });

    if (!activeCurrencies.length) {
        reportDom.chartSection.style.display = 'none';
        return;
    }

    if (!activeCurrencies.includes(reportState.chartCurrency)) {
        reportState.chartCurrency = activeCurrencies[0];
    }

    reportDom.chartSection.style.display = '';

    if (reportDom.chartCurrencyTabs) {
        reportDom.chartCurrencyTabs.replaceChildren();
        if (activeCurrencies.length > 1) {
            activeCurrencies.forEach(function(cur) {
                var tab = reportElement('button', 'chart-currency-btn' + (cur === reportState.chartCurrency ? ' active' : ''), cur === 'VND' ? '₫ VND' : '₩ KRW');
                tab.type = 'button';
                tab.addEventListener('click', function() {
                    reportState.chartCurrency = cur;
                    renderReports();
                });
                reportDom.chartCurrencyTabs.appendChild(tab);
            });
        }
    }

    var cur = reportState.chartCurrency;
    var catMap = expenseByCurrencyAndCategory[cur];
    var expenseCategories = [];
    var totalExpense = 0;
    catMap.forEach(function(amount, name) {
        if (amount > 0) {
            expenseCategories.push({ name: name, amount: amount });
            totalExpense += amount;
        }
    });

    if (!expenseCategories.length || totalExpense <= 0) {
        reportDom.chartSection.style.display = 'none';
        return;
    }

    expenseCategories.sort(function(a, b) { return b.amount - a.amount; });

    var gradientStops = [];
    var currentPercent = 0;
    var colors = [];
    expenseCategories.forEach(function(cat, index) {
        var percent = (cat.amount / totalExpense) * 100;
        var color = getCategoryColor(index, expenseCategories.length);
        colors.push(color);
        gradientStops.push(color + ' ' + currentPercent.toFixed(2) + '% ' + (currentPercent + percent).toFixed(2) + '%');
        currentPercent += percent;
    });

    reportDom.chartContainer.replaceChildren();
    var pie = reportElement('div', 'pie-chart');
    pie.style.background = 'conic-gradient(' + gradientStops.join(', ') + ')';
    var hole = reportElement('div', 'pie-chart-hole');
    var holeLabel = reportElement('small', '', 'Tổng chi');
    var holeVal = reportElement('span', '', formatCurrency(totalExpense, cur));
    hole.appendChild(holeLabel);
    hole.appendChild(holeVal);
    pie.appendChild(hole);
    reportDom.chartContainer.appendChild(pie);

    reportDom.chartLegend.replaceChildren();
    expenseCategories.forEach(function(cat, index) {
        var percent = ((cat.amount / totalExpense) * 100).toFixed(1);
        var item = reportElement('div', 'pie-legend-item');
        item.title = 'Lọc theo danh mục ' + cat.name;
        item.addEventListener('click', function() {
            reportState.category = reportState.category === cat.name ? '' : cat.name;
            reportState.page = 1;
            renderReports();
        });
        var swatch = reportElement('span', 'pie-legend-swatch');
        swatch.style.backgroundColor = colors[index];
        item.appendChild(swatch);
        item.appendChild(reportElement('span', 'pie-legend-label', cat.name));
        item.appendChild(reportElement('span', 'pie-legend-value', formatCurrency(cat.amount, cur) + ' (' + percent + '%)'));
        reportDom.chartLegend.appendChild(item);
    });
}

// === EXPORT CSV (EXCEL FORMULA-INJECTION SAFE + FULL MULTI-WALLET SUPPORT) ===

function csvEscape(value) {
    var str = String(value === undefined || value === null ? '' : value);
    // Neutralize leading formula triggers (=, +, -, @, tab, CR) so Excel never evaluates user text as formulas
    if (/^[=+\-@\t\r]/.test(str)) {
        str = "'" + str;
    }
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
        return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
}

function buildTransactionsCsvContent(rows) {
    var csvRows = ['Ngày,Loại,Số tiền,Tiền tệ,Mô tả,Danh mục,Nguồn tiền,Thành viên,Ví,Ví nhận'];
    rows.forEach(function(t) {
        var typeLabel = t.type === 'income' ? 'Thu nhập' : (t.type === 'transfer' ? 'Chuyển ví' : 'Chi tiêu');
        var fromName = typeof getWalletDisplayNameSafe === 'function' ? getWalletDisplayNameSafe(t.wallet) : (t.wallet || '');
        var toName = (t.type === 'transfer' && t.toWallet)
            ? (typeof getWalletDisplayNameSafe === 'function' ? getWalletDisplayNameSafe(t.toWallet) : t.toWallet)
            : '';
        var row = [
            csvEscape(t.date || ''),
            csvEscape(typeLabel),
            Number(t.amount) || 0,
            t.currency === 'VND' ? 'VND' : 'KRW',
            csvEscape(t.description || ''),
            csvEscape(t.category || 'Chưa phân loại'),
            csvEscape(t.source || 'Chưa phân loại'),
            csvEscape(t.member || ''),
            csvEscape(fromName),
            csvEscape(toName)
        ];
        csvRows.push(row.join(','));
    });
    return '\uFEFF' + csvRows.join('\n');
}

function triggerCsvDownload(csvContent, filename) {
    var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

function exportCSV() {
    if (!reportDom) return;
    var results = getReportTransactions();
    if (!results.length) {
        if (typeof showAppToast === 'function') showAppToast('Không có giao dịch nào để xuất!', 'error');
        return;
    }

    var wallet = wallets.find(function(item) { return item.id === currentWallet; });
    var safeName = wallet ? wallet.name.replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF]/g, '_') : 'data';
    var content = buildTransactionsCsvContent(results);
    triggerCsvDownload(content, 'chitieu_' + safeName + '_' + localDateString(new Date()) + '.csv');

    if (typeof showAppToast === 'function') showAppToast('Đã xuất ' + results.length + ' giao dịch ra file CSV.', 'success');
}

function exportAllWalletsCSV() {
    if (!Array.isArray(transactions) || !transactions.length) {
        if (typeof showAppToast === 'function') showAppToast('Chưa có giao dịch nào để xuất!', 'error');
        return;
    }
    var sorted = transactions.slice().sort(function(a, b) {
        return String(b.date || '').localeCompare(String(a.date || '')) || String(b.id || '').localeCompare(String(a.id || ''));
    });
    var content = buildTransactionsCsvContent(sorted);
    triggerCsvDownload(content, 'chitieu_tat_ca_vi_' + localDateString(new Date()) + '.csv');
    if (typeof showAppToast === 'function') {
        showAppToast('Đã xuất toàn bộ ' + sorted.length + ' giao dịch của tất cả ví!', 'success');
    }
}

document.addEventListener('DOMContentLoaded', initializeReports);
