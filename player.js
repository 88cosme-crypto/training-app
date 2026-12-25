// 運動中のタイマー・音・お手本動画の繰り返し
window.Play = (() => {
  const box = document.querySelector('#play'), root = box.firstElementChild;
  const speed = Math.min(60, Math.max(1, Number(new URLSearchParams(location.search).get('speed')) || 1)); // 動作確認用の早送り
  let S = null, ctx = null, lock = null, timer = 0;

  /* ---- 音 ---- */
  function unlock() { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); } catch (e) { ctx = null; } }
  function beep(f = 880, len = .15, at = 0) {
    if (!S || !S.sound || !ctx) return;
    try { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.frequency.value = f; g.gain.setValueAtTime(.4, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len); } catch (e) {}
  }
  async function awake(on) {
    try { if (!on) { await lock?.release(); lock = null; } else if (navigator.wakeLock && !document.hidden && (!lock || lock.released)) { const l = await navigator.wakeLock.request('screen'); if (S) lock = l; else l.release(); } } catch (e) {}
  }

  /* ---- お手本動画。読み込めないときは文章だけで進められる ---- */
  let yt = null, ytReady = false, ytFail = false, clip = null, apiWait = null;
  function api() {
    if (window.YT?.Player) return Promise.resolve();
    return apiWait = apiWait || new Promise((ok, ng) => {
      window.onYouTubeIframeAPIReady = ok;
      const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => { apiWait = null; s.remove(); ng(); }; document.head.append(s); setTimeout(() => { if (!window.YT?.Player) { apiWait = null; s.remove(); } ng(); }, 12000);
    });
  }
  function showClip(id, range) {
    const same = clip && clip.id === id && clip.a === range[0];
    clip = { id, a: range[0], b: range[1] };
    if (yt && ytReady) { if (!same) { fail(false); yt.loadVideoById({ videoId: id, startSeconds: clip.a }); } else if (!S.paused) yt.playVideo(); return; }
    if (yt || ytFail === 'api') return;
    yt = 'wait';
    const mine = S;
    api().then(() => {
      if (S !== mine) return;
      yt = new YT.Player(root.querySelector('#yt'), {
        host: 'https://www.youtube-nocookie.com', videoId: clip.id, width: '100%', height: '100%',
        playerVars: { autoplay: 1, mute: 1, playsinline: 1, controls: 1, rel: 0, start: clip.a, origin: location.origin },
        events: {
          onReady: e => { if (S !== mine) return; ytReady = true; e.target.mute(); e.target.loadVideoById({ videoId: clip.id, startSeconds: clip.a }); if (S.paused) e.target.pauseVideo(); },
          onStateChange: e => { if (S === mine && e.data === 1) { S.waitFrom = 0; if (!S.videoBad) root.querySelector('#vfail').hidden = true; } if (S === mine && e.data === 0) { e.target.seekTo(clip.a, true); e.target.playVideo(); } },
          onError: () => S === mine && fail(true),
        },
      });
    }).catch(() => { if (S === mine) { yt = null; ytFail = 'api'; fail(true); } });
  }
  function fail(on) { const v = root.querySelector('#vid'), f = root.querySelector('#vfail'); if (!v) return; S.videoBad = on; v.hidden = on; f.hidden = !on; }
  // 8秒たっても動かなければ、動画の下に文章も出す（省電力などで、動画を押せば動く場合があるため動画は残す）
  function watch() { if (S.waitFrom && !S.paused && S.steps[S.i].id && Date.now() - S.waitFrom > 8000) root.querySelector('#vfail').hidden = false; }
  function loop() { if (yt && ytReady && clip && !S.paused) { const t = yt.getCurrentTime?.() || 0; if (t >= clip.b || t < clip.a - 3) yt.seekTo(clip.a, true); } }
  function killVideo() { try { yt?.destroy?.(); } catch (e) {} yt = null; ytReady = false; ytFail = false; clip = null; }

  /* ---- 進行 ---- */
  function start(opt) { // {steps, i, title, sound, wall, onStep, onEnd, onQuit}
    unlock(); S = { ...opt, i: opt.i || 0, paused: false, waitFrom: 0 };
    root.innerHTML = `<div class="two" style="align-items:center"><div class="sub" id="pos"></div><button class="small" id="quit" style="flex:none">中断する</button></div>
      <div class="bar"><i id="bar"></i></div><h1 id="name" style="margin:10px 0"></h1>
      <div id="vid" class="video"><div id="yt"></div></div><div id="vfail" class="alt" hidden></div><div id="text" class="alt" hidden></div>
      <div class="phase" id="phase" role="status"></div><div class="clock" id="clock" role="timer"></div>
      <div class="card" id="tip" style="margin:6px 0"></div>
      <div class="two"><button class="btn line" id="pause">一時停止</button><button class="btn line" id="next">次へ</button></div><div class="sub" id="then"></div>`;
    root.querySelector('#quit').onclick = quit; root.querySelector('#pause').onclick = () => pause(!S.paused); root.querySelector('#next').onclick = () => { if (!S.wall) return advance(false); const m = S; if (confirm('この区間を飛ばしますか？') && S === m) { S.skipped = true; advance(false); } };
    box.hidden = false; box.scrollTop = 0; document.body.style.overflow = 'hidden'; awake(true);
    enter(); if (opt.live) { S.left = opt.live.left; S.endAt = opt.live.endAt; if (opt.live.paused) { S.paused = true; q('#pause').textContent = '再開する'; } draw(); keep(); }
    clearInterval(timer); timer = setInterval(tick, 200); root.querySelector('#pause').focus({ preventScroll: true });
  }
  const q = s => root.querySelector(s);
  const keep = () => S?.onKeep?.({ i: S.i, left: S.left, endAt: S.endAt, paused: S.paused, skipped: !!S.skipped });
  function enter(from) {
    const s = S.steps[S.i]; s.half = false; s.lastBeep = 0; S.left = s.sec * 1000; S.endAt = (from || Date.now()) + S.left / speed;
    const nx = S.steps[S.i + 1], ex = s.id && EX[s.id], nex = nx && (nx.id ? EX[nx.id].name : nx.name);
    box.className = 'full ' + s.kind; q('#name').textContent = ex ? ex.name : s.name; q('#bar').style.width = S.i / S.steps.length * 100 + '%';
    q('#pos').textContent = { warm: `準備運動 ${s.i + 1}／4`, cool: `ストレッチ ${s.i + 1}／4`, work: `${s.round}周目／${S.rounds}周・種目 ${s.n}／4`, rest: '休憩中', run: S.title }[s.kind];
    q('#phase').textContent = { warm: '準備運動', cool: 'ストレッチ', work: ex?.sided ? '片側ずつ・1つ目' : '運動', rest: '休憩・次の種目はこちら', run: s.name }[s.kind];
    q('#then').textContent = nx ? `次：${nx.kind === 'rest' ? `${nx.sec}秒休憩 → ${nex}` : nex}` : '次：終わり';
    const tip = q('#tip'); tip.hidden = !ex; if (ex) { tip.innerHTML = '<b>注意点</b><br>'; tip.append(ex.care + (S.weights?.[s.id] ? `（前回 ${S.weights[s.id]}kg）` : '')); }
    q('#text').hidden = !!ex;
    if (ex) { q('#vfail').textContent = '動画を再生できません。' + ex.how.join('。') + '。'; q('#vid').hidden = !!S.videoBad; q('#vfail').hidden = !S.videoBad; if (!S.waitFrom) S.waitFrom = Date.now(); showClip(ex.video, ex.clip); }
    else { q('#vid').hidden = q('#vfail').hidden = true; q('#text').innerHTML = '<b></b>'; q('#text b').textContent = s.kind === 'run' ? 'スマホを持って走れます' : s.tip; if (s.kind === 'run') q('#text').append('画面を消しても時間は進みます。画面が消えている間、音は鳴りません'); try { if (ytReady) yt.pauseVideo(); } catch (e) {} }
    if (s.kind === 'work') { beep(1320, .4); } else if (S.i) beep(660, .3);
    S.onStep?.(S.i); keep(); draw();
  }
  function draw() {
    const s = S.steps[S.i], v = Math.max(0, Math.ceil(S.left / 1000));
    q('#clock').textContent = s.sec >= 100 ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}` : v;
    if (v <= 3 && v > 0 && s.lastBeep !== v) { s.lastBeep = v; beep(880, .1); }
    if (s.kind === 'work' && EX[s.id].sided && !s.half && S.left <= s.sec * 500) { s.half = true; q('#phase').textContent = '左右を入れ替えて、2つ目'; beep(990, .15); beep(990, .15, .22); if (EX[s.id].clip2) showClip(EX[s.id].video, EX[s.id].clip2); }
  }
  function tick() {
    if (!S || S.paused) return;
    S.left = (S.endAt - Date.now()) * speed;
    if (S.left <= 0) return advance(true);
    draw(); loop(); watch();
  }
  function advance(natural) {
    const s = S.steps[S.i], over = natural && S.wall ? S.endAt : 0;
    if (natural && s.kind === 'work') S.onWork?.(s.id);
    if (++S.i >= S.steps.length) { const f = S.onEnd, sk = !!S.skipped; if (S.sound) { beep(880, .2); beep(1100, .2, .25); beep(1320, .5, .5); } close(); return f(sk); }
    if (S.paused) pause(false, true);
    enter(over); if (over) tick(); // ランニングは画面が消えていた時間も数える
  }
  function pause(on, quiet) {
    if (!S || S.paused === on) return; S.paused = on; q('#pause').textContent = on ? '再開する' : '一時停止';
    if (on) S.left = Math.max(1, (S.endAt - Date.now()) * speed); else { S.endAt = Date.now() + S.left / speed; unlock(); awake(true); }
    try { if (ytReady && !quiet && S.steps[S.i].id) on ? yt.pauseVideo() : yt.playVideo(); } catch (e) {}
    if (!on && S.waitFrom) S.waitFrom = Date.now(); keep();
  }
  function close() { clearInterval(timer); killVideo(); S = null; awake(false); box.hidden = true; root.innerHTML = ''; document.body.style.overflow = ''; }
  function quit() { const was = S.paused; pause(true); if (!confirm('中断しますか？ 続きから再開できます。')) { if (!was) pause(false); return; } const f = S.onQuit; close(); f(); }
  // 筋トレ中に画面を離れたら止める（音も動画も出せず、進み具合が分からなくなるため）
  document.addEventListener('visibilitychange', () => { if (!S) return; if (document.hidden) { if (!S.wall) pause(true); } else { try { ctx?.resume(); } catch (e) {} awake(true); tick(); } });
  box.addEventListener('pointerdown', () => { try { ctx?.resume(); } catch (e) {} });
  return { start, get on() { return !!S; } };
})();
