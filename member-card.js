/* =====================================================================
   بطاقة العضوية (member-card.js): حامل بطاقة طولي معلّق بشريط
   - بطاقة لكل عضو: وجه للهوية ووجه للنقاط والنشاط، ومحفظة مكدسة للمشرفين.
   - بدون مكتبات: رمز QR وحفظ الصورة مكتوبان هنا.
   - تقرأ البيانات من window.QOL_BRIDGE (يعرّفه index.html)، ومن الخادم
     عبر window.QOL إذا كان الموقع مربوطًا بـ Supabase.
   ===================================================================== */
(function () {
  'use strict';

  /* ---------- إعدادات تقدر تغيّرها ---------- */
  // رابط الموقع داخل رمز QR. اتركه فارغًا ليأخذ رابط الصفحة الحالية تلقائيًا.
  var SITE_URL = '';
  // لون وتفاعل كل لجنة: [كلمة من اسم اللجنة، المفتاح، ألوان التدرج]. اللون انتماء للجنة ولا علاقة له بالنقاط
  var THEMES = [
    [/[اإأ]علام/, 'media', ['#A23A6E', '#742450', '#3A0F28']],
    [/علمي/, 'science', ['#2A6CA8', '#174A78', '#0A2440']],
    [/قبول|تسجيل/, 'admit', ['#5A57B3', '#3B3885', '#1B1942']],
    [/علاقات/, 'pr', ['#B84A3C', '#86302A', '#421312']],
    [/ديكور|مكان/, 'decor', ['#15807D', '#0D5A58', '#052C2C']]
  ];
  var GREEN = ['#17784D', '#0E5235', '#072A1B'];                       // بدون لجنة: أخضر الشعار
  var MORE = [['#6B7A22', '#4A5615', '#232A08'], ['#4F6B86', '#35495D', '#18232E'], ['#8A4BA0', '#5F3070', '#2E1537']]; // للجان الجديدة
  var LEVELS = [[0, 'بداية النبض'], [50, 'نبض صاعد'], [120, 'نبض ثابت'], [220, 'نبض قوي'], [350, 'نبض ملهم'], [520, 'نبض لامع'], [750, 'نبض نادر'], [1000, 'نبض أسطوري']];
  var CUP_ORDER = ['plat', 'gold', 'secret', 'season', 'silver', 'bronze'];
  var MAX_CUPS = 3, STRAP = .3, TALL = 1.74; // ارتفاع الشريط والحامل بالنسبة لعرضه

  /* ---------- أدوات صغيرة ---------- */
  var B = function () { return window.QOL_BRIDGE; };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var isUuid = function (v) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || '')); };
  var pad4 = function (n) { return ('000' + n).slice(-Math.max(4, String(n).length)); };
  var fmt = function (t, o) { try { return new Date(t).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', o); } catch (e) { return ''; } };
  var el = function (html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; };
  var still = function () { return B().reduce() || !!document.querySelector('.qol-reduced-motion'); };
  var serverOn = function () { return !!(window.QOL && window.QOL.ready && window.QOL.supabase && window.QOL_PROFILE); };
  var svg = function (p, s) { return '<svg aria-hidden="true" viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:none">' + p + '</svg>'; };
  var I = {
    save: '<path d="M12 4v11"></path><polyline points="7.5,10.5 12,15 16.5,10.5"></polyline><path d="M5 19.5h14"></path>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"></path><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.700l1-1"></path>',
    qr: '<rect x="4" y="4" width="6" height="6" rx="1"></rect><rect x="14" y="4" width="6" height="6" rx="1"></rect><rect x="4" y="14" width="6" height="6" rx="1"></rect><path d="M14 14h2v2M20 14v2M14 20h2M20 20h-1v-2"></path>',
    file: '<path d="M4 6.500h5l2 2h9v11H4z"></path><circle cx="12" cy="12.500" r="1.800"></circle><path d="M8.800 17.500a3.200 3.200 0 0 1 6.400 0"></path>',
    cal: '<rect x="4" y="5" width="16" height="15" rx="2"></rect><path d="M4 10h16M8.500 3v4M15.500 3v4"></path>',
    stack: '<rect x="4" y="10" width="16" height="10" rx="2"></rect><path d="M6 7h12M8 4h8"></path>'
  };

  /* ---------- رمز QR (نمط البايت، الإصدارات 1 إلى 10) ---------- */
  var QR = (function () {
    var ECC = { L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18], M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26] };
    var BLK = { L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4], M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5] };
    var ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
    function raw(v) { var r = (16 * v + 128) * v + 64; if (v >= 2) { var n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return Math.floor(r / 8); }
    function cap(v, l) { return raw(v) - ECC[l][v - 1] * BLK[l][v - 1]; }
    function mul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; }
    function divisor(n) { var r = []; for (var i = 0; i < n - 1; i++) r.push(0); r.push(1); var root = 1; for (i = 0; i < n; i++) { for (var j = 0; j < n; j++) { r[j] = mul(r[j], root); if (j + 1 < n) r[j] ^= r[j + 1]; } root = mul(root, 2); } return r; }
    function rem(data, div) { var r = div.map(function () { return 0; }); data.forEach(function (b) { var f = b ^ r.shift(); r.push(0); div.forEach(function (c, i) { r[i] ^= mul(c, f); }); }); return r; }
    return function (text) {
      var by = Array.prototype.map.call(unescape(encodeURIComponent(text)), function (c) { return c.charCodeAt(0); });
      var need = function (v) { return Math.ceil((4 + (v < 10 ? 8 : 16) + by.length * 8) / 8); };
      var v = 1; while (v <= 10 && need(v) > cap(v, 'L')) v++;
      if (v > 10) return null;
      var lv = need(v) <= cap(v, 'M') ? 'M' : 'L';
      var bits = [], put = function (val, n) { for (var i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
      put(4, 4); put(by.length, v < 10 ? 8 : 16); by.forEach(function (b) { put(b, 8); });
      var total = cap(v, lv) * 8; put(0, Math.min(4, total - bits.length)); while (bits.length % 8) bits.push(0);
      for (var p = 0xEC; bits.length < total; p ^= 0xEC ^ 0x11) put(p, 8);
      var data = []; for (var i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
      var nb = BLK[lv][v - 1], el2 = ECC[lv][v - 1], rw = raw(v), short = nb - rw % nb, sl = Math.floor(rw / nb), div = divisor(el2), blocks = [], k = 0;
      for (i = 0; i < nb; i++) { var d = data.slice(k, k + sl - el2 + (i < short ? 0 : 1)); k += d.length; var e = rem(d, div); if (i < short) d.push(null); blocks.push(d.concat(e)); }
      var code = []; for (i = 0; i < blocks[0].length; i++) blocks.forEach(function (b) { if (b[i] !== null) code.push(b[i]); });
      var n = v * 4 + 17, m = [], fn = []; for (i = 0; i < n; i++) { m.push(new Array(n).fill(false)); fn.push(new Array(n).fill(false)); }
      var set = function (x, y, on) { m[y][x] = !!on; fn[y][x] = true; };
      for (i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
      [[3, 3], [n - 4, 3], [3, n - 4]].forEach(function (c) { for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) { var q = Math.max(Math.abs(dx), Math.abs(dy)), x = c[0] + dx, y = c[1] + dy; if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, q !== 2 && q !== 4); } });
      var al = ALIGN[v - 1], last = al.length - 1;
      al.forEach(function (ay, a) { al.forEach(function (ax, b) { if ((a === 0 && b === 0) || (a === 0 && b === last) || (a === last && b === 0)) return; for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }); });
      var format = function (mask) {
        var dt = (lv === 'L' ? 1 : 0) << 3 | mask, r = dt; for (var i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
        var b = (dt << 10 | r) ^ 0x5412, g = function (i) { return (b >>> i) & 1; };
        for (i = 0; i <= 5; i++) set(8, i, g(i)); set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8)); for (i = 9; i < 15; i++) set(14 - i, 8, g(i));
        for (i = 0; i < 8; i++) set(n - 1 - i, 8, g(i)); for (i = 8; i < 15; i++) set(8, n - 15 + i, g(i)); set(8, n - 8, 1);
      };
      format(0);
      if (v >= 7) { var r = v; for (i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); var vb = v << 12 | r; for (i = 0; i < 18; i++) { var a = n - 11 + i % 3, c = Math.floor(i / 3); set(a, c, (vb >>> i) & 1); set(c, a, (vb >>> i) & 1); } }
      var ix = 0; for (var right = n - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (var vert = 0; vert < n; vert++) for (var j = 0; j < 2; j++) { var x = right - j, y = ((right + 1) & 2) === 0 ? n - 1 - vert : vert; if (!fn[y][x] && ix < code.length * 8) { m[y][x] = ((code[ix >>> 3] >>> (7 - (ix & 7))) & 1) === 1; ix++; } } }
      var MASK = [function (x, y) { return (x + y) % 2; }, function (x, y) { return y % 2; }, function (x) { return x % 3; }, function (x, y) { return (x + y) % 3; }, function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2; }, function (x, y) { return x * y % 2 + x * y % 3; }, function (x, y) { return (x * y % 2 + x * y % 3) % 2; }, function (x, y) { return ((x + y) % 2 + x * y % 3) % 2; }];
      var apply = function (k) { for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (!fn[y][x] && MASK[k](x, y) === 0) m[y][x] = !m[y][x]; };
      var score = function () {
        var s = 0, dark = 0, y, x;
        var line = function (get) { var run = 1, str = ''; for (var i = 0; i < n; i++) { str += get(i) ? 1 : 0; if (i && get(i) === get(i - 1)) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else run = 1; } for (var q = 0; (q = str.indexOf('1011101', q)) !== -1; q++) if (str.substr(q + 7, 4) === '0000' || (q >= 4 && str.substr(q - 4, 4) === '0000')) s += 40; };
        for (y = 0; y < n; y++) { (function (y) { line(function (i) { return m[y][i]; }); line(function (i) { return m[i][y]; }); })(y); for (x = 0; x < n; x++) { if (m[y][x]) dark++; if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) s += 3; } }
        return s + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
      };
      var best = 0, min = Infinity; for (k = 0; k < 8; k++) { apply(k); format(k); var sc = score(); if (sc < min) { min = sc; best = k; } apply(k); }
      apply(best); format(best);
      return m;
    };
  })();
  var qrCache = {};
  function qrSvg(text) {
    if (qrCache[text]) return qrCache[text];
    var m = QR(text); if (!m) return '';
    var q = 3, n = m.length + q * 2, d = '';
    m.forEach(function (row, y) { for (var x = 0; x < row.length; x++) if (row[x]) { var w = 1; while (row[x + w]) w++; d += 'M' + (x + q) + ' ' + (y + q) + 'h' + w + 'v1h-' + w + 'z'; x += w; } });
    return (qrCache[text] = '<svg role="img" aria-label="رمز QR لملف العضو" viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges"><rect width="' + n + '" height="' + n + '" fill="#ffffff"></rect><path d="' + d + '" fill="#07150E"></path></svg>');
  }

  /* ---------- نموذج البطاقة ---------- */
  function levelOf(pts) {
    var L = (B() && B().levels) || LEVELS, i = 0; while (i + 1 < L.length && pts >= L[i + 1][0]) i++;
    var nx = L[i + 1]; return { n: i + 1, name: L[i][1], pct: nx ? (pts - L[i][0]) / (nx[0] - L[i][0]) : 1 };
  }
  function themeOf(comm) {
    var hit = THEMES.filter(function (t) { return t[0].test(comm || ''); })[0], k = 0;
    if (!hit && comm) for (var i = 0; i < comm.length; i++) k = (k * 31 + comm.charCodeAt(i)) % 997;
    var c = hit ? hit[2] : comm ? MORE[k % MORE.length] : GREEN;
    return { key: hit ? hit[1] : 'heart', c: c, ink: '#FFFFFF', ink2: c === GREEN ? '#B9DDC9' : '#E3DEE9', mono: c !== GREEN };
  }
  // رقم العضوية: أعضاء القائمة الأولى حسب ترتيبهم، ومن يُضاف بعدهم يأخذ الرقم التالي ويثبت له
  function cardNo(m) {
    if (m.card_no) return 'QOL-' + pad4(m.card_no);
    if (isUuid(m.id)) return 'QOL-' + String(m.id).slice(0, 6).toUpperCase();
    var r = /^r(\d+)$/.exec(m.id); if (r) return 'QOL-' + pad4(+r[1]);
    var st = B().state(); st.cardNos = st.cardNos || {};
    if (!st.cardNos[m.id]) {
      var used = Object.keys(st.cardNos).map(function (k) { return st.cardNos[k]; }).concat((st.members || []).concat((st.trash || []).map(function (x) { return x.m; })).map(function (x) { var q = /^r(\d+)$/.exec(x.id); return q ? +q[1] : 0; }), [0]);
      st.cardNos[m.id] = Math.max.apply(null, used) + 1; B().save();
    }
    return 'QOL-' + pad4(st.cardNos[m.id]);
  }
  function joinedOf(m) {
    if (m.created_at) return Date.parse(m.created_at);
    if (m.joined) return new Date(m.joined + 'T12:00:00').getTime();
    var a = /^u?(\d{13})/.exec(String(m.id)); return a ? +a[1] : 0; // أُضيف من لوحة المشرفين: وقت الإضافة محفوظ في المعرّف
  }
  function cardUrl(id) {
    var base = SITE_URL || (/^https?:$/.test(location.protocol) ? location.origin + location.pathname.replace(/index\.html$/, '') : '');
    return base ? base + '#card=' + encodeURIComponent(id) : '';
  }
  function localEvents(m) {
    if (B().events) return B().events(m);
    var st = B().state(), ev = [], nm = m.name, all = B().trophies();
    (st.attendance || []).forEach(function (a) { if ((a.names || []).indexOf(nm) !== -1) ev.push({ t: a.t, text: 'حضر «' + a.title + '»', pts: a.pts }); });
    (st.pointsLog || []).forEach(function (l) { if (l.member === nm && !/^(حضور|كأس): /.test(l.reason || '')) ev.push({ t: l.t || 0, text: l.reason || 'تعديل نقاط', pts: l.delta }); });
    ((st.awards || {})[nm] || []).forEach(function (a) { var t = all.filter(function (x) { return x.id === a.id; })[0]; if (t) ev.push({ t: a.t, text: 'حصل على كأس «' + t.name + '»' }); });
    return ev.sort(function (a, b) { return b.t - a.t; });
  }
  function model(m) {
    var b = B(), srv = m._srv, pts = Math.max(0, Number(srv ? srv.points : m.points) || 0), cups;
    if (srv) cups = srv.cups; else { var own = b.heldIds(m.name); cups = b.trophies().filter(function (t) { return own.indexOf(t.id) !== -1; }); }
    cups = cups.slice().sort(function (x, y) { return CUP_ORDER.indexOf(x.tier) - CUP_ORDER.indexOf(y.tier); });
    var comms = (srv ? srv.comms : b.commsOf(m)).filter(function (c) { return c && c !== b.noComm; });
    var active = m.status === 'نشط' || m.status === 'active';
    return { id: m.id, no: cardNo(m), name: m.name, comm: comms[0] ? comms[0] + (comms.length > 1 ? ' +' + (comms.length - 1) : '') : '', role: m.role || m.title || 'عضو', active: active, points: pts, level: levelOf(pts), theme: themeOf(comms[0]), cups: cups, joined: joinedOf(m), events: (srv ? srv.events : localEvents(m)).slice(0, 3), url: cardUrl(m.id) };
  }

  /* ---------- رسم البطاقة ---------- */
  // نجمة ثمانية (خاتم) متكررة
  var patSvg = function (col) { return '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 60 60" fill="none" stroke="' + col + '" stroke-width="1"><path d="M30 8 36.400 14.600H45.400V23.600L52 30 45.400 36.400V45.400H36.400L30 52 23.600 45.400H14.600V36.400L8 30 14.600 23.600V14.600H23.600Z"/><path d="M30 8V0M30 52v8M52 30h8M8 30H0M45.400 14.600 60 0M45.400 45.400 60 60M14.600 14.600 0 0M14.600 45.400 0 60"/><path d="M30 20 37 23 40 30 37 37 30 40 23 37 20 30 23 23Z"/></svg>'; };
  var PATS = { light: patSvg('#ffffff') };
  // الشريط والمشبك المعدني
  var STRAP_SVG = '<svg class="mc-strap" aria-hidden="true" viewBox="0 0 200 78"><defs><linearGradient id="mcS1" x1="0" x2="1"><stop offset="0" stop-color="#0C4F32"/><stop offset=".5" stop-color="#1A8657"/><stop offset="1" stop-color="#0F5F3D"/></linearGradient><linearGradient id="mcS2" x1="0" x2="1"><stop offset="0" stop-color="#8E9A97"/><stop offset=".45" stop-color="#F4F7F6"/><stop offset="1" stop-color="#7C8885"/></linearGradient></defs><path d="M113 0h20L109 42H91Z" fill="#0A4029"/><path d="M67 0h20L109 42H91Z" fill="url(#mcS1)"/><path d="M71 0 93 40M83 0 105 40" stroke="#fff" stroke-opacity=".35" stroke-width=".8" stroke-dasharray="2.500 2" fill="none"/><rect x="88" y="37" width="24" height="12" rx="2.500" fill="url(#mcS2)" stroke="#66716E" stroke-width=".6"/><circle cx="100" cy="43" r="1.700" fill="#66716E"/><path d="M100 49v4" stroke="#7C8885" stroke-width="5"/><path d="M100 53c-5.500 0-8 3.200-8 7.500v7c0 4 3.200 6.500 8 6.500s8-2.500 8-6.500v-3" fill="none" stroke="#66716E" stroke-width="4.600" stroke-linecap="round"/><path d="M100 53c-5.500 0-8 3.200-8 7.500v7c0 4 3.200 6.500 8 6.500s8-2.500 8-6.500v-3" fill="none" stroke="#E3E9E7" stroke-width="2.800" stroke-linecap="round"/></svg>';
  var BEAT = [[0, 30], [70, 30], [80, 20], [90, 44], [102, 4], [116, 56], [126, 24], [134, 36], [140, 30], [250, 30], [260, 20], [270, 44], [282, 4], [296, 56], [306, 24], [314, 36], [320, 30], [430, 30], [440, 20], [450, 44], [462, 4], [476, 56], [486, 24], [494, 36], [500, 30], [560, 30]];
  function pulse(pct, ink) {
    var X = 560 * Math.max(0, Math.min(1, pct)), cut = [];
    for (var i = 0; i < BEAT.length; i++) { if (BEAT[i][0] <= X) cut.push(BEAT[i]); else { var a = BEAT[i - 1], b = BEAT[i], k = (X - a[0]) / (b[0] - a[0]); cut.push([X, a[1] + (b[1] - a[1]) * k]); break; } }
    var pl = function (p, o) { return '<polyline points="' + p.map(function (q) { return (560 - q[0]).toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '" fill="none" stroke="' + ink + '" stroke-opacity="' + o + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>'; };
    return '<svg class="mc-pulse" role="img" aria-label="التقدم للمستوى التالي ' + Math.round(pct * 100) + '%" viewBox="0 0 560 60" preserveAspectRatio="none">' + pl(BEAT, .25) + (X > 1 ? pl(cut, 1) : '') + '</svg>';
  }
  var logoSrc = function (k) { var i = document.querySelector('img[data-logo="' + k + '"]'); return i ? i.src : ''; };
  function faceVars(t) { return '--c1:' + t.c[0] + ';--c2:' + t.c[1] + ';--c3:' + t.c[2] + ';--ink:' + t.ink + ';--ink2:' + t.ink2 + ';--chipbg:rgba(255,255,255,.18);--rule:rgba(255,255,255,.22);--pat:.11'; }
  // تفاعل اللجنة حول دائرة الحرف. الحركة كلها في member-card.css
  var ln = function (d, o) { return '<path d="' + d + '" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' + (o || '') + '/>'; };
  var orb = function (a) { var e = 'cx="50" cy="50" rx="46" ry="17" transform="rotate(' + a + ' 50 50)" fill="none" stroke="#fff"'; return '<ellipse ' + e + ' stroke-opacity=".38" stroke-width="1"/><ellipse class="fx-el" ' + e + ' stroke-width="4.200" stroke-linecap="round" pathLength="100" stroke-dasharray="1 99" stroke-dashoffset="' + -(a / 2 + 8) + '"/>'; };
  var FX = {
    media: '<g class="fx-a">' + ln('M15 31V19a4 4 0 0 1 4-4h12M69 15h12a4 4 0 0 1 4 4v12M85 69v12a4 4 0 0 1-4 4H69M31 85H19a4 4 0 0 1-4-4V69', ' stroke-opacity=".9"') + '</g>',
    science: orb(0) + orb(60) + orb(120),
    admit: '<circle class="fx-a" cx="50" cy="50" r="35" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.600" stroke-dasharray="3 5"/><circle class="fx-c" cx="50" cy="50" r="41" fill="none" stroke="#fff" stroke-width="2.600" stroke-linecap="round" pathLength="100" stroke-dasharray="26 100" stroke-dashoffset="0" transform="rotate(-90 50 50)"/>',
    pr: '<circle class="fx-w" cx="50" cy="50" r="33" fill="none" stroke="#fff" stroke-width="2" stroke-opacity=".75"/><circle class="fx-w w2" cx="50" cy="50" r="39" fill="none" stroke="#fff" stroke-width="1.800" stroke-opacity=".45"/><circle class="fx-w w3" cx="50" cy="50" r="45" fill="none" stroke="#fff" stroke-width="1.500" stroke-opacity=".25"/>',
    decor: '<g class="fx-a"><g class="fx-s">' + ln('M12 17h12v12H12z') + '</g><g class="fx-s s2"><circle cx="83" cy="23" r="6.500" fill="none" stroke="#fff" stroke-width="2"/></g><g class="fx-s s3">' + ln('M82 70l7.500 13h-15z') + '</g><g class="fx-s s4">' + ln('M11 71l2.400 5.600 5.600 2.400-5.600 2.400L11 87l-2.400-5.600L3 79l5.600-2.400z') + '</g></g>',
    heart: '<circle class="fx-a" cx="50" cy="50" r="34" fill="none" stroke="#fff" stroke-width="1.800" stroke-opacity=".6"/><circle class="fx-b" cx="50" cy="50" r="41" fill="none" stroke="#fff" stroke-width="1.200" stroke-opacity=".28"/>'
  };
  var BADGE = {
    media: '<path d="M4 8h3l1.500-2.500h7L17 8h3v11H4z"></path><circle cx="12" cy="13" r="3.500"></circle>',
    science: '<path d="M10 3.500h4M11 3.500v6L5.500 18.500a1.700 1.700 0 0 0 1.500 2.500h10a1.700 1.700 0 0 0 1.500-2.500L13 9.500v-6M8.300 15h7.400"></path>',
    admit: '<rect x="5" y="4.500" width="14" height="16" rx="2"></rect><path d="M9 3h6v3H9z"></path><polyline points="8.500,13.500 11,16 15.500,11"></polyline>',
    pr: '<path d="M4 10v4h3l7 4.500v-13L7 10H4z"></path><path d="M17.500 9a4 4 0 0 1 0 6"></path>',
    decor: '<path d="M5 11V8.500a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2V11M3 11h18v6H3zM5 17v2.500M19 17v2.500"></path>',
    heart: '<path d="M12 20s-7.500-4.600-7.500-10.300A4.200 4.200 0 0 1 12 7.200a4.200 4.200 0 0 1 7.500 2.500C19.500 15.400 12 20 12 20z"></path>'
  };
  function play(mc) { // يعمل مرة عند الضغط على الدائرة
    if (still()) return; mc.classList.remove('play'); void mc.offsetWidth; mc.classList.add('play'); clearTimeout(mc._pt); mc._pt = setTimeout(function () { mc.classList.remove('play'); }, 1900);
  }
  var uid = 0; // معرّفات تدرج الشريط لا تتكرر بين البطاقات
  function cardHTML(c, o) {
    o = o || {}; uid++;
    var t = c.theme, pat = '<span class="mc-pat" style="background-image:url(&quot;data:image/svg+xml,' + encodeURIComponent(PATS.light).replace(/'/g, '%27') + '&quot;)"></span><span class="mc-holo"></span>';
    var extra = c.cups.length - MAX_CUPS, ini = esc(c.name.trim().charAt(0)), nm = '<div class="mc-name' + (c.name.length > 18 ? ' l' : '') + '">' + esc(c.name) + '</div>', hole = '<span class="mc-hole"></span>';
    var front = '<div class="mc-face mc-front">' + hole + '<div class="mc-card">' + pat
      + '<img class="mc-logo" alt="" src="' + logoSrc('dark') + '"><div class="mc-org">لجنة جودة الحياة</div><div class="mc-avw"><svg class="mc-fx" aria-hidden="true" viewBox="0 0 100 100">' + FX[t.key] + '</svg><span class="mc-av">' + ini + '</span><span class="mc-bdg">' + svg(BADGE[t.key], 16) + '</span></div>' + nm + '<div class="mc-sub">' + esc(c.comm || 'عضو اللجنة') + '</div>'
      + '<div class="mc-tags"><span class="mc-st">' + esc(c.role) + '</span></div>'
      + '<div class="mc-bot"><div><div class="mc-cups">' + c.cups.slice(0, MAX_CUPS).map(function (k) { return '<span class="mc-cup t-' + k.tier + '" title="' + esc(k.name) + '">' + (B().icon ? B().icon(k.icon, 16) : '') + '</span>'; }).join('') + (extra > 0 ? '<span class="mc-more" dir="ltr">+' + extra + '</span>' : '') + '</div><div class="mc-no"><small>رقم العضوية</small>' + esc(c.no) + '</div></div><div class="mc-qr">' + (o.stack ? '' : qrSvg(c.url || c.no)) + '</div></div><span class="mc-flash"></span><span class="mc-sweep"></span></div></div>';
    var back = '<div class="mc-face mc-back">' + hole + '<div class="mc-card">' + pat
      + '<div class="mc-lv">المستوى ' + c.level.n + '<br>' + esc(c.level.name) + '</div>' + pulse(c.level.pct, t.ink)
      + '<div class="mc-nums"><div><b>' + c.points + '</b><span>نقطة</span></div><div><b>' + c.cups.length + '</b><span>كؤوس</span></div></div><div class="mc-join"><span>الانضمام: </span>' + (c.joined ? fmt(c.joined, { month: 'long', year: 'numeric' }) : 'غير مسجّل') + '</div>'
      + '<div class="mc-acts">' + (c.events.length ? c.events.map(function (e) { return '<div class="mc-act"><div><span>' + esc(e.text) + '</span>' + (e.t ? '<time>' + fmt(e.t, { day: 'numeric', month: 'long' }) + '</time>' : '') + '</div>' + (e.pts ? '<b>' + (e.pts > 0 ? '+' : '') + Number(e.pts) + '</b>' : '') + '</div>'; }).join('') : '<div class="mc-act"><div><span>لا يوجد نشاط مسجّل بعد</span></div></div>') + '</div></div></div>';
    var strip = o.stack ? '<div class="mw-strip">' + pat.replace('<span class="mc-holo"></span>', '') + hole + '<div class="mw-row"><span class="mc-av">' + ini + '</span><div class="mw-id">' + nm + '<div class="mc-sub">' + esc(c.comm || 'عضو اللجنة') + ' · ' + esc(c.role) + '</div></div>' + (c.active ? '' : '<span class="mc-st off">مجمّد</span>') + '<div class="mw-pt">' + c.points + '<small>نقطة</small></div></div></div>' : '';
    return '<div class="mc mc-' + t.key + (t.mono ? ' mono' : '') + '" data-mc="' + esc(c.id) + '" role="button" tabindex="0" dir="rtl" style="' + faceVars(t) + '">' + strip + '<div class="mc-swing"><div class="mc-tilt"><div class="mc-flip">' + front + back + '</div></div>' + STRAP_SVG.replace(/mcS(\d)/g, 'mcS$1_' + uid) + '</div></div>';
  }
  var models = {}; // آخر بيانات مرسومة لكل بطاقة
  function sides(mc) {
    var on = mc.classList.contains('flipped'), c = models[mc.getAttribute('data-mc')], stack = mc.closest('.mw-it'), closed = stack && !stack.classList.contains('on');
    mc.querySelector('.mc-front').setAttribute('aria-hidden', on); mc.querySelector('.mc-back').setAttribute('aria-hidden', !on);
    if (c) mc.setAttribute('aria-label', closed ? 'افتح بطاقة ' + c.name + '، ' + (c.comm ? c.comm + '، ' : '') + (c.active ? '' : 'مجمّد، ') + c.points + ' نقطة' : 'بطاقة ' + c.name + '، ' + c.no + '، ' + 'النقاط ' + c.points + '، الكؤوس ' + c.cups.length + '. اضغط لقلب البطاقة');
  }
  function mount(box, m, o) {
    var c = model(m), old = box.querySelector('.mc'), flipped = old && old.getAttribute('data-mc') === String(c.id) && old.classList.contains('flipped');
    models[c.id] = c;
    var sig = JSON.stringify([c, o]); if (old && box._sig === sig) return; box._sig = sig;
    box.innerHTML = cardHTML(c, o) + (o && o.bare ? '' : '<p class="mc-hint">اضغط البطاقة لقلبها، والدائرة لتفاعل اللجنة</p>' + btns(c, m, o));
    var mc = box.querySelector('.mc'); if (flipped) mc.classList.add('flipped'); sides(mc);
    if (!old && !(o && o.bare)) setTimeout(function () { if (mc.isConnected && mc.offsetParent) play(mc); }, 1500); // مرة عند الظهور
  }
  function btns(c, m, o) {
    o = o || {}; var b = function (a, ic, l, pri) { return '<button type="button" class="sp-btn' + (pri ? ' sp-pri' : '') + '" data-mca="' + a + '" data-id="' + esc(c.id) + '">' + svg(I[ic], 18) + '<span>' + l + '</span></button>'; };
    return (o.sup && !c.active ? '<p class="mc-note">العضوية مجمّدة. يظهر هذا للمشرفين فقط، ولا يظهر على البطاقة.</p>' : '') + (o.file || o.close ? '<div class="mc-main">' + (o.file && B().openFile ? b('file', 'file', 'ملف العضو', true) : '') + (o.close ? b('close', 'stack', 'كل البطاقات') : '') + '</div>' : '') + '<div class="mc-btns">' + b('save', 'save', 'حفظ كصورة') + (c.url ? b('copy', 'link', 'نسخ الرابط') : '') + b('qr', 'qr', 'تكبير الرمز') + (o.sup && !m.created_at && B().can('accounts') ? b('join', 'cal', 'الانضمام') : '') + '</div>';
  }

  /* ---------- القلب والإمالة ---------- */
  var tilt = null, downAt = null, moved = false;
  var reset = function () { if (tilt) { tilt.classList.remove('tilting'); tilt.style.removeProperty('--rx'); tilt.style.removeProperty('--ry'); tilt.style.removeProperty('--rz'); tilt = null; } };
  var usable = function (mc) { var it = mc && mc.closest('.mw-it'); return mc && (!it || it.classList.contains('on')); };
  document.addEventListener('pointerdown', function (e) { downAt = [e.clientX, e.clientY]; moved = false; });
  document.addEventListener('pointermove', function (e) {
    if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 12) moved = true;
    var mc = e.target.closest && e.target.closest('.mc');
    if (tilt && mc !== tilt) reset();
    if (!usable(mc) || still() || (e.pointerType !== 'mouse' && !e.buttons)) return;
    var r = mc.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    tilt = mc; mc.classList.add('tilting');
    mc.style.setProperty('--ry', ((x - .5) * 18).toFixed(2) + 'deg'); mc.style.setProperty('--rz', ((.5 - x) * 4).toFixed(2) + 'deg'); mc.style.setProperty('--rx', ((.5 - y) * 12).toFixed(2) + 'deg');
    mc.style.setProperty('--mx', (x * 100).toFixed(1) + '%'); mc.style.setProperty('--my', (y * 100).toFixed(1) + '%');
  });
  ['pointerup', 'pointercancel'].forEach(function (n) { document.addEventListener(n, function (e) { downAt = null; if (e.pointerType !== 'mouse') reset(); }); });
  document.documentElement.addEventListener('pointerleave', reset);
  function press(mc) {
    var it = mc.closest('.mw-it');
    if (it && !it.classList.contains('on')) { var w = it.parentNode; return it.classList.contains('deck') ? openCard(w, null) : openCard(w, mc.getAttribute('data-mc')); }
    mc.classList.toggle('flipped'); sides(mc);
  }
  document.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('mc')) { e.preventDefault(); press(e.target); } });
  document.addEventListener('click', function (e) {
    var mc = e.target.closest('.mc'); if (mc) { if (moved) { moved = false; return; } if (e.target.closest('.mc-avw') && usable(mc)) return play(mc); return press(mc); }
    var b = e.target.closest('[data-mca]'); if (!b) return;
    var a = b.getAttribute('data-mca'), id = b.getAttribute('data-id'), c = models[id];
    if (a === 'view') return setView(b.getAttribute('data-v'));
    if (!c) return;
    if (a === 'file') return B().openFile(id);
    if (a === 'close') return openCard(b.closest('.mw'), null);
    if (a === 'copy') return copy(c.url);
    if (a === 'qr') return bigQr(c);
    if (a === 'join') return joinForm(id);
    if (a === 'save') { var scope = b.closest('.mc-box,.mw'), card = scope && (scope.querySelector('.mw-it.on .mc') || scope.querySelector('.mc')); return saveImage(c, card && card.classList.contains('flipped'), b); }
  });

  /* ---------- الرابط ورمز QR وتاريخ الانضمام ---------- */
  function copy(text) {
    var ok = function () { B().toast('نُسخ رابط الملف'); };
    var manual = function () { var t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0;top:0'; document.body.appendChild(t); t.select(); var done = false; try { done = document.execCommand('copy'); } catch (e) {} t.remove(); if (done) ok(); else B().toast('تعذّر النسخ من هذا المتصفح'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, manual); else manual();
  }
  function bigQr(c) {
    var ov = B().overlay('<h2 class="cred-t" style="margin-bottom:12px">' + esc(c.name) + '</h2><div class="mc-big">' + qrSvg(c.url || c.no) + '</div><p class="cred-s">' + esc(c.no) + ' · يفتح ملف العضو للمشرف بعد تسجيل الدخول.</p><div class="cred-act"><button type="button" class="cred-pri">إغلاق</button></div>');
    ov.querySelector('.cred-pri').onclick = function () { ov.remove(); };
  }
  function joinForm(id) {
    if (!B().can('accounts')) return;
    var pool = B().scopedAll(), m = pool.filter(function (x) { return String(x.id) === id; })[0]; if (!m) return;
    var none = pool.filter(function (x) { return x !== m && !joinedOf(x); }), cur = joinedOf(m), iso = function (t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
    var ov = B().overlay('<h2 class="cred-t" style="margin-bottom:12px">تاريخ انضمام ' + esc(m.name) + '</h2><div class="cred-f"><label for="mcJ">التاريخ</label><div class="cred-w"><input id="mcJ" type="date" max="' + iso(Date.now()) + '" value="' + (cur ? iso(cur) : '') + '"></div></div>'
      + (none.length ? '<label class="perm-item" style="min-height:44px;margin-bottom:8px"><input type="checkbox" id="mcJA"> ' + (none.length === 1 ? 'طبّقه على عضو آخر بدون تاريخ' : 'طبّقه على بقية الأعضاء بدون تاريخ (' + none.length + ')') + '</label>' : '') + '<div class="cred-act"><button type="button" class="cred-pri">حفظ</button><button type="button" class="cred-sec">إلغاء</button></div>');
    ov.querySelector('.cred-sec').onclick = function () { ov.remove(); };
    ov.querySelector('.cred-pri').onclick = function () {
      var v = ov.querySelector('#mcJ').value; if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return B().toast('اختر التاريخ أولًا');
      var all = ov.querySelector('#mcJA'), list = [m].concat(all && all.checked ? none : []);
      list.forEach(function (x) { x.joined = v; }); B().log('تاريخ انضمام', m.name + (list.length > 1 ? ' و' + (list.length - 1) + ' غيره' : '') + ': ' + v); B().save(); ov.remove(); B().refresh(); B().toast('حُفظ تاريخ الانضمام');
    };
  }

  /* ---------- حفظ كصورة: يرسم الوجه الظاهر على Canvas ---------- */
  function loadImg(src) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = src; }); }
  function rr(x, a, b, w, h, r) { r = Math.min(r, w / 2, h / 2); x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  async function paint(c, back) {
    var CW = 324, CH = 576, S = 10 / 3, W = 252, OX = (CW - W) / 2, OY = 86, host = el('<div aria-hidden="true" class="qol light" style="position:absolute;left:-9999px;top:0;width:' + W + 'px"></div>');
    (document.getElementById('qolRoot') || document.body).appendChild(host);
    try {
      host.innerHTML = cardHTML(c); var face = host.querySelector(back ? '.mc-back' : '.mc-front');
      host.querySelectorAll('.mc-swing,.mc-tilt,.mc-flip,.mc-face').forEach(function (n) { n.style.transform = 'none'; n.style.transition = 'none'; n.style.animation = 'none'; }); host.querySelector('.mc').style.perspective = 'none';
      if (document.fonts && document.fonts.load) await Promise.all([400, 600, 700].map(function (w) { return document.fonts.load(w + ' 20px "IBM Plex Sans Arabic"', 'أ1'); })).catch(function () {});
      await Promise.all([].map.call(face.querySelectorAll('img'), function (i) { return i.decode ? i.decode().catch(function () {}) : null; }));
      var cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920; var x = cv.getContext('2d'); x.scale(S, S);
      var t = c.theme, tile = await loadImg('data:image/svg+xml,' + encodeURIComponent(PATS.light));
      var svgImg = function (n, w, h, col) { var cl = n.cloneNode(true); cl.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); cl.setAttribute('width', w * S); cl.setAttribute('height', h * S); cl.removeAttribute('class'); cl.setAttribute('style', 'color:' + col); return loadImg('data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(cl))); };
      // الخلفية ثم الغلاف البلاستيكي
      var bg = x.createLinearGradient(0, 0, 0, CH); bg.addColorStop(0, '#F3F8F5'); bg.addColorStop(1, '#D6E6DC'); x.fillStyle = bg; x.fillRect(0, 0, CW, CH);
      var f = face.getBoundingClientRect(), o = { left: f.left - OX, top: f.top - OY };
      x.save(); x.shadowColor = 'rgba(5,25,16,.3)'; x.shadowBlur = 30 * S; x.shadowOffsetY = 12 * S; rr(x, OX, OY, f.width, f.height, W * .07); x.fillStyle = '#FBFDFC'; x.fill(); x.restore();
      rr(x, OX + .5, OY + .5, f.width - 1, f.height - 1, W * .07); x.strokeStyle = '#C3D0C9'; x.lineWidth = 1; x.stroke();
      var cardBg = function (a, b, w, h) {
        var an = 160 * Math.PI / 180, dx = Math.sin(an), dy = -Math.cos(an), half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2, g = x.createLinearGradient(a + w / 2 - half * dx, b + h / 2 - half * dy, a + w / 2 + half * dx, b + h / 2 + half * dy);
        g.addColorStop(0, t.c[0]); g.addColorStop(.48, t.c[1]); g.addColorStop(1, t.c[2]); x.fillStyle = g; x.fillRect(a, b, w, h);
        var ts = W * .22; x.globalAlpha = .11; for (var py = 0; py < h; py += ts) for (var px = 0; px < w; px += ts) x.drawImage(tile, a + px, b + py, ts, ts); x.globalAlpha = 1;
        var sh = x.createRadialGradient(a + w * .22, b + h * .1, 0, a + w * .22, b + h * .1, w * .8); sh.addColorStop(0, 'rgba(255,255,255,.2)'); sh.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = sh; x.fillRect(a, b, w, h);
      };
      var walk = async function (n) {
        for (var k = 0; k < n.childNodes.length; k++) {
          var ch = n.childNodes[k];
          if (ch.nodeType === 3) { text(ch); continue; }
          if (ch.nodeType !== 1 || /mc-(pat|holo|sweep|flash)/.test(ch.getAttribute('class') || '')) continue;
          var cs = getComputedStyle(ch), r = ch.getBoundingClientRect(), a = r.left - o.left, b = r.top - o.top; if (cs.display === 'none' || !r.width) continue;
          if (ch.tagName.toLowerCase() === 'svg') { x.drawImage(await svgImg(ch, r.width, r.height, cs.color), a, b, r.width, r.height); continue; }
          if (ch.className === 'mc-hole') { rr(x, a, b, r.width, r.height, r.height / 2); x.fillStyle = '#B9C6BF'; x.fill(); continue; }
          if (ch.className === 'mc-card') { x.save(); rr(x, a, b, r.width, r.height, W * .046); x.clip(); cardBg(a, b, r.width, r.height); await walk(ch); x.restore(); continue; }
          if (ch.tagName === 'IMG') { try { var pic = ch; if (t.mono) { pic = document.createElement('canvas'); pic.width = ch.naturalWidth; pic.height = ch.naturalHeight; var pc = pic.getContext('2d'); pc.drawImage(ch, 0, 0); pc.globalCompositeOperation = 'source-in'; pc.fillStyle = '#fff'; pc.fillRect(0, 0, pic.width, pic.height); } x.drawImage(pic, a, b, r.width, r.height); } catch (e) {} continue; }
          var bw = parseFloat(cs.borderTopWidth) || 0, rad = parseFloat(cs.borderTopLeftRadius) || 0; if (/%/.test(cs.borderTopLeftRadius)) rad = r.width / 2;
          if (!/^(transparent|rgba\(0, 0, 0, 0\))$/.test(cs.backgroundColor)) { rr(x, a, b, r.width, r.height, rad); x.fillStyle = cs.backgroundColor; x.fill(); }
          if (bw) { x.strokeStyle = cs.borderTopColor; x.lineWidth = bw; if (parseFloat(cs.borderBottomWidth)) { rr(x, a + bw / 2, b + bw / 2, r.width - bw, r.height - bw, rad); x.stroke(); } else { x.beginPath(); x.moveTo(a, b + bw / 2); x.lineTo(a + r.width, b + bw / 2); x.stroke(); } }
          if (ch.className.indexOf('mc-qr') !== -1) { x.save(); rr(x, a, b, r.width, r.height, rad); x.clip(); await walk(ch); x.restore(); } else await walk(ch);
        }
      };
      var text = function (node) {
        var str = node.nodeValue; if (!str.trim()) return;
        var p = node.parentNode, cs = getComputedStyle(p), rtl = cs.direction === 'rtl', lines = [], rg = document.createRange(), re = /\S+/g, w;
        while ((w = re.exec(str))) { rg.setStart(node, w.index); rg.setEnd(node, w.index + w[0].length); var q = rg.getBoundingClientRect(), L = lines[lines.length - 1]; if (L && Math.abs(L.t - q.top) < 3) { L.s += ' ' + w[0]; L.l = Math.min(L.l, q.left); L.r = Math.max(L.r, q.right); } else lines.push({ s: w[0], t: q.top, h: q.height, l: q.left, r: q.right }); }
        x.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; x.fillStyle = cs.color; x.direction = cs.direction; x.textBaseline = 'alphabetic'; x.textAlign = rtl ? 'right' : 'left'; if ('letterSpacing' in x) x.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
        var mt = x.measureText('أ'), up = mt.fontBoundingBoxAscent || parseFloat(cs.fontSize), dn = mt.fontBoundingBoxDescent || parseFloat(cs.fontSize) * .35, box = p.getBoundingClientRect();
        lines.forEach(function (L) { var s = L.s; if (cs.textOverflow === 'ellipsis' && x.measureText(s).width > box.width + 1) { while (s.length > 1 && x.measureText(s + '…').width > box.width) s = s.slice(0, -1); s += '…'; L.r = box.right; L.l = box.left; } x.fillText(s, (rtl ? L.r : L.l) - o.left, L.t - o.top + (L.h + up - dn) / 2); });
      };
      await walk(face);
      var st = host.querySelector('.mc-strap'); x.drawImage(await svgImg(st, W, W * .39, '#000'), OX, OY - W * .3, W, W * .39);
      [[67, 87, 1.0], [113, 133, -1.0]].forEach(function (q) { var k = W / 200, y0 = OY - W * .3, up = y0, d = up * 22 / 42 * q[2]; x.beginPath(); x.moveTo(OX + q[0] * k - d, 0); x.lineTo(OX + q[1] * k - d, 0); x.lineTo(OX + q[1] * k, y0 + .5); x.lineTo(OX + q[0] * k, y0 + .5); x.closePath(); x.fillStyle = q[2] > 0 ? '#15704A' : '#0A4029'; x.fill(); });
      return await new Promise(function (ok, no) { cv.toBlob(function (bl) { if (bl) ok(bl); else no(); }, 'image/png'); });
    } finally { host.remove(); }
  }
  var ready = {}; // الصورة المجهزة، حتى تبقى ورقة المشاركة ضمن نفس الضغطة على iPhone
  async function saveImage(c, back, btn) {
    var key = c.id + (back ? 'b' : 'f'), sig = JSON.stringify(c); btn.disabled = true;
    try {
      var hit = ready[key], blob = hit && hit.sig === sig ? hit.blob : await paint(c, back); ready[key] = { sig: sig, blob: blob };
      var name = c.no + (back ? '-back' : '') + '.png', touch = window.matchMedia && matchMedia('(pointer: coarse)').matches, f = null;
      try { f = new File([blob], name, { type: 'image/png' }); } catch (e) {}
      if (touch && f && navigator.canShare && navigator.canShare({ files: [f] })) {
        try { await navigator.share({ files: [f] }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
      }
      var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
      B().toast(back ? 'حُفظ الوجه الخلفي كصورة' : 'حُفظت البطاقة كصورة');
    } catch (e) { B().toast('تعذّر حفظ الصورة، جرّب مرة ثانية'); } finally { btn.disabled = false; }
  }

  /* ---------- المحفظة المكدسة ---------- */
  function wallet(w, members) {
    var sig = members.map(function (m) { return JSON.stringify(model(m)); }).join('|');
    if (w._sig !== sig) {
      w._sig = sig; w._m = {}; var keep = w._open;
      w.innerHTML = members.length ? '' : '<div class="m-empty">لا يوجد أعضاء بهذا البحث.</div>';
      members.forEach(function (m, i) { var it = document.createElement('div'); it.className = 'mw-it'; it.style.zIndex = i + 1; mount(it, m, { bare: true, stack: true }); w._m[m.id] = m; w.appendChild(it); });
      w._open = keep && w._m[keep] ? keep : null; if (w._open) return openCard(w, w._open, true);
    }
    layout(w, true);
  }
  function layout(w, quick) {
    var its = [].slice.call(w.querySelectorAll('.mw-it')); if (!its.length) { w.style.height = ''; return; }
    var full = w.clientWidth - 12; if (full <= 0) return;
    var cols = Math.max(1, Math.min(3, Math.floor((full + 16) / 316))); if (full < 560) cols = 1;
    var cw = Math.min(420, (full - (cols - 1) * 16) / cols), x0 = (full - cols * cw - (cols - 1) * 16) / 2, rtlX = function (i) { return x0 + (cols - 1 - i) * (cw + 16); };
    if (quick || still()) w.classList.add('no-anim');
    var open = w._open, panel = w.querySelector('.mw-panel');
    var ow = Math.min(420, full), ox = (full - ow) / 2, bw = Math.min(256, full), bx = (full - bw) / 2, oh = bw * (STRAP + TALL), step = cw * .22, ch = cw * .4;
    if (open) {
      var y = oh + 12; if (panel) { panel.style.width = ow + 'px'; panel.style.transform = ''; panel.style.left = ox + 6 + 'px'; panel.style.top = y + 6 + 'px'; y += panel.offsetHeight + 14; }
      var rest = its.filter(function (i) { return !i.classList.contains('on'); }), n = rest.length, shown = Math.min(5, n);
      its.forEach(function (it) { it.style.width = (it.classList.contains('on') ? bw : ow) + 'px'; });
      rest.forEach(function (it, k) { var p = k - (n - shown); it.style.opacity = p < 0 ? 0 : 1; it.style.pointerEvents = p < 0 ? 'none' : ''; it.style.transform = 'translate(' + ox + 'px,' + (y + Math.max(0, p) * 12) + 'px)'; });
      w.querySelector('.mw-it.on').style.cssText += ';opacity:1;transform:translate(' + bx + 'px,' + bw * STRAP + 'px)';
      w.style.height = 12 + y + (shown ? (shown - 1) * 12 + ow * .25 : 0) + 'px';
    } else {
      var per = Math.ceil(its.length / cols);
      its.forEach(function (it, i) { it.style.width = cw + 'px'; it.style.opacity = 1; it.style.pointerEvents = ''; it.style.transform = 'translate(' + rtlX(Math.floor(i / per)) + 'px,' + (i % per) * step + 'px)'; });
      w.style.height = 12 + (per - 1) * step + ch + 'px';
    }
    if (quick || still()) { void w.offsetHeight; requestAnimationFrame(function () { w.classList.remove('no-anim'); }); }
  }
  function openCard(w, id, quick) {
    var was = w._open; w._open = id; w.classList.toggle('open', !!id);
    var p = w.querySelector('.mw-panel'); if (p) p.remove();
    w.querySelectorAll('.mw-it').forEach(function (it) {
      var mc = it.querySelector('.mc'), on = mc.getAttribute('data-mc') === String(id), c = models[mc.getAttribute('data-mc')];
      it.classList.toggle('on', on); it.classList.toggle('deck', !!id && !on); if (!on) mc.classList.remove('flipped'); mc.tabIndex = id && !on ? -1 : 0;
      if (on) { var q = mc.querySelector('.mc-qr'); if (!q.firstChild) q.innerHTML = qrSvg(c.url || c.no); } sides(mc);
    });
    if (id) { w.insertAdjacentHTML('beforeend', '<div class="mw-panel"><p class="mc-hint">اضغط البطاقة لقلبها، والدائرة لتفاعل اللجنة</p>' + btns(models[id], w._m[id], { sup: true, file: true, close: true }) + '</div>'); }
    layout(w, quick);
    var focus = id || was, t = focus && [].filter.call(w.querySelectorAll('.mc'), function (x) { return x.getAttribute('data-mc') === String(focus); })[0];
    if (t && !quick) {
      t.focus({ preventScroll: true });
      var bar = document.querySelector('.mw-bar'), bs = w.id === 'hrWallet' && bar && getComputedStyle(bar), pad = bs && bs.position === 'sticky' ? bar.offsetHeight + (parseFloat(bs.top) || 0) + 10 : 84;
      var top = id ? w.getBoundingClientRect().top - pad : t.parentNode.getBoundingClientRect().top - innerHeight / 2 + 60;
      if (id ? Math.abs(top) > 4 && (top < 0 || top > innerHeight * .3) : true) window.scrollTo({ top: Math.max(0, scrollY + top), behavior: still() ? 'auto' : 'smooth' });
    }
  }
  var rs; window.addEventListener('resize', function () { clearTimeout(rs); rs = setTimeout(function () { document.querySelectorAll('.mw').forEach(function (w) { if (w.offsetParent) layout(w, true); }); }, 80); });

  /* ---------- بيانات الخادم (Supabase)، وكلها خاضعة لسياسات RLS ---------- */
  var srvCache = {};
  function memo(key, fn) { var h = srvCache[key]; if (h && Date.now() - h.t < 60000) return h.p; var p = fn(); srvCache[key] = { t: Date.now(), p: p }; p.catch(function () { delete srvCache[key]; }); return p; }
  async function rows(make) { var out = [], i = 0; for (; i < 30; i++) { var r = await make().range(i * 1000, i * 1000 + 999); if (r.error) throw r.error; out = out.concat(r.data); if (r.data.length < 1000) break; } return out; }
  async function fromServer(members, onlyId) {
    var sb = window.QOL.supabase, one = function (q) { return onlyId ? q.eq('member_id', onlyId) : q; };
    var got = await Promise.all([
      rows(function () { return sb.from('committees').select('id,name').order('id'); }),
      rows(function () { return one(sb.from('points_ledger').select('id,member_id,delta,reason,created_at')).order('id'); }),
      rows(function () { return one(sb.from('trophy_awards').select('id,member_id,created_at,trophies(title)')).order('id'); })
    ]);
    var cn = {}, by = {}, known = B().trophies(); got[0].forEach(function (c) { cn[c.id] = c.name; });
    var of = function (id) { return by[id] = by[id] || { points: 0, cups: [], events: [] }; };
    got[1].forEach(function (l) { var d = of(l.member_id); d.points += l.delta; d.events.push({ t: Date.parse(l.created_at), text: l.reason, pts: l.delta }); });
    got[2].forEach(function (a) { var ti = (a.trophies && a.trophies.title) || 'كأس', k = known.filter(function (x) { return x.name === ti; })[0], d = of(a.member_id); d.cups.push({ name: ti, tier: k ? k.tier : 'bronze', icon: k ? k.icon : 'trophy' }); d.events.push({ t: Date.parse(a.created_at), text: 'حصل على كأس «' + ti + '»' }); });
    return members.map(function (m) { var d = of(m.id); d.events.sort(function (a, b) { return b.t - a.t; }); d.comms = [m.committee_id].concat(m.extra_committee_ids || []).map(function (i) { return cn[i]; }).filter(Boolean); return Object.assign({}, m, { role: m.title, _srv: d }); });
  }
  var ownServer = function () { return memo('me:' + window.QOL_PROFILE.id, async function () { var r = await window.QOL.currentProfile(); if (r.error || !r.data || !r.data.member) return null; return (await fromServer([r.data.member], r.data.member.id))[0]; }); };
  var allServer = function () { return memo('all:' + window.QOL_PROFILE.id, async function () { return fromServer(await rows(function () { return window.QOL.supabase.from('members').select('*').is('deleted_at', null).eq('is_demo', false).order('name').order('id'); })); }); };

  /* ---------- الربط بالصفحة ---------- */
  var win = false;
  function shine() {
    var mc = document.querySelector('#myCardBox .mc'); if (!win || !mc || !mc.offsetParent || document.querySelector('.cred-bd')) return;
    win = false; if (still()) return;
    mc.classList.remove('flipped'); sides(mc); mc.classList.add('win'); setTimeout(function () { mc.classList.remove('win'); }, 1900);
  }
  function syncMember() {
    var home = document.querySelector('#dashboardShell .m-view[data-view="home"]'), m = B().me(); if (!home) return;
    var box = document.getElementById('myCardBox');
    if (!box) { box = document.createElement('div'); box.id = 'myCardBox'; box.className = 'mc-box'; var after = document.getElementById('seasonBanner'); if (after && after.parentNode === home) after.after(box); else home.prepend(box); }
    if (!m || B().state().role !== 'member') { box.innerHTML = ''; box._sig = null; return; }
    if (serverOn()) ownServer().then(function (s) { var now = B().me(); if (now && now.name === m.name) mount(box, s || m); }, function () { mount(box, m); }); else mount(box, m);
    link();
  }
  // قسم «شؤون الأعضاء»: قائمة أو محفظة
  function setView(v) { B().state().affView = v; B().save(); B().refresh(); }
  function syncAffairs(members) {
    var list = document.getElementById('affRows'); if (!list) return;
    var w = document.getElementById('affWallet'), v = B().state().affView || 'wallet';
    if (!w) {
      list.insertAdjacentHTML('beforebegin', '<div class="mw-seg" id="affSeg" role="group" aria-label="طريقة العرض"><button type="button" data-mca="view" data-v="wallet">محفظة</button><button type="button" data-mca="view" data-v="list">قائمة</button></div>');
      w = document.createElement('div'); w.className = 'mw'; w.id = 'affWallet'; list.after(w);
    }
    document.querySelectorAll('#affSeg button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-v') === v); });
    w.hidden = v !== 'wallet'; list.style.display = v === 'wallet' ? 'none' : '';
    if (v === 'wallet') wallet(w, members);
  }
  // بطاقة داخل ملف العضو
  function slots(root) { root.querySelectorAll('[data-card-slot]').forEach(function (s) { var m = B().scopedAll().filter(function (x) { return String(x.id) === s.getAttribute('data-card-slot'); })[0]; if (m) mount(s, m, { sup: true }); }); }
  // الموقع المربوط بالخادم: زر «محفظة» بجانب «قائمة / مربعات»
  function syncServerWallet() {
    var t = document.getElementById('hrViewToggle'), wrap = document.querySelector('#supHR .sup-table-wrap'); if (!t || !wrap || !serverOn() || document.getElementById('hrWallet')) return;
    var b = t.querySelector('button').cloneNode(false); b.textContent = 'محفظة'; b.dataset.v = 'wallet'; b.style.background = 'var(--card)'; b.style.color = 'var(--fg)'; t.appendChild(b);
    var w = document.createElement('div'); w.className = 'mw'; w.id = 'hrWallet'; w.hidden = true; wrap.after(w);
    t.addEventListener('click', function (e) {
      var k = e.target.closest('button'); if (!k) return; var on = k === b; w.hidden = !on; t.parentNode.classList.toggle('mw-bar', on); wrap.style.display = on ? 'none' : '';
      [].forEach.call(t.children, function (x) { var s = on ? x === b : x === k; x.style.background = s ? 'var(--acc)' : 'var(--card)'; x.style.color = s ? 'var(--on)' : 'var(--fg)'; }); if (on) fill();
    });
    var q = document.getElementById('hrSearchInput'), f = document.getElementById('hrCommitteeFilter');
    var fill = function () {
      if (w.hidden) return; if (!w.firstChild) w.innerHTML = '<div class="m-empty">جارٍ تحميل البطاقات…</div>';
      allServer().then(function (all) { var s = q.value.trim(), c = f.value; wallet(w, all.filter(function (m) { return (!s || m.name.indexOf(s) !== -1) && (!c || c === 'all' || m._srv.comms.indexOf(c) !== -1 || (c === B().noComm && !m._srv.comms.length)); })); }, function () { w._sig = null; w.innerHTML = '<div class="m-empty">تعذّر تحميل البطاقات. تأكد من الإنترنت ثم اضغط «محفظة» مرة ثانية.</div>'; });
    };
    q.addEventListener('input', fill); f.addEventListener('change', fill);
  }
  function dialog(m) {
    var ov = B().overlay('<div class="mc-box" style="margin:0 auto 12px"></div><div class="cred-act"><button type="button" class="cred-sec" style="flex:1">إغلاق</button></div>');
    mount(ov.querySelector('.mc-box'), m, { sup: true }); ov.querySelector('.cred-sec').onclick = function () { ov.remove(); };
  }
  function openByName(name) {
    if (!serverOn()) { var m = B().scopedAll().filter(function (x) { return x.name === name; })[0]; if (m) dialog(m); return !!m; }
    allServer().then(function (all) { var hit = all.filter(function (x) { return x.name === name; })[0]; if (hit) dialog(hit); else B().toast('لا توجد بطاقة لهذا العضو على الخادم'); }, function () { B().toast('تعذّر تحميل البطاقة، تأكد من الإنترنت'); });
    return true;
  }
  // رابط البطاقة (من رمز QR): يفتح بعد تسجيل الدخول وحسب الصلاحية
  function link() {
    var h = /^#card=([\w%-]{1,60})$/.exec(location.hash), st = B().state(); if (!h || !st.user || (st.role !== 'member' && st.role !== 'supervisor')) return;
    var id = decodeURIComponent(h[1]); history.replaceState(null, '', location.pathname + location.search);
    var no = function () { B().toast(st.role === 'member' ? 'بطاقات الأعضاء يفتحها المشرفون فقط' : 'هذا العضو غير موجود أو خارج نطاقك'); };
    if (st.role === 'member') {
      var mine = serverOn() ? ownServer() : Promise.resolve(B().me());
      return mine.then(function (m) { if (!m || String(m.id) !== id) return no(); B().home(); document.getElementById('myCardBox').scrollIntoView({ block: 'center' }); }, no);
    }
    if (serverOn()) return allServer().then(function (a) { var m = a.filter(function (x) { return x.id === id; })[0]; if (m) dialog(m); else no(); }, no);
    if (!B().scopedAll().some(function (x) { return String(x.id) === id; })) return no();
    if (B().openFile) B().openFile(id);
  }
  window.addEventListener('hashchange', function () { if (B()) link(); });

  window.QOLCard = {
    sync: function (k) { if (!B()) return; if (k === 'member') syncMember(); else { syncServerWallet(); setTimeout(link, 0); } setTimeout(shine, 60); },
    affairs: syncAffairs, slots: slots, openByName: openByName,
    win: function () { win = true; setTimeout(shine, 250); }, shine: function () { setTimeout(shine, 60); },
    qr: QR, THEMES: THEMES
  };
  if (B() && B().state().user) { if (B().state().role === 'member') window.QOLCard.sync('member'); else { B().refresh(); window.QOLCard.sync('sup'); } }
  // الموقع المربوط بالخادم: استرجاع الجلسة بعد تحديث الصفحة، وانتظار أزرار العرض من members.js
  if (window.QOL && window.QOL.ready) {
    var again = function () { if (!B() || !B().state().user) return; srvCache = {}; window.QOLCard.sync(B().state().role === 'member' ? 'member' : 'sup'); };
    if (!window.QOL_PROFILE) window.QOL.currentProfile().then(function (r) { if (r && r.data && r.data.profile && !window.QOL_PROFILE) { window.QOL_PROFILE = r.data.profile; window.QOL_MEMBER = r.data.member; again(); } });
    var iv = setInterval(function () { if (document.getElementById('hrWallet')) clearInterval(iv); else if (B()) syncServerWallet(); }, 1500);
  }
})();
