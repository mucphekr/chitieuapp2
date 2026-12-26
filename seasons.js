// ============================================
// 🌸☀️🍁❄️ SEASONAL SCENERY
// Decorative only: hand-drawn SVG scenes, drifting particles and a small burst
// after saving. Movement uses CSS transforms, so nothing runs in JS per frame.
// ============================================
(function(root) {
    var SLOGANS = {
        spring: '🌸 Mùa Xuân · 봄',
        summer: '🌊 Mùa Hè · 여름',
        autumn: '🍁 Mùa Thu · 가을',
        winter: '❄️ Mùa Đông · 겨울'
    };
    var BURST = {
        spring: ['🌸', '🌷', '💗'],
        summer: ['🌟', '🐠', '🌊'],
        autumn: ['🍁', '🍂', '🌰'],
        winter: ['❄️', '⛄', '✨']
    };
    var layers = [];

    function range(count, callback) {
        var out = '';
        for (var i = 0; i < count; i++) out += callback(i);
        return out;
    }

    // Stable pseudo-random numbers so a scene looks the same on every visit
    function noise(seed) {
        var value = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
        return value - Math.floor(value);
    }

    function blossom(x, y, size, delay) {
        return '<g transform="translate(' + x + ' ' + y + ') scale(' + size + ')"><g class="s-sway" style="animation-delay:-' + delay + 's">' +
            range(5, function(i) {
                return '<ellipse class="s-petal" cx="0" cy="-7" rx="5" ry="7.5" transform="rotate(' + (i * 72) + ')"/>';
            }) + '<circle class="s-pistil" r="2.6"/></g></g>';
    }

    function branch() {
        var flowers = [[395, 62, 1.1], [432, 48, 1.5], [470, 66, 1.2], [505, 40, 1.7], [540, 74, 1.3], [566, 38, 1.4],
            [600, 62, 1.8], [634, 30, 1.5], [668, 68, 1.4], [700, 36, 1.9], [742, 58, 1.6], [776, 26, 1.8],
            [588, 104, 1.2], [622, 122, 1.4], [652, 104, 1], [724, 92, 1.3], [752, 118, 1.5]];
        return '<g class="s-branch"><path d="M810 18C740 34 690 50 630 48S480 44 390 64"/><path d="M690 48C660 74 632 96 584 108"/><path d="M790 26C774 66 762 90 738 118"/></g>' +
            flowers.map(function(f, i) { return blossom(f[0], f[1], f[2], i * 0.7); }).join('');
    }

    function hills() {
        return '<path class="s-far" d="M0 150C90 104 170 118 260 138S430 92 540 118 700 92 800 124V200H0Z"/>' +
            '<path class="s-mid" d="M0 170C110 134 230 158 340 160S560 126 660 150 760 150 800 144V200H0Z"/>' +
            '<path class="s-near" d="M0 188C140 162 280 182 420 180S680 162 800 178V200H0Z"/>';
    }

    function wave(className, y, height) {
        // Two periods wider than the view, so sliding by one period loops seamlessly
        var path = 'M-200 ' + y + range(12, function() { return 'q25 -' + height + ' 50 0t50 0'; }) + 'V210H-200Z';
        return '<path class="s-wave ' + className + '" d="' + path + '"/>';
    }

    function tree(x, y, size, delay) {
        return '<g transform="translate(' + x + ' ' + y + ') scale(' + size + ')"><path class="s-trunk" d="M-4 0L-2 -40H2L4 0Z"/>' +
            '<g class="s-sway" style="animation-delay:-' + delay + 's"><circle class="s-leaf-a" cx="-15" cy="-44" r="17"/><circle class="s-leaf-b" cx="15" cy="-46" r="18"/>' +
            '<circle class="s-leaf-c" cx="0" cy="-64" r="20"/><circle class="s-leaf-b" cx="-7" cy="-48" r="10"/></g></g>';
    }

    function pine(x, y, size) {
        return '<g transform="translate(' + x + ' ' + y + ') scale(' + size + ')"><path class="s-trunk" d="M-3 0V-12H3V0Z"/>' +
            '<path class="s-pine" d="M-22 -10L0 -42 22 -10ZM-18 -28L0 -58 18 -28ZM-13 -46L0 -72 13 -46Z"/>' +
            '<path class="s-snowcap" d="M0 -72L6 -61Q0 -56 -6 -61ZM0 -58L-18 -28Q-13 -31 -10 -27 -6 -34 0 -30ZM0 -42L22 -10Q16 -14 12 -9 6 -16 0 -11Z"/></g>';
    }

    function sky(withRays) {
        return '<g class="s-stars">' + range(26, function(i) {
            return '<circle cx="' + Math.round(noise(i + 1) * 800) + '" cy="' + Math.round(noise(i + 40) * 95) + '" r="' + (0.8 + noise(i + 80) * 1.3).toFixed(1) + '" style="animation-delay:-' + (noise(i + 9) * 4).toFixed(1) + 's"/>';
        }) + '</g><g transform="translate(610 62)"><circle class="s-glow" r="58"/>' +
            (withRays ? '<g class="s-rays">' + range(12, function(i) { return '<path d="M-3 -44L0 -60 3 -44Z" transform="rotate(' + (i * 30) + ')"/>'; }) + '</g>' : '') +
            '<circle class="s-orb" r="32"/></g>';
    }

    function cloud(x, y, size, slow) {
        return '<g transform="translate(' + x + ' ' + y + ') scale(' + size + ')"><path class="s-cloud' + (slow ? ' is-slow' : '') + '" d="M-34 10a13 13 0 0 1 4 -25 19 19 0 0 1 35 -6 15 15 0 0 1 24 12 10 10 0 0 1 -2 19Z"/></g>';
    }

    var SCENES = {
        spring: function() {
            return sky() + cloud(470, 120, 0.8) + hills() +
                range(16, function(i) { return '<circle class="s-meadow" cx="' + (20 + i * 50) + '" cy="' + (188 + (i % 3) * 4) + '" r="' + (2 + i % 2) + '"/>'; }) + branch();
        },
        summer: function() {
            return sky(true) + cloud(470, 50, 0.9) + cloud(745, 44, 1.1, true) + wave('s-far', 142, 9) +
                '<g class="s-boat"><path class="s-sail" d="M520 88V130H486Z"/><path class="s-sail is-second" d="M525 98V130H548Z"/><path class="s-hull" d="M480 134H556L544 150H492Z"/></g>' +
                wave('s-mid', 158, 12) + wave('s-near', 178, 14);
        },
        autumn: function() {
            return sky() + cloud(480, 46, 0.8) + hills() + tree(478, 176, 0.9, 1) + tree(548, 172, 1.15, 2.2) +
                tree(655, 178, 1, 0.6) + tree(715, 172, 1.4, 3) + tree(778, 180, 1.1, 1.7);
        },
        winter: function() {
            return sky() + '<path class="s-far" d="M330 170L430 78 492 132 566 52 650 136 706 88 800 160V200H330Z"/>' +
                '<path class="s-snowcap" d="M430 78L456 101 442 98 432 108 420 97 407 99ZM566 52L598 84 582 82 570 96 556 82 538 84ZM706 88L728 106 716 104 706 113 696 102 687 104Z"/>' +
                '<path class="s-mid" d="M0 172C140 146 300 168 420 160S660 150 800 162V200H0Z"/>' + pine(455, 172, 0.8) + pine(500, 178, 1.05) + pine(672, 172, 0.95) + pine(720, 178, 1.3) + pine(770, 182, 1) +
                '<path class="s-near" d="M0 186C160 166 300 186 440 180S680 170 800 180V200H0Z"/>' +
                '<g transform="translate(595 180)"><circle class="s-snowman" cy="-10" r="15"/><circle class="s-snowman" cy="-32" r="10"/><path class="s-scarf" d="M-9 -25Q0 -20 9 -25L10 -21Q0 -16 -9 -21Z"/><path class="s-scarf" d="M4 -22L9 -10 5 -9 1 -20Z"/><circle class="s-coal" cx="-3.5" cy="-34" r="1.3"/><circle class="s-coal" cx="3.5" cy="-34" r="1.3"/><path class="s-carrot" d="M0 -32L10 -30 0 -29Z"/></g>';
        }
    };

    // Page backdrop: only the ground, so nothing busy shows up behind the cards
    var GROUNDS = {
        spring: function() {
            return hills() + tree(60, 180, 1.1, 0) + tree(120, 186, 0.8, 0) + tree(690, 178, 0.9, 0) + tree(750, 184, 1.3, 0);
        },
        summer: function() { return wave('s-far', 142, 9) + wave('s-mid', 158, 12) + wave('s-near', 178, 14); },
        autumn: function() {
            return hills() + tree(50, 182, 1.3, 0) + tree(115, 186, 0.9, 0) + tree(685, 180, 1, 0) + tree(752, 184, 1.4, 0);
        },
        winter: function() {
            return '<path class="s-far" d="M0 140L90 84 190 148 300 96 420 150 560 88 660 146 740 92 800 130V200H0Z"/><path class="s-mid" d="M0 172C140 146 300 168 420 160S660 150 800 162V200H0Z"/>' +
                pine(50, 184, 1.2) + pine(105, 186, 0.8) + pine(700, 180, 0.9) + pine(752, 186, 1.3) + '<path class="s-near" d="M0 188C160 170 300 188 440 182S680 172 800 182V200H0Z"/>';
        }
    };

    function svg(art, className, fit) {
        return '<svg class="' + className + '" viewBox="0 0 800 200" preserveAspectRatio="xMaxYMax ' + fit + '" aria-hidden="true" focusable="false">' + art + '</svg>';
    }

    function element(className, html) {
        var node = document.createElement('div');
        node.className = className;
        node.setAttribute('aria-hidden', 'true');
        if (html) node.innerHTML = html; // only static artwork defined in this file
        return node;
    }

    function particles(count, className, position) {
        return element('season-particles ' + className, range(count, function(i) {
            var depth = 0.6 + noise(i + 3) * 0.9;
            var time = (15 - depth * 5 + noise(i + 21) * 5).toFixed(1);
            return '<i class="season-particle" style="left:' + position(i).toFixed(1) + '%;--size:' + depth.toFixed(2) +
                ';animation-duration:' + time + 's;animation-delay:-' + (noise(i + 55) * time).toFixed(1) + 's"><b class="kind-' + (i % 3) +
                '" style="animation-duration:' + (2.6 + noise(i + 70) * 2.6).toFixed(1) + 's"></b></i>';
        }));
    }

    function clear() {
        layers.forEach(function(node) { node.remove(); });
        layers = [];
        document.documentElement.classList.remove('season-on');
    }

    function render(theme, enabled) {
        clear();
        if (!enabled || !SCENES[theme] || !document.body) return;
        var wide = root.innerWidth >= 768;
        var scene = element('season-scene', svg(GROUNDS[theme](), 'season-landscape', 'slice'));
        var back = particles(wide ? 34 : 16, 'is-back', function(i) { return (i + noise(i)) * 100 / (wide ? 34 : 16); });
        // The front layer stays near the screen edges so it never hides amounts
        var gutter = root.innerWidth >= 1200;
        var front = particles(gutter ? 14 : 6, 'is-front', function(i) {
            if (gutter) return i % 2 ? 95 + noise(i) * 3 : noise(i) * 2.5;
            return i % 2 ? 97 + noise(i) : -2 + noise(i);
        });
        layers = [scene, back, front];
        document.body.prepend(scene, back);
        document.body.appendChild(front);

        var hero = document.getElementById('season-hero');
        if (hero) {
            var art = element('season-hero-art', svg(SCENES[theme](), '', wide ? 'meet' : 'slice'));
            art.appendChild(particles(wide ? 16 : 9, 'is-hero', function(i) { return 30 + noise(i + 5) * 68; }));
            var tag = element('season-hero-tag');
            tag.textContent = SLOGANS[theme];
            hero.prepend(art);
            hero.appendChild(tag);
            layers.push(art, tag);
        }
        document.documentElement.classList.add('season-on');
    }

    function burst(theme) {
        if (!document.documentElement.classList.contains('season-on')) return;
        if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        var icons = BURST[theme] || BURST.spring;
        var node = element('season-burst', range(22, function(i) {
            var angle = (i / 22) * Math.PI * 2;
            var distance = 90 + noise(i + 31) * 130;
            return '<i style="--x:' + Math.round(Math.cos(angle) * distance) + 'px;--y:' + Math.round(Math.sin(angle) * distance - 50) +
                'px;--r:' + Math.round(noise(i) * 360 - 180) + 'deg;font-size:' + Math.round(15 + noise(i + 12) * 15) + 'px">' + icons[i % icons.length] + '</i>';
        }));
        document.body.appendChild(node);
        setTimeout(function() { node.remove(); }, 1700);
    }

    root.SeasonEffects = { render: render, burst: burst };
})(window);
