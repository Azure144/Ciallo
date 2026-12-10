/* ciallo.love — 单页逻辑：点击任意位置飘出 Ciallo（随机字体）+ 声音 + 计数 */

(() => {
  'use strict';

  const TEXT = 'Ciallo～(∠・ω< )⌒☆';
  const FALLBACK = "'Yu Gothic', 'Microsoft YaHei', sans-serif";

  /* 17 款字体（assets/fonts/，只含这句颜文字用到的字形） */
  const FONTS = [
    'Mochiy Pop One', 'Kiwi Maru', 'Zen Maru Gothic', 'Dela Gothic One',
    'Rampart One', 'Reggae One', 'Potta One', 'Yusei Magic', 'DotGothic16',
    'RocknRoll One', 'ZCOOL KuaiLe', 'Ma Shan Zheng', 'Long Cang',
    'ZCOOL QingKe HuangYou', 'Stick', 'Train One', 'Shippori Mincho'
  ].map((name) => ({ name, stack: `'${name}', ${FALLBACK}` }));

  /* 飘字配色：定义在 CSS 里（--float-1 … --float-7），换主题只改样式表 */
  const COLORS = (() => {
    const cs = getComputedStyle(document.documentElement);
    const list = [1, 2, 3, 4, 5, 6, 7]
      .map((i) => cs.getPropertyValue('--float-' + i).trim())
      .filter(Boolean);
    return list.length
      ? list
      : ['#fff6d6', '#ff8fb8', '#ffc53d', '#63e6be', '#74c0fc', '#b197fc', '#ffa94d'];
  })();

  const $ = (s) => document.querySelector(s);
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  const stage = $('#stage');
  const big = $('#big');
  const countEl = $('#count');
  const soundBtn = $('#sound');

  /* ---------- 计数（本机） ---------- */
  const KEY = 'ciallo.count';
  let count = 0;
  try { count = parseInt(localStorage.getItem(KEY) || '0', 10) || 0; } catch { count = 0; }
  countEl.textContent = count;

  /* 写入节流：彩蛋一次能飘几十个，逐次同步写会卡主线程 */
  let saveTimer = null;
  function flushCount() {
    clearTimeout(saveTimer);
    saveTimer = null;
    try { localStorage.setItem(KEY, String(count)); } catch { /* 隐私模式忽略 */ }
  }
  function saveCount() {
    if (saveTimer) return;
    saveTimer = setTimeout(flushCount, 500);
  }
  window.addEventListener('pagehide', flushCount);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushCount();
  });

  /* ---------- 字体：避免连续两次同一款 ---------- */
  let lastFont = -1;
  function nextFont() {
    let i = Math.floor(Math.random() * FONTS.length);
    if (i === lastFont) i = (i + 1) % FONTS.length;
    lastFont = i;
    return FONTS[i];
  }

  /* ---------- 让大号 Ciallo 在任意屏幕上都不溢出 ---------- */
  /* 同时受宽度和高度约束：横屏手机矮、超宽屏宽，都能自适应 */
  function fitBig() {
    big.style.fontSize = '96px';
    const w96 = big.scrollWidth || 1;
    const h96 = big.offsetHeight || 1;
    // 手机上留多一点边距，桌面可以更满
    const margin = window.innerWidth < 640 ? 0.92 : 0.94;
    const availW = window.innerWidth * margin;
    const availH = window.innerHeight * 0.56;
    const size = Math.min((96 * availW) / w96, (96 * availH) / h96, 260);
    big.style.fontSize = Math.max(14, Math.round(size * 10) / 10) + 'px';
  }

  /* ---------- 飘一个 ---------- */
  /* 按当前真实尺寸重新夹一次位置：起点、飘动范围都保证整条 Ciallo 在屏幕内 */
  function place(el) {
    const g = el._geo;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cos = Math.abs(Math.cos(g.rot));
    const sin = Math.abs(Math.sin(g.rot));
    const box = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      return { bw: w * cos + h * sin, bh: w * sin + h * cos };
    };

    let b = box();
    const MAX_S = 1.5;
    if (MAX_S * b.bw > vw - 16 || MAX_S * b.bh > vh - 16) {
      // 屏幕太窄：先按比例缩字号再量一次
      const k = Math.min((vw - 16) / (MAX_S * b.bw), (vh - 16) / (MAX_S * b.bh));
      g.size = Math.max(9, g.size * k);
      el.style.fontSize = g.size.toFixed(1) + 'px';
      b = box();
    }

    const s = Math.min(g.s, (vw - 16) / b.bw, (vh - 16) / b.bh);
    const extX = (b.bw * s) / 2 + 8;
    const extY = (b.bh * s) / 2 + 8;

    const cx = Math.min(Math.max(g.x, extX), Math.max(extX, vw - extX));
    const cy = Math.min(Math.max(g.y, extY), Math.max(extY, vh - extY));
    el.style.left = cx + 'px';
    el.style.top = cy + 'px';

    const dxMax = Math.min(130, vw - extX - cx);
    const dxMin = -Math.min(130, cx - extX);
    // 默认往上飘；彩蛋「倒流」时改成往下掉
    const room = g.dir === 'down' ? vh - extY - cy : cy - extY;
    const dist = Math.max(0, Math.min(g.dist, room));

    el.style.setProperty('--dx', rand(dxMin, dxMax).toFixed(0) + 'px');
    el.style.setProperty('--dy', (g.dir === 'down' ? dist : -dist).toFixed(0) + 'px');
    el.style.setProperty('--s', s.toFixed(2));
  }

  function spawn(x, y, opts = {}) {
    const el = document.createElement('span');
    el.className = 'float';
    el.textContent = opts.text || TEXT;
    el.setAttribute('aria-hidden', 'true');

    const f = opts.font || nextFont();
    el.style.fontFamily = f.stack;
    el.style.color = opts.color || pick(COLORS);

    const rot = rand(-20, 20) * (Math.PI / 180);
    // 飘字大小随屏幕走：手机略小、超宽屏略大
    const scale = Math.min(1.5, Math.max(0.82, window.innerWidth / 1280));
    el._geo = {
      x,
      y,
      rot,
      s: rand(1, 1.5),
      dist: rand(150, 320),
      size: rand(16, 46) * scale * (opts.sizeScale || 1),
      dir: opts.dir || 'up'
    };
    el.style.fontSize = el._geo.size.toFixed(1) + 'px';
    el.style.setProperty('--r', ((rot * 180) / Math.PI).toFixed(1) + 'deg');
    el.style.setProperty('--dur', (opts.dur || rand(1.6, 2.6)).toFixed(2) + 's');

    stage.appendChild(el);
    place(el);

    el.addEventListener('animationend', () => el.remove());
    setTimeout(() => el.remove(), (opts.dur || 2.6) * 1000 + 1400); // 兜底清理

    // 彩蛋生成的飘字不计入「Ciallo 了 N 次」，那个数字只统计用户自己点的
    if (opts.count !== false) {
      count += 1;
      countEl.textContent = count;
      onCount(count);
      saveCount();
    }
    return el;
  }

  /* ---------- 声音 ---------- */
  const Sound = (() => {
    let ctx = null;
    let mode = 'chime';
    const clips = [];
    let lastAt = 0;

    const modes = () =>
      clips.length
        ? [['clip', '语音包'], ['chime', '叮咚'], ['mute', '静音']]
        : [['chime', '叮咚'], ['mute', '静音']];

    const label = () => (modes().find((m) => m[0] === mode) || [0, '叮咚'])[1];

    function ensure() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }

    /* 自带音效：两声上行的「叮咚」，每次音高略有变化 */
    function chime() {
      const c = ensure();
      if (!c) return;
      const t = c.currentTime;
      const base = 1046.5 * Math.pow(2, rand(-2, 2) / 12);
      [base, base * 1.5].forEach((freq, i) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        const t0 = t + i * 0.06;
        osc.type = i ? 'triangle' : 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.16, t0 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
        osc.connect(gain).connect(c.destination);
        osc.start(t0);
        osc.stop(t0 + 0.26);
      });
    }

    /* 自己的音频：assets/audio/ 下的文件
       原则：正在播的那条永远不打断。同时在播的上限是 3 条，满了这次就不出声，
       等其中一条自然播完再补上——宁可偶尔静一下，也不要半句话被掐断。 */
    const MAX_VOICES = 3;
    const playing = [];
    let lastClip = null;
    function clip() {
      for (let i = playing.length - 1; i >= 0; i--) {
        const el = playing[i];
        // 播完的、或者被系统挂起（暂停且已有进度）的，都释放名额
        if (el.ended || (el.paused && el.currentTime > 0)) playing.splice(i, 1);
      }
      if (playing.length >= MAX_VOICES) return; // 满了：这次静音，绝不 pause 正在播的

      const idle = clips.filter((a) => !playing.includes(a) && a !== lastClip);
      if (!idle.length) return;

      let a;
      if (playing.length >= 2) {
        // 忙的时候优先挑短的，轮转快一点，不容易糊在一起
        const short = idle
          .slice()
          .sort((x, y) => (x.duration || 2) - (y.duration || 2))
          .slice(0, 5);
        a = pick(short);
      } else {
        a = pick(idle);
      }

      try {
        a.currentTime = 0;
        a.play().catch(() => {
          // 被自动播放策略拦下时把它从「在播」里摘掉，免得占着名额
          const i = playing.indexOf(a);
          if (i >= 0) playing.splice(i, 1);
        });
        a.addEventListener('ended', () => {
          const i = playing.indexOf(a);
          if (i >= 0) playing.splice(i, 1);
        }, { once: true });
        playing.push(a);
        lastClip = a;
      } catch { /* ignore */ }
    }

    function play() {
      if (mode === 'mute') return;
      const now = performance.now();
      if (now - lastAt < 70) return; // 连发时别糊成一片
      lastAt = now;
      if (mode === 'clip' && clips.length) clip();
      else chime();
    }

    function cycle() {
      const list = modes();
      const i = list.findIndex((m) => m[0] === mode);
      mode = list[(i + 1) % list.length][0];
      return label();
    }

    /* 彩蛋音：可以变调（低沉 / 尖锐），不改动素材本身 */
    function egg(kind) {
      if (mode === 'mute') return;
      if (mode !== 'clip' || !clips.length) { chime(); return; }
      const a = pick(clips.filter((c) => c !== lastClip)) || clips[0];
      const rate = kind === 'low' ? 0.78 : kind === 'high' ? 1.22 : 1;
      try {
        a.preservesPitch = false;
        a.webkitPreservesPitch = false;
        a.playbackRate = rate;
        a.currentTime = 0;
        a.play().catch(() => {});
        lastClip = a;
        if (rate !== 1) {
          a.addEventListener('ended', () => { a.playbackRate = 1; }, { once: true });
        }
      } catch { chime(); }
    }

    /* 探测 assets/audio/ 里有没有音频：先看 manifest.json，没有就试 ciallo.mp3 */
    async function loadClips() {
      const base = 'assets/audio/';
      let files = [];
      try {
        const r = await fetch(base + 'manifest.json', { cache: 'no-cache' });
        if (r.ok) {
          const j = await r.json();
          files = Array.isArray(j) ? j : j.files || [];
        }
      } catch { /* 没有 manifest 也正常 */ }
      if (!files.length) files = ['ciallo.mp3'];

      // 并行加载，24 条也很快；单条 6 秒内没就绪就算失败
      const loaded = await Promise.all(
        files.map(
          (f) =>
            new Promise((res) => {
              const a = new Audio();
              a.preload = 'auto';
              a.src = base + f;
              const done = (ok) => res(ok ? a : null);
              a.addEventListener('canplaythrough', () => done(true), { once: true });
              a.addEventListener('error', () => done(false), { once: true });
              setTimeout(() => done(false), 6000);
            })
        )
      );
      loaded.filter(Boolean).forEach((a) => clips.push(a));
      if (clips.length) mode = 'clip';
      return clips.length;
    }

    return { play, cycle, label, loadClips, egg };
  })();

  soundBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    soundBtn.querySelector('span').textContent = Sound.cycle();
  });

  /* ---------- 触发方式：点击触发（默认）/ 长按连击 ---------- */
  const MODE_KEY = 'ciallo.trigger';
  let holdMode = false;
  try { holdMode = localStorage.getItem(MODE_KEY) === 'hold'; } catch { holdMode = false; }

  const segBtns = Array.from(document.querySelectorAll('.seg-btn'));
  function syncMode() {
    segBtns.forEach((b) =>
      b.setAttribute('aria-pressed', String((b.dataset.mode === 'hold') === holdMode))
    );
  }
  segBtns.forEach((b) =>
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      holdMode = b.dataset.mode === 'hold';
      try { localStorage.setItem(MODE_KEY, holdMode ? 'hold' : 'click'); } catch { /* ignore */ }
      syncMode();
      stopHold();
    })
  );
  syncMode();

  /* =========================================================
     彩蛋：大字躲人
     指针靠近大号 Ciallo 时，它会像被戳到一样往反方向让开一点，
     越近让得越多，最多 14px，顺带轻微下缩和侧倾。移开就慢慢回位。
     只有精确指针（鼠标/触控笔）才启用，触屏没有悬停状态。
     ========================================================= */
  const DODGE_R = 180;    // 感知半径：指针进入文字外框外 180px 就开始让

  /* 关键：基准必须用「没被 transform 影响」的矩形。
     否则文字一让开，矩形跟着移，推力立刻变小 → 形成负反馈，
     最后稳定在半个位移上，看着就像没动。 */
  let neutralRect = null;
  function neutral() {
    if (neutralRect) return neutralRect;
    const t = big.style.transform;
    if (t) big.style.transform = 'none';
    neutralRect = big.getBoundingClientRect();
    if (t) big.style.transform = t;
    return neutralRect;
  }

  function resetDodge() {
    if (!big.classList.contains('dodging')) return;
    big.classList.remove('dodging');
    bm.dx = 0;
    bm.dy = 0;
    bm.rot = 0;
    bm.sc = 1;
    applyBig();
  }

  function dodge(e) {
    if (!big || big.classList.contains('pop')) return; // 弹跳动画期间交给动画
    const r = neutral();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;

    // 边缘方向：从文字中心指向指针（决定往哪边让）
    let nx = e.clientX - cx;
    let ny = e.clientY - cy;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;

    // 到外框的最近距离，框内记 0（此时让得最多）
    const ox = Math.max(r.left - e.clientX, 0, e.clientX - r.right);
    const oy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
    const dist = Math.hypot(ox, oy);

    const push = Math.max(0, 1 - dist / DODGE_R);
    if (push < 0.004) { resetDodge(); return; }

    // 让开量按字号走，但横向受剩余空间限制——文字几乎占满屏宽，
    // 硬平移会被裁边，所以横向住在屏内，纵向和倾斜负责「看得出在躲」
    const fs = parseFloat(getComputedStyle(big).fontSize) || 96;
    const off = push * Math.min(96, Math.max(56, fs * 0.75));

    const roomL = Math.max(0, r.left - 8);
    const roomR = Math.max(0, window.innerWidth - r.right - 8);
    const roomT = Math.max(0, r.top - 8);
    const roomB = Math.max(0, window.innerHeight - r.bottom - 8);

    const dx = clamp(-nx * off, -Math.min(roomL, 120), Math.min(roomR, 120));
    const dy = clamp(-ny * off - push * 14, -Math.min(roomT, 90), Math.min(roomB, 90));
    const rot = -nx * push * 4.5;          // 倾斜是主要的「躲」信号
    const sc = 1 - push * 0.02;

    mark('dodge');
    big.classList.add('dodging');
    bm.dx = dx;
    bm.dy = dy;
    bm.rot = rot;
    bm.sc = sc;
    applyBig();
  }

  if (big) {
    // 不按设备类型提前判断（触屏笔记本可能报 coarse），改成事件里看 pointerType
    if (window.PointerEvent) {
      document.addEventListener(
        'pointermove',
        (e) => {
          if (e.pointerType === 'touch') return; // 触屏没有悬停，跳过
          dodge(e);
        },
        { passive: true }
      );
    } else {
      // 极老的浏览器没有 Pointer Events，退回鼠标事件
      document.addEventListener('mousemove', dodge, { passive: true });
    }
    document.addEventListener('mouseleave', resetDodge);
    window.addEventListener('blur', resetDodge);
    window.addEventListener('resize', () => { neutralRect = null; });
  }

  // 弹跳动画播完就摘掉 .pop，否则这个类会一直挂着（躲人逻辑要判断它）
  let popTimer = null;
  function clearPop() {
    clearTimeout(popTimer);
    popTimer = null;
    big.classList.remove('pop');
  }
  big.addEventListener('animationend', (e) => {
    if (e.animationName === 'pop') clearPop();
  });

  /* ---------- 交互 ---------- */
  function at(e) {
    const x = Number.isFinite(e.clientX) ? e.clientX : window.innerWidth / 2;
    const y = Number.isFinite(e.clientY) ? e.clientY : window.innerHeight / 2;
    return { x, y };
  }

  let holdTimer = null;
  let lastPointer = 'mouse';
  let holdPos = { x: 0, y: 0 }; // 按住期间指针的实时位置
  function stopHold() {
    if (holdTimer) { clearInterval(holdTimer); holdTimer = null; }
  }

  // 按住后手指/鼠标滑到哪，后续的 Ciallo 就从哪冒出来
  document.addEventListener(
    'pointermove',
    (e) => {
      holdPos.x = e.clientX;
      holdPos.y = e.clientY;
    },
    { passive: true }
  );

  document.addEventListener('pointerdown', (e) => {
    lastPointer = e.pointerType || 'mouse';
    // 底部开关和声音按钮不飘，其余任何位置都飘
    if (e.target.closest('#sound') || e.target.closest('.seg')) return;
    if (e.button && e.button !== 0) return;

    const { x, y } = at(e);
    holdPos = { x, y };
    spawn(x, y);
    Sound.play();
    welcomeEgg(); // 本次会话的第一次点击，必给一个彩蛋

    if (e.target.closest('#big')) {
      big.style.fontFamily = nextFont().stack;
      big.classList.remove('pop');
      void big.offsetWidth;
      big.classList.add('pop');
      // 兜底：开了「减少动效」时动画不播，animationend 不会触发
      clearTimeout(popTimer);
      popTimer = setTimeout(clearPop, 560);
      fitBig();
      neutralRect = null;   // 字号变了，基准矩形要重量
    }

    // 只有「长按连击」模式才连发；「点击触发」按住也只飘一个
    stopHold();
    if (holdMode) {
      holdTimer = setInterval(() => {
        // 跟着指针走，不再固定在按下那一点
        spawn(holdPos.x + rand(-28, 28), holdPos.y + rand(-22, 22));
        Sound.play();
        registerHit(true); // 长按也参与彩蛋，命中率减半
      }, 110);
    } else {
      registerHit();
    }
  });

  ['pointerup', 'pointercancel', 'pointerleave', 'blur'].forEach((ev) =>
    document.addEventListener(ev, stopHold)
  );

  // 触屏长按连发时不要弹出系统菜单
  document.addEventListener('contextmenu', (e) => {
    if (lastPointer === 'touch') e.preventDefault();
  });

  // 键盘：空格 / 回车 = 在随机位置飘一个
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' && e.code !== 'Enter') return;
    if (e.target.tagName === 'BUTTON') return;
    e.preventDefault();
    spawn(rand(80, window.innerWidth - 80), rand(120, window.innerHeight - 120));
    Sound.play();
    registerHit(e.repeat); // 按住空格自动重复时按「长按」算，命中率不打满
  });

  /* =========================================================
     彩蛋：连击到门槛后「低概率」触发，永不提示
     调参只改这张表：min=连击门槛，chance=每次点击命中率，
     pity=连续未命中多少次后必中（越稀有保底越久）
     没有次数上限，节奏只由 EGG_GAP 冷却控制
     判定顺序：从最稀有的一档往常见一档依次掷，命中即止
     ========================================================= */
  const EGGS = [
    { id: 'stars', min: 8, chance: 0.1, pity: 6 },
    { id: 'storm', min: 16, chance: 0.07, pity: 10 },
    { id: 'fonts', min: 26, chance: 0.05, pity: 16 },
    { id: 'reverse', min: 36, chance: 0.035, pity: 18 },
    { id: 'flood', min: 50, chance: 0.025, pity: 24 }
  ];
  const EGG_GAP = 1800;      // 掷骰窗口：每 1.8 秒只能掷一次（中不中都算），也是彩蛋之间的最小间隔
  const COMBO_WINDOW = 1200; // 两次点击间隔小于这个值才算连上（1 秒一下也算）
  const COMBO_KEEP = 3000;   // 停这么久才清零
  const HOLD_FACTOR = 0.7;   // 长按连击也算，命中率略低于手点

  const eggState = {};   // id -> { misses, fired }
  let combo = 0;
  let lastHitAt = 0;
  let comboResetTimer = null;
  let lastRollAt = -1e9; // 上次掷骰的时间（失败也计入，避免 110ms 就重掷一次）
  let welcomed = false;  // 本次会话的第一次点击：必给一个彩蛋

  /* 连击：手点间隔 < 800ms 才算连上；长按模式每飘一个就算一次
     （长按的 setInterval 会因布局开销漂移到 200ms 以上，用时间判定会把 combo 反复打回 1） */
  function registerHit(fromHold = false) {
    const now = performance.now();
    combo = (fromHold || now - lastHitAt < COMBO_WINDOW) ? combo + 1 : 1;
    lastHitAt = now;
    clearTimeout(comboResetTimer);
    comboResetTimer = setTimeout(() => { combo = 0; }, COMBO_KEEP);

    maybeEgg(now, fromHold);
  }

  /* 从最稀有到最常见逐档掷骰，命中即止；落空就轮到下一档 */
  function maybeEgg(now, fromHold) {
    if (now - lastRollAt < EGG_GAP) return;
    lastRollAt = now;
    for (let i = EGGS.length - 1; i >= 0; i--) {
      const egg = EGGS[i];
      const st = eggState[egg.id] || (eggState[egg.id] = { misses: 0, fired: 0 });
      if (combo < egg.min) continue;

      st.misses += 1;
      const chance = egg.chance * (fromHold ? HOLD_FACTOR : 1);
      if (st.misses < egg.pity && Math.random() >= chance) continue;

      st.misses = 0;
      st.fired += 1;
      fireEgg(egg.id);
      return;
    }
  }

  function fireEgg(id) {
    const run = EGG_RUN[id];
    if (!run) return;
    mark(id);
    run();
  }

  /* 本次会话的第一次点击：必定给一个彩蛋，让人第一次就知道这里藏着东西
     加权随机——稀有的依然稀有，不会第一下就把「满屏」用掉 */
  function welcomeEgg() {
    if (welcomed) return;
    welcomed = true;
    const pool = [['stars', 45], ['storm', 30], ['fonts', 15], ['reverse', 8], ['flood', 2]];
    let r = Math.random() * pool.reduce((a, p) => a + p[1], 0);
    let id = pool[0][0];
    for (const [key, weight] of pool) {
      if ((r -= weight) <= 0) { id = key; break; }
    }
    const st = eggState[id] || (eggState[id] = { misses: 0, fired: 0 });
    st.fired += 1;
    mark('welcome');
    lastRollAt = performance.now();
    fireEgg(id);
  }

  /* 彩蛋 1：星星雨（数量按屏幕面积走；大小分三档，大的少、小的多） */
  function eggStars() {
    Sound.egg('high');
    const n = Math.round(Math.min(130, Math.max(30, (innerWidth * innerHeight) / 16000)));
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      s.className = 'star';
      s.textContent = pick(['★', '✦', '✧', '☆', '⋆']);
      s.style.left = rand(0, 100).toFixed(2) + '%';
      s.style.color = pick(COLORS);

      // 六成小星、三成中星、一成大星，撒下来才有层次
      const r = Math.random();
      const size = r < 0.6 ? rand(8, 17) : r < 0.9 ? rand(17, 30) : rand(30, 52);
      s.style.fontSize = size.toFixed(0) + 'px';

      s.style.animationDelay = rand(0, 0.9).toFixed(2) + 's';
      s.style.animationDuration = rand(1.5, 2.6).toFixed(2) + 's';
      s.style.setProperty('--drift', rand(-70, 70).toFixed(0) + 'px');

      stage.appendChild(s);
      setTimeout(() => s.remove(), 4200);
    }

    // 星星里也掺一批 Ciallo，不然光有星星没主角
    for (let i = 0; i < 14; i++) {
      setTimeout(() => {
        spawn(rand(70, window.innerWidth - 70), rand(window.innerHeight * 0.25, window.innerHeight * 0.9), {
          dur: rand(1.8, 2.4),
          count: false
        });
      }, i * 55);
    }
  }

  /* 彩蛋 2：Ciallo 暴雨 */
  function eggStorm() {
    Sound.egg('high');
    let i = 0;
    const timer = setInterval(() => {
      spawn(rand(60, window.innerWidth - 60), rand(window.innerHeight * 0.35, window.innerHeight * 0.9), {
        count: false
      });
      if (++i >= 26) clearInterval(timer);
    }, 55);
  }

  /* 彩蛋 3：字体巡游（17 款各亮相两次） */
  function eggFonts() {
    Sound.egg();
    const rounds = FONTS.concat(FONTS); // 34 个
    rounds.forEach((f, i) => {
      setTimeout(() => {
        spawn(rand(80, window.innerWidth - 80), rand(window.innerHeight * 0.25, window.innerHeight * 0.88), {
          font: f,
          dur: 1.8,
          count: false
        });
      }, i * 40);
    });
  }

  /* 彩蛋 4：倒流（字往下掉，声音变低沉） */
  function eggReverse() {
    Sound.egg('low');
    for (let i = 0; i < 20; i++) {
      setTimeout(() => {
        spawn(rand(80, window.innerWidth - 80), rand(window.innerHeight * 0.1, window.innerHeight * 0.4), {
          dir: 'down',
          dur: rand(1.8, 2.4),
          count: false
        });
      }, i * 60);
    }
  }

  /* 彩蛋 5：满屏（小字号才铺得开） */
  function eggFlood() {
    Sound.egg();
    for (let i = 0; i < 66; i++) {
      setTimeout(() => {
        spawn(rand(50, window.innerWidth - 50), rand(50, window.innerHeight - 50), {
          dur: 1.5,
          sizeScale: 0.45,
          count: false
        });
      }, i * 16);
    }
  }

  const EGG_RUN = {
    stars: eggStars,
    storm: eggStorm,
    fonts: eggFonts,
    reverse: eggReverse,
    flood: eggFlood
  };

  /* =========================================================
     彩蛋合集：连击彩蛋之外的那些
     全部自己触发、零提示；右上角连点 7 下可以看收集进度
     ========================================================= */
  const found = new Set();
  const EGG_LIST = [
    { id: 'welcome', name: '初见', hint: '第一次点屏幕' },
    { id: 'stars', name: '星星雨', hint: '连击 8 下后随机' },
    { id: 'storm', name: 'Ciallo 暴雨', hint: '连击 16 下后随机' },
    { id: 'fonts', name: '字体巡游', hint: '连击 26 下后随机' },
    { id: 'reverse', name: '倒流', hint: '连击 36 下后随机' },
    { id: 'flood', name: '满屏', hint: '连击 50 下后随机' },
    { id: 'dodge', name: '它躲开了', hint: '把鼠标移向大字' },
    { id: 'burst', name: '双击炸字', hint: '同一处快速点两下' },
    { id: 'konami', name: 'Konami', hint: '↑↑↓↓←→←→BA' },
    { id: 'type', name: '手打 ciallo', hint: '键盘依次敲 c i a l l o' },
    { id: 'drag', name: '拖走它', hint: '按住大字拖动' },
    { id: 'push', name: '方向键', hint: '按方向键推它' },
    { id: 'sneeze', name: '打个喷嚏', hint: '纯随机（约 1/200）' },
    { id: 'sleep', name: '睡着了', hint: '切走标签页 30 秒' },
    { id: 'breathe', name: '呼吸', hint: '静置 60 秒不动' },
    { id: 'reset', name: '归零', hint: '连点计数 3 下' },
    { id: 'shake', name: '摇一摇', hint: '晃动手机' },
    { id: 'tilt', name: '跟着歪', hint: '手机左右倾斜' },
    { id: 'mile', name: '里程牌', hint: '第 100 / 500 / 1000 次' },
    { id: 'rain', name: '下雨模式', hint: '链接后面加 ?rain' }
  ]; function mark(id) { found.add(id); }

  /* =========================================================
     大字的行为层：所有会动它的东西都写进这套状态，再由 applyBig 统一落地
     （躲人 / 拖动 / 方向键 / 睡觉，各写各的 transform 会互相覆盖）
     ========================================================= */
  const bm = { dx: 0, dy: 0, rot: 0, sc: 1 }; // 躲人
  const dm = { x: 0, y: 0 };                  // 拖动
  const pm = { x: 0, y: 0 };                  // 方向键推
  let sleepSc = 1;                            // 睡着时缩一点
  let tiltRot = 0;                            // 手机倾斜

  function applyBig() {
    const dx = bm.dx + dm.x + pm.x;
    const dy = bm.dy + dm.y + pm.y;
    const rot = bm.rot + tiltRot;
    const sc = bm.sc * sleepSc;
    big.style.transform =
      'translate(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px)' +
      ' rotate(' + rot.toFixed(2) + 'deg)' +
      ' scale(' + sc.toFixed(3) + ')';
  }

  /* ---------- ⑦ 拖走它：按住大字拖，松手弹回 ---------- */
  let dragFrom = null;
  let dragging = false;

  big.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    dragFrom = { x: e.clientX, y: e.clientY };
    dragging = false;
  });

  document.addEventListener(
    'pointermove',
    (e) => {
      if (!dragFrom) return;
      const dx = e.clientX - dragFrom.x;
      const dy = e.clientY - dragFrom.y;
      if (!dragging && Math.hypot(dx, dy) > 6) {
        // 超过 6px 才算拖，否则算点击
        dragging = true;
        mark('drag');
        big.classList.add('dragging');
      }
      if (!dragging) return;
      dm.x = clamp(dx, -viewportLimit().x, viewportLimit().x);
      dm.y = clamp(dy, -viewportLimit().y, viewportLimit().y);
      applyBig();
    },
    { passive: true }
  );

  function endDrag() {
    if (!dragFrom) return;
    dragFrom = null;
    if (!dragging) return;
    dragging = false;
    big.classList.remove('dragging');
    dm.x = 0;
    dm.y = 0;
    applyBig(); // 松手靠 .18s 弹性过渡弹回去
  }
  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', endDrag);

  /* ---------- ⑧ 方向键推它 ---------- */
  const pushStep = 14;
  document.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'ArrowUp' && k !== 'ArrowDown') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    if (k === 'ArrowLeft') pm.x -= pushStep;
    if (k === 'ArrowRight') pm.x += pushStep;
    if (k === 'ArrowUp') pm.y -= pushStep;
    if (k === 'ArrowDown') pm.y += pushStep;
    const lim = viewportLimit();
    pm.x = clamp(pm.x, -lim.x, lim.x);
    pm.y = clamp(pm.y, -lim.y, lim.y);
    mark('push');
    applyBig();
  });

  // 字能被推走多远（留 8px 别贴边）
  function viewportLimit() {
    const r = neutral();
    return {
      x: Math.max(0, Math.min(r.left - 8, window.innerWidth - r.right - 8)),
      y: Math.max(0, Math.min(r.top - 8, window.innerHeight - r.bottom - 8))
    };
  }

  /* ---------- ⑨ 打喷嚏：约 1/200 ---------- */
  const SYS_FONT = { name: 'system', stack: "'Yu Gothic','Microsoft YaHei',sans-serif" };
  let sneezing = false;

  function sneeze() {
    if (sneezing) return;
    sneezing = true;
    mark('sneeze');
    big.classList.remove('sneeze');
    void big.offsetWidth;
    big.classList.add('sneeze');
    setTimeout(() => {
      big.classList.remove('sneeze');
      sneezing = false;
    }, 760);

    // 已经飘着的字被吹散
    const alive = Array.prototype.slice.call(stage.querySelectorAll('.float'), 0, 30);
    alive.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      el.style.position = 'fixed';
      el.style.left = r.left + 'px';
      el.style.top = r.top + 'px';
      el.style.animation = 'blowAway 0.9s cubic-bezier(0.3, 0, 0.8, 0.4) ' + (i * 0.02).toFixed(2) + 's forwards';
      setTimeout(() => el.remove(), 1600);
    });

    spawn(rand(window.innerWidth * 0.35, window.innerWidth * 0.65), window.innerHeight * 0.42, {
      text: '哈啾！',
      font: SYS_FONT,
      dur: 1.5,
      count: false,
      sizeScale: 1.9
    });
    if (navigator.vibrate) navigator.vibrate(50);
  }

  /* ---------- ⑩ 睡着了：切走 30 秒再回来 ---------- */
  let hiddenAt = 0;
  let asleep = false;

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = performance.now();
      return;
    }
    if (hiddenAt && performance.now() - hiddenAt > 30000) sleepNow();
    hiddenAt = 0;
  });

  function sleepNow() {
    if (asleep) return;
    asleep = true;
    mark('sleep');
    document.body.classList.add('asleep');
    sleepSc = 0.92;
    applyBig();
    // 飘两个 z
    [0, 1].forEach((i) => {
      setTimeout(() => {
        spawn(window.innerWidth / 2 + 120 + i * 40, window.innerHeight / 2 - 40, {
          text: 'z',
          dur: 2.6,
          sizeScale: 1.2,
          count: false
        });
      }, i * 420);
    });
  }

  function wakeUp() {
    if (!asleep) return;
    asleep = false;
    document.body.classList.remove('asleep');
    sleepSc = 1;
    applyBig();
  }

  /* ---------- ⑪ 呼吸：长时间不动 ---------- */
  let lastActive = performance.now();
  function touchActive() {
    lastActive = performance.now();
    // 一动就停下呼吸，别跟躲人抢 transform
    if (big.classList.contains('breathing')) big.classList.remove('breathing');
  }

  ['pointermove', 'pointerdown', 'keydown', 'wheel'].forEach((ev) =>
    document.addEventListener(ev, touchActive, { passive: true })
  );

  setInterval(() => {
    if (document.hidden) return;
    const idle = performance.now() - lastActive > 60000;
    const on = idle && !asleep && !dragging && !sneezing;
    if (on && !big.classList.contains('breathing')) mark('breathe');
    big.classList.toggle('breathing', on);
  }, 4000);

  /* ---------- ⑫ 三击计数器归零 ---------- */
  const countPill = countEl.closest('.pill');
  let resetTaps = 0;
  let resetTimer = 0;

  if (countPill) {
    countPill.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); // 别顺手飘一个
      resetTaps += 1;
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => { resetTaps = 0; }, 700);
      if (resetTaps < 3) return;
      resetTaps = 0;
      count = 0;
      countEl.textContent = '0';
      saveCount();
      countEl.classList.remove('bump');
      void countEl.offsetWidth;
      countEl.classList.add('bump');
      setTimeout(() => countEl.classList.remove('bump'), 700);
      mark('reset');
    });
  }

  /* ---------- ⑬ 手机倾斜：字跟着歪 ---------- */
  let lastTilt = 0;
  window.addEventListener('deviceorientation', (e) => {
    if (e.gamma === null || e.gamma === undefined) return;
    const r = clamp(e.gamma, -30, 30) * 0.11;
    if (Math.abs(r - lastTilt) < 0.1) return;
    lastTilt = r;
    tiltRot = r;
    mark('tilt');
    applyBig();
  });

  /* ---------- ⑭ 下雨模式：?rain ---------- */
  if (/[?&]rain(=|&|$)/.test(location.search)) {
    mark('rain');
    document.body.classList.add('raining');
    setInterval(() => {
      if (document.hidden) return;
      spawn(rand(40, window.innerWidth - 40), -30, {
        dir: 'down',
        dur: rand(2.4, 3.8),
        count: false
      });
    }, 260);
  }

  /* ---------- ① 里程牌：第 100 / 500 / 1000 / 5000 次 ---------- */
  const MILES = [100, 500, 1000, 5000];
  function onCount(n) {
    if (MILES.indexOf(n) === -1) return;
    mark('mile');
    const el = document.createElement('div');
    el.className = 'mile';
    el.textContent = n.toLocaleString('en-US') + ' 次了';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2400);
  }

  /* ---------- ② 双击炸字 ---------- */
  let tapAt = 0;
  let tapX = 0;
  let tapY = 0;

  function burst(x, y) {
    mark('burst');
    const el = document.createElement('span');
    el.className = 'burst';
    el.textContent = TEXT;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.fontFamily = nextFont().stack;
    el.style.color = pick(COLORS);
    el.style.fontSize = Math.round(Math.min(window.innerWidth * 0.15, 140)) + 'px';
    stage.appendChild(el);
    setTimeout(() => el.remove(), 1100);

    // 碎成八块往四周散
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      spawn(x + Math.cos(a) * 46, y + Math.sin(a) * 34, {
        count: false,
        sizeScale: 0.55,
        dur: 1.2
      });
    }
    Sound.play();
  }

  document.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    if (e.target.closest('#sound') || e.target.closest('.seg')) return;
    const now = performance.now();
    const near = Math.hypot(e.clientX - tapX, e.clientY - tapY) < 46;
    if (now - tapAt < 330 && near) {
      tapAt = 0;          // 一次性，避免三连击里重复触发
      burst(e.clientX, e.clientY);
    } else {
      tapAt = now;
      tapX = e.clientX;
      tapY = e.clientY;
    }
    if (Math.random() < 0.005) sneeze(); // 约 1/200，纯随机
  });

  /* ---------- ③ Konami 码 ---------- */
  const KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
  let konamiAt = 0;

  let bctx = null;
  function arpeggio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    bctx = bctx || new AC();
    if (bctx.state === 'suspended') bctx.resume();
    const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
    const t = bctx.currentTime;
    notes.forEach((f, i) => {
      const osc = bctx.createOscillator();
      const g = bctx.createGain();
      const t0 = t + i * 0.07;
      osc.type = 'square';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.1, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);
      osc.connect(g).connect(bctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.14);
    });
  }

  function konami() {
    mark('konami');
    arpeggio();
    let i = 0;
    const timer = setInterval(() => {
      spawn(rand(60, window.innerWidth - 60), rand(window.innerHeight * 0.25, window.innerHeight * 0.9), { count: false });
      if (++i >= 26) clearInterval(timer);
    }, 60);
  }

  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === KONAMI[konamiAt]) {
      konamiAt += 1;
      if (konamiAt === KONAMI.length) { konamiAt = 0; konami(); }
    } else {
      konamiAt = k === KONAMI[0] ? 1 : 0;
    }
  });

  /* ---------- ④ 手打 ciallo ---------- */
  let typed = '';
  function spawnLetter(ch) {
    spawn(rand(140, window.innerWidth - 140), rand(window.innerHeight * 0.28, window.innerHeight * 0.72), {
      text: ch,
      sizeScale: 1.7,
      dur: 1.8
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key.length !== 1) return;
    const k = e.key.toLowerCase();
    if (!/^[a-z]$/.test(k)) return;
    const next = typed + k;
    if ('ciallo'.indexOf(next) === 0) {
      typed = next;
      spawnLetter(k);
      if (typed === 'ciallo') {
        typed = '';
        mark('type');
        Sound.play();
      }
    } else {
      typed = k === 'c' ? 'c' : '';
      if (typed) spawnLetter(k);
    }
  });

  /* ---------- ⑤ 摇一摇：让已经飘着的字全部掉下去 ---------- */
  let lastAcc = { x: 0, y: 0, z: 0 };
  let shookAt = 0;

  function shake() {
    mark('shake');
    const alive = Array.prototype.slice.call(stage.querySelectorAll('.float'), 0, 40);
    alive.forEach((el, i) => {
      // 先把当前视觉位置钉死，再换成「掉落」动画，避免跳回原点
      const r = el.getBoundingClientRect();
      el.style.position = 'fixed';
      el.style.left = r.left + 'px';
      el.style.top = r.top + 'px';
      el.style.animation = 'fallDown 1.15s cubic-bezier(0.5, 0, 0.9, 0.55) ' + (i * 0.025).toFixed(2) + 's forwards';
      setTimeout(() => el.remove(), 2200);
    });
    if (navigator.vibrate) navigator.vibrate(60);
  }

  window.addEventListener('devicemotion', (e) => {
    const a = e.accelerationIncludingGravity;
    if (!a) return;
    const x = a.x || 0;
    const y = a.y || 0;
    const z = a.z || 0;
    const d = Math.abs(x - lastAcc.x) + Math.abs(y - lastAcc.y) + Math.abs(z - lastAcc.z);
    lastAcc = { x, y, z };
    const now = performance.now();
    if (d > 24 && now - shookAt > 1500) {
      shookAt = now;
      shake();
    }
  }, { passive: true });

  /* ---------- ⑥ 元彩蛋：右上角连点 7 下看收集进度 ---------- */
  let cornerTaps = 0;
  let cornerTimer = 0;

  function closePanel() {
    const p = document.getElementById('egg-list');
    if (p) p.remove();
    document.removeEventListener('keydown', onPanelKey);
  }

  function onPanelKey(e) {
    if (e.key === 'Escape') closePanel();
  }

  function eggPanel() {
    const old = document.getElementById('egg-list');
    if (old) { closePanel(); return; }   // 再点一次右上角也能收起来

    const panel = document.createElement('div');
    panel.id = 'egg-list';
    const got = EGG_LIST.filter((x) => found.has(x.id)).length;
    panel.innerHTML =
      '<button class="x" type="button" aria-label="关闭">×</button>' +
      '<b>彩蛋 ' + got + ' / ' + EGG_LIST.length + '</b>' +
      '<ul>' + EGG_LIST.map((x) =>
        '<li class="' + (found.has(x.id) ? 'on' : '') + '">' +
        '<span class="n">' + x.name + '</span>' +
        '<span class="h">' + x.hint + '</span>' +
        '</li>'
      ).join('') + '</ul>' +
      '<small>点右上角 × 或按 Esc 关闭 · 右上角连点 7 下再次打开</small>';
    document.body.appendChild(panel);

    // 别让点面板本身又飘一个 Ciallo
    panel.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    panel.querySelector('.x').addEventListener('pointerdown', (ev) => ev.stopPropagation());
    panel.querySelector('.x').addEventListener('click', (ev) => {
      ev.stopPropagation();
      closePanel();
    });

    // 只挂 Esc；点面板外面不再关闭（点快了容易误触）
    document.addEventListener('keydown', onPanelKey);
  }

  document.addEventListener('pointerdown', (e) => {
    if (e.clientX < window.innerWidth - 100 || e.clientY > 100) return;
    cornerTaps += 1;
    clearTimeout(cornerTimer);
    cornerTimer = setTimeout(() => { cornerTaps = 0; }, 1200);
    if (cornerTaps >= 7) {
      cornerTaps = 0;
      eggPanel();
    }
  });

  /* ---------- 视口变化：改窗口、转屏、手机地址栏收起都要重排 ---------- */
  let vpTimer = null;
  function onViewportChange() {
    clearTimeout(vpTimer);
    vpTimer = setTimeout(() => {
      fitBig();
      stage.querySelectorAll('.float').forEach(place);
    }, 120);
  }
  window.addEventListener('resize', onViewportChange);
  window.addEventListener('orientationchange', onViewportChange);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onViewportChange);

  /* ---------- 锁死缩放（配合 viewport meta 与 touch-action: none） ---------- */
  // iOS Safari 的双指缩放
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) =>
    document.addEventListener(ev, (e) => e.preventDefault(), { passive: false })
  );
  // 桌面：Ctrl / ⌘ + 滚轮缩放
  document.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    },
    { passive: false }
  );
  // 双击放大（部分浏览器）
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

  /* ---------- 启动 ---------- */
  // 预加载字体：字体就绪后大号字重新适配，已飘出去的字也重新夹一次位置
  const fontsReady =
    document.fonts && document.fonts.load
      ? Promise.allSettled(FONTS.map((f) => document.fonts.load(`40px '${f.name}'`, TEXT)))
      : Promise.resolve();

  fontsReady.then(() => {
    fitBig();
    stage.querySelectorAll('.float').forEach(place);
    document.body.dataset.ready = '1';
  });

  fitBig();

  Sound.loadClips().then((n) => {
    if (n) soundBtn.querySelector('span').textContent = Sound.label();
  });

  // ?spam=20 ：一进页面就飘 20 个（分享/截图用），等字体就绪再开始
  const spam = parseInt(new URLSearchParams(location.search).get('spam') || '0', 10);
  if (spam > 0) {
    fontsReady.then(() => {
      let i = 0;
      const timer = setInterval(() => {
        spawn(rand(60, window.innerWidth - 60), rand(100, window.innerHeight - 100));
        if (++i >= Math.min(spam, 200)) clearInterval(timer);
      }, 120);
    });
  }

  // 方便在控制台里玩：Ciallo.spawn(300, 200)
  // 方便在控制台里玩 / 调试：Ciallo.spawn(300,200) · Ciallo.egg('flood') · Ciallo.stats()
  window.Ciallo = {
    spawn,
    TEXT,
    FONTS,
    egg: (id) => fireEgg(id),
    stats: () => ({ combo, eggs: eggState, eggsConfig: EGGS })
  };
})();
