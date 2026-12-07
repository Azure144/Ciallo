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
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  const stage = $('#stage');
  const big = $('#big');
  const countEl = $('#count');
  const fontEl = $('#fontname');
  const soundBtn = $('#sound');

  /* ---------- 计数（本机） ---------- */
  const KEY = 'ciallo.count';
  let count = 0;
  try { count = parseInt(localStorage.getItem(KEY) || '0', 10) || 0; } catch { count = 0; }
  countEl.textContent = count;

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
    const up = Math.max(0, Math.min(g.up, cy - extY));

    el.style.setProperty('--dx', rand(dxMin, dxMax).toFixed(0) + 'px');
    el.style.setProperty('--dy', (-up).toFixed(0) + 'px');
    el.style.setProperty('--s', s.toFixed(2));
  }

  function spawn(x, y) {
    const el = document.createElement('span');
    el.className = 'float';
    el.textContent = TEXT;
    el.setAttribute('aria-hidden', 'true');

    const f = nextFont();
    el.style.fontFamily = f.stack;
    el.style.color = pick(COLORS);

    const rot = rand(-20, 20) * (Math.PI / 180);
    // 飘字大小随屏幕走：手机略小、超宽屏略大
    const scale = Math.min(1.5, Math.max(0.82, window.innerWidth / 1280));
    el._geo = { x, y, rot, s: rand(1, 1.5), up: rand(150, 320), size: rand(16, 46) * scale };
    el.style.fontSize = el._geo.size.toFixed(1) + 'px';
    el.style.setProperty('--r', ((rot * 180) / Math.PI).toFixed(1) + 'deg');
    el.style.setProperty('--dur', rand(1.6, 2.6).toFixed(2) + 's');

    stage.appendChild(el);
    place(el);

    el.addEventListener('animationend', () => el.remove());
    setTimeout(() => el.remove(), 4000); // 兜底清理

    fontEl.textContent = f.name;
    count += 1;
    countEl.textContent = count;
    try { localStorage.setItem(KEY, String(count)); } catch { /* 隐私模式忽略 */ }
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

    /* 自己的音频：assets/audio/ 下的文件（随机一条，最多同时 3 条） */
    const playing = [];
    let lastClip = null;
    function clip() {
      for (let i = playing.length - 1; i >= 0; i--) {
        if (playing[i].paused || playing[i].ended) playing.splice(i, 1);
      }
      const idle = clips.filter((a) => !playing.includes(a) && a !== lastClip);
      const a = pick(idle.length ? idle : clips);
      while (playing.length >= 3) {
        const old = playing.shift();
        try { old.pause(); old.currentTime = 0; } catch { /* ignore */ }
      }
      try {
        a.currentTime = 0;
        a.play().catch(() => {});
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

    return { play, cycle, label, loadClips };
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

  /* ---------- 交互 ---------- */
  function at(e) {
    return { x: e.clientX || window.innerWidth / 2, y: e.clientY || window.innerHeight / 2 };
  }

  let holdTimer = null;
  let lastPointer = 'mouse';
  function stopHold() {
    if (holdTimer) { clearInterval(holdTimer); holdTimer = null; }
  }

  document.addEventListener('pointerdown', (e) => {
    lastPointer = e.pointerType || 'mouse';
    // 底部开关和声音按钮不飘，其余任何位置都飘
    if (e.target.closest('#sound') || e.target.closest('.seg')) return;
    if (e.button && e.button !== 0) return;

    const { x, y } = at(e);
    spawn(x, y);
    Sound.play();

    if (e.target.closest('#big')) {
      big.style.fontFamily = nextFont().stack;
      big.classList.remove('pop');
      void big.offsetWidth;
      big.classList.add('pop');
      fitBig();
    }

    // 只有「长按连击」模式才连发；「点击触发」按住也只飘一个
    stopHold();
    if (holdMode) {
      holdTimer = setInterval(() => {
        spawn(x + rand(-60, 60), y + rand(-40, 40));
        Sound.play();
      }, 110);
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
  window.Ciallo = { spawn, TEXT, FONTS };
})();
