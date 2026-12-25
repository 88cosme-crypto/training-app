(() => {
  const KEY = 'kintore-v1', $ = s => document.querySelector(s), app = $('#app'), sheet = $('#sheet'), sh = sheet.firstElementChild;
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const fake = new URLSearchParams(location.search).get('today'); // 動作確認用に日付を指定できる
  const today = () => L.isDate(fake) ? fake : L.localToday();
  const LIVE = 'kintore-live'; // 走っている途中の状態。アプリが閉じられても戻せるように残す
  const SAFE = '痛み、めまい、胸の苦しさ、強い息切れが出たら、すぐにやめて受診してください。', DOCTOR = '持病や服薬、関節や腰の痛みがある場合は、始める前に医師に相談してください。';
  let broken = false, st = load(), tab = 'today', trialDay = 0, ym = null, shownOn = today(), back = null, sheetPlan = null;

  function load() {
    let raw = null; try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (!raw) return L.fresh();
    let s = null; try { s = L.clean(JSON.parse(raw)); } catch (e) {}
    if (!s) { broken = true; try { localStorage.setItem(KEY + '-broken', raw); } catch (e) {} } // 読めない記録も捨てずに残す
    return s || L.fresh();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); return true; } catch (e) { alert('記録を保存できませんでした。スマホの空き容量と、プライベートブラウズになっていないかを確認してください。'); return false; } }
  const S = d => st.sessions[d] = st.sessions[d] || { checks: {} };
  const parse = v => { const t = String(v).normalize('NFKC').replace(',', '.').trim(); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; };

  /* ---- 記録の更新 ---- */
  function setCheck(p, id, on, byRun) {
    const s = S(p.date); if (id === 'run') { if (on && byRun && !s.checks.run) s.byRun = true; else if (!byRun) delete s.byRun; }
    if (on) s.checks[id] = true; else delete s.checks[id];
    const all = p.type === 'run' ? !!s.checks.run : p.ex.every(x => s.checks[x]);
    if (all && !s.doneOn) { const e = L.effective(st, p.date); s.doneOn = e < today() ? e : today(); delete s.prog; }
    if (!all) delete s.doneOn;
    save();
  }

  /* ---- 部品 ---- */
  const row = (p, id, trial) => `<div class="row"><button class="open" data-ex="${id}"><img src="https://i.ytimg.com/vi/${EX[id].video}/mqdefault.jpg" alt="" loading="lazy"><span><b>${EX[id].name}</b><span class="sub">${p.work}秒 × ${p.rounds}周</span></span></button>${trial ? '' : check(p.date, id, EX[id].name)}</div>`;
  const check = (d, id, name) => `<button class="chk" role="checkbox" aria-checked="${!!L.ses(st, d).checks?.[id]}" aria-label="${name}を完了にする" data-check="${id}" data-date="${d}"><i>✓</i></button>`;
  function menuCard(p, trial) {
    const s = L.ses(st, p.date), done = !trial && L.isDone(st, p.date), moved = !trial && L.effective(st, p.date) !== p.date;
    const head = `<div class="sub">${trial ? 'お試し・記録には残りません' : `第${p.week}週・${p.aim}・今週 ${L.weekDone(st, p.date)}／6回`}</div><h1>${p.title}</h1><div class="sub">約${L.minutes(p)}分${moved ? `・${L.label(p.date)}からの振り替え` : ''}</div>`;
    if (p.type === 'run') return `<section>${head}${done ? '<div class="note"><b>完了しました。</b>おつかれさまでした。</div>' : ''}
      ${trial ? '' : `<button class="btn" data-run="${p.date}">${done ? 'もう1件、距離を入力' : '走った距離を入力'}</button>`}
      <button class="btn line" data-start="${p.date}" ${trial ? 'data-trial="1"' : ''}>30分タイマーを使う</button>
      <p class="sub">Nike Run Clubで走る場合は、終わってから距離と時間を入力してください。会話ができるくらいの速さが目安です。しばらく走っていない場合、最初の2週は早歩きとジョギングを交互にしてください。${SAFE}</p>
      ${trial ? '' : `<div class="row"><span style="flex:1">距離を入れずに完了にする</span>${check(p.date, 'run', 'ランニング')}</div>`}</section>`;
    return `<section>${head}<div style="margin-top:8px">${p.ex.map(id => row(p, id, trial)).join('')}</div>
      ${done ? '<div class="note"><b>完了しました。</b>おつかれさまでした。</div>' : ''}
      <button class="btn ${done ? 'line' : ''}" data-start="${p.date}" ${trial ? 'data-trial="1"' : ''}>${!trial && s.prog ? '続きから再開' : done ? 'もう一度やる' : trial ? '試しにやってみる' : 'はじめる'}</button>
      ${!trial && s.prog ? `<button class="btn line" data-start="${p.date}" data-reset="1">最初からやり直す</button>` : ''}<p class="sub">${SAFE}</p></section>`;
  }

  /* ---- 画面 ---- */
  function render() {
    shownOn = today(); $('#tabs').hidden = !st.ready;
    document.querySelectorAll('#tabs button').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    app.innerHTML = !st.ready ? welcome() : { today: viewToday, cal: viewCal, log: viewLog }[tab]();
  }
  const welcome = () => `${broken ? '<div class="note"><b>保存されていた記録を読めませんでした。</b><br>下の「控えから記録を戻す」で、以前の控えから戻せます。読めなかった記録も、念のため書き出せます。<button class="btn line" data-act="broken">読めなかった記録を書き出す</button></div>' : ''}<h1>毎日20分トレーニング</h1><p>12週間で、筋トレ週4日とランニング週2日を続けるアプリです。</p>
    <form id="hello" novalidate><label>開始日（月曜日）<input type="date" name="start" value="${st.start}" required></label>
    <div class="two"><label>今の体重（kg）<input name="kg" inputmode="decimal"></label><label>目標の体重（kg）<input name="goal" inputmode="decimal"></label></div><div class="err" role="alert"></div>
    <div class="card"><b>記録を消さないために</b><p class="sub">iPhoneでは、Safariの共有ボタンから「ホーム画面に追加」し、ホーム画面のアイコンから使ってください。記録はこのスマホの中だけに保存されます。先に追加してから、アイコンで開いて始めるのがおすすめです。</p></div>
    <div class="card"><b>安全のために</b><p class="sub">${SAFE}${DOCTOR}</p></div>
    <button class="btn">この内容で始める</button></form><button class="btn line" data-act="import">控えから記録を戻す</button>`;

  function viewToday() {
    const t = today(), end = L.add(st.start, 83), base = st.backupOn || st.start; let h = '';
    if (L.diff(t, base) >= 28 && (st.body.length || st.runs.length || Object.keys(st.sessions).length)) h += '<div class="note">記録の控えを、しばらく保存していません。<button class="btn line" data-act="export">控えを保存する</button></div>';
    if (t < st.start) {
      const p = L.plan(st.start, L.add(st.start, trialDay));
      return h + `<div class="note"><b>開始まであと${L.diff(st.start, t)}日</b><br>${L.label(st.start)}から始まります。それまでは、お手本の予習やお試しができます。</div>
        <div class="chips" role="group" aria-label="お試しする曜日">${[0, 1, 2, 3, 4, 5].map(i => `<button data-trialday="${i}" aria-pressed="${i === trialDay}">${L.DOW[i]}</button>`).join('')}</div><div style="margin-top:16px">${menuCard(p, true)}</div>`;
    }
    if (t > end) return h + `<h1>12週間が終わりました</h1><p>72回のうち、<b>${L.totalDone(st)}回</b>達成しました。おつかれさまでした。</p><button class="btn" data-tab="log">記録を見る</button>`;
    const m = L.missed(st, t);
    if (m) h += `<div class="note"><b>${L.label(L.effective(st, m.date))}の「${m.title}」を振り替えますか？</b><div class="two"><button class="btn" data-move="${m.date}">日を選ぶ</button><button class="btn line" data-skip="${m.date}">お休みにする</button></div></div>`;
    const list = L.menusOn(st, t);
    if (list.length > 1) h += '<div class="note">今日は2回分あります。きつければ、片方だけで大丈夫です。</div>';
    if (list.length) h += list.map(p => menuCard(p)).join('<hr style="border:0;border-top:2px solid var(--line);margin:28px 0">');
    else {
      const here = L.plan(st.start, t);
      h += here ? `<h1>今日はお休みです</h1><p>「${here.title}」は${L.label(L.effective(st, t))}に振り替えています。</p>` : '<h1>今日はお休みです</h1><p>しっかり休むのもトレーニングのうちです。</p>';
    }
    if (L.dow(t) === 6 && !st.body.some(b => b.date === t)) h += '<button class="btn line" data-act="body">体重・お腹まわりを記録する</button>';
    return h;
  }

  function viewCal() {
    const t = today(); let g = '<span></span>' + L.DOW.map(x => `<span>${x}</span>`).join('');
    for (let i = 0; i < 84; i++) {
      const d = L.add(st.start, i), p = L.plan(st.start, d); if (i % 7 === 0) g += `<span>${i / 7 + 1}</span>`;
      const extra = L.menusOn(st, d).filter(x => x.date !== d), s = p ? L.status(st, d, t) : extra.length ? 'moved' : 'none';
      const txt = p ? { done: '✓', off: '休', moved: '→' }[s] || (p.type === 'run' ? '走' : '') : extra.length ? '振' : '−';
      const word = p ? p.title + '、' + { done: '達成', off: 'お休み', moved: '振り替え済み', today: '今日', future: '予定' }[s] : extra.length ? '振り替え先' : '休みの日';
      g += `<button class="${s}${d === t ? ' now' : ''}" data-day="${d}" aria-label="${L.label(d)} ${word}">${txt}</button>`;
    }
    return `<h1>12週間の記録</h1><div class="sub">${L.totalDone(st)}回達成・${L.label(L.add(st.start, 83))}まで</div><div class="grid">${g}</div><p class="sub">✓ 達成　走 ランニング　休 お休み<br>→ 別の日に振り替えた日　振 振り替え先<br>日付を押すと、詳細と振り替えが開きます。</p>`;
  }

  function weightChart(b) {
    const v = b.slice(-24), lo = Math.min(st.target, ...v.map(x => x.kg)) - .5, hi = Math.max(st.target, ...v.map(x => x.kg)) + .5, y = k => 10 + (hi - k) / (hi - lo) * 90;
    const span = Math.max(1, L.diff(v[v.length - 1].date, v[0].date)), x = d => v.length < 2 ? 150 : 8 + L.diff(d, v[0].date) / span * 284;
    return `<svg viewBox="0 0 300 118" role="img" aria-label="体重の変化。最新は${v[v.length - 1].kg}kg"><path d="M0 ${y(st.target)}H300" stroke="#59635d" stroke-dasharray="5"/><text x="2" y="${y(st.target) - 4}" font-size="11" fill="#59635d">目標 ${st.target}kg</text><polyline fill="none" stroke="#1f6b4a" stroke-width="3" stroke-linejoin="round" points="${v.map(p => x(p.date) + ',' + y(p.kg)).join(' ')}"/>${v.map(p => `<circle cx="${x(p.date)}" cy="${y(p.kg)}" r="4" fill="#1f6b4a"/>`).join('')}</svg>`;
  }
  function viewLog() {
    ym = ym || today().slice(0, 7); const b = st.body.filter(x => x.kg), last = b[b.length - 1], w = st.body.filter(x => x.waist).pop(), m = L.month(st, ym);
    const left = last ? Math.round((last.kg - st.target) * 10) / 10 : 0, ms = [-2, -1, 0].map(i => L.addMonth(ym, i)), kms = ms.map(x => L.month(st, x).km), mx = Math.max(1, ...kms);
    return `<h1>記録</h1><div class="card"><div class="sub">体重</div>${last ? `<div class="num">${last.kg}kg</div><div class="sub">${left > 0 ? `${st.target}kgまで あと${left}kg` : `目標の${st.target}kgに届きました`}・${L.label(last.date)}</div>${weightChart(b)}` : '<p>まだ記録がありません。</p>'}
      <div class="sub">お腹まわり ${w ? `${w.waist}cm・${L.label(w.date)}` : 'まだ記録がありません'}</div><button class="btn" data-act="body">体重・お腹まわりを入力</button>
      ${st.body.length ? `<ul class="list">${st.body.slice(-5).reverse().map(x => `<li><span class="sub">${L.label(x.date)}　${x.kg ? x.kg + 'kg' : ''} ${x.waist ? x.waist + 'cm' : ''}</span><button data-delbody="${x.date}" aria-label="${L.label(x.date)}の体の記録を消す">消す</button></li>`).join('')}</ul>` : ''}</div>
      <div class="card"><div class="two" style="align-items:center"><button class="small" data-ym="-1" style="flex:none">前の月</button><b style="text-align:center">${+ym.slice(0, 4)}年${+ym.slice(5)}月</b><button class="small" data-ym="1" style="flex:none">次の月</button></div>
      <div class="sub">ランニングの合計</div><div class="num">${m.km}km</div><div class="sub">${m.count}回${m.pace ? `・平均 1kmあたり${L.pace(m.pace)}` : ''}</div>
      <svg viewBox="0 0 300 116" role="img" aria-label="月ごとの距離">${ms.map((x, i) => { const h = kms[i] / mx * 70; return `<rect x="${30 + i * 95}" y="${94 - h}" width="50" height="${Math.max(1, h)}" fill="${i === 2 ? '#1f6b4a' : '#a9b2ac'}"/><text x="${55 + i * 95}" y="${88 - h}" font-size="12" text-anchor="middle">${kms[i]}km</text><text x="${55 + i * 95}" y="110" font-size="12" text-anchor="middle" fill="#59635d">${+x.slice(5)}月</text>`; }).join('')}</svg>
      <button class="btn" data-run="">ランニングを入力</button><ul class="list">${m.runs.slice().sort((a, c) => a.date < c.date ? 1 : -1).map(r => `<li><span class="sub">${L.label(r.date)}　${r.km}km${r.sec ? '　' + L.pace(r.sec) : ''}</span><button data-delrun="${esc(r.id)}" aria-label="${L.label(r.date)} ${r.km}kmの記録を消す">消す</button></li>`).join('')}</ul></div>
      <button class="btn line" data-act="settings">設定・記録の控え</button>`;
  }

  /* ---- 重ねて開く画面 ---- */
  function open(html) { if (sheet.hidden) back = document.activeElement; sheetPlan = null; sh.innerHTML = `<button class="small" data-act="close">閉じる</button>${html}`; sheet.hidden = false; sheet.scrollTop = 0; document.body.style.overflow = 'hidden'; app.inert = $('#tabs').inert = true; sh.querySelector('button').focus({ preventScroll: true }); }
  function close() { sheet.hidden = true; sh.innerHTML = ''; app.inert = $('#tabs').inert = false; document.body.style.overflow = ''; render(); if (back?.isConnected) back.focus({ preventScroll: true }); }

  function openEx(id) {
    const e = EX[id];
    open(`<h1>${e.name}</h1><div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${e.video}?playsinline=1&rel=0" title="${e.name}のお手本動画" allow="encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
      <p class="sub">動画が出ないときは <a href="https://www.youtube.com/watch?v=${e.video}" target="_blank" rel="noopener">YouTubeで開く</a></p>
      <h2>やり方</h2><ol>${e.how.map(x => `<li>${x}</li>`).join('')}</ol><div class="note"><b>注意点</b><br>${e.care}</div>
      ${e.weight ? `<form id="wform" data-id="${id}" novalidate><label>前回の重さ（kg）・最初の目安は${e.weight}<input name="w" inputmode="decimal" value="${st.weights[id] ?? ''}"></label><div class="err" role="alert"></div><button class="btn">重さを保存</button></form>` : ''}`);
  }
  function openDay(d) {
    const t = today(), p = L.plan(st.start, d), extra = L.menusOn(st, d).filter(x => x.date !== d);
    if (!p) return extra.length ? openDay(extra[0].date) : open(`<h1>${L.label(d)}</h1><p>休みの日です。</p>`);
    const e = L.effective(st, d), s = L.status(st, d, t), can = !L.isDone(st, d) && L.targets(st, d, t).length;
    open(`<div class="sub">第${p.week}週・${L.label(d)}</div><h1>${p.title}</h1><p><b>${{ done: '達成しました', off: 'お休み', moved: '振り替え済み', today: '今日の予定', future: 'これからの予定' }[s]}</b>${e !== d ? `・${L.label(e)}に振り替え` : ''}</p>
      ${p.type === 'str' ? p.ex.map(id => e <= t ? row(p, id) : row(p, id, true)).join('') : e <= t ? `<div class="row"><span style="flex:1">ランニング</span>${check(d, 'run', 'ランニング')}</div>` : ''}
      ${e < t && s !== 'done' ? '<p class="sub">やったのにチェックを忘れた場合は、ここで付けられます。</p>' : ''}
      ${can ? `<button class="btn line" data-move="${d}">別の日に振り替える</button>` : ''}${e !== d && !L.isDone(st, d) && d >= t ? `<button class="btn line" data-unmove="${d}">元の日に戻す</button>` : ''}
      ${extra.length ? `<h2>この日への振り替え</h2>${extra.map(x => `<button class="btn line" data-day="${x.date}">${x.title}（${L.label(x.date)}の分）</button>`).join('')}` : ''}`);
    sheetPlan = d;
  }
  function openMove(d) {
    const p = L.plan(st.start, d), list = L.targets(st, d, today());
    open(`<h1>どの日に振り替えますか？</h1><p>${p.title}</p>${list.length ? list.map(x => `<button class="btn line" data-to="${x.date}" data-from="${d}">${L.label(x.date)}${x.busy ? '<br><span class="sub">1日に2回分になります</span>' : '<br><span class="sub">この日は運動の予定がありません</span>'}</button>`).join('') : '<p>今週は、振り替えられる日がもうありません。</p>'}`);
  }
  function openRun(d, note) {
    const v = d ? L.effective(st, d) : today(), date = v > today() ? today() : v;
    open(`<h1>ランニングを記録</h1>${note ? `<div class="note">${note}</div>` : ''}<form id="rform" data-plan="${d || ''}" novalidate><label>日付<input type="date" name="date" value="${date}" max="${today()}"></label><label>距離（km）<input name="km" inputmode="decimal" placeholder="例：4.6"></label>
      <div class="two"><label>時間（分）<input name="min" inputmode="numeric" placeholder="例：30"></label><label>秒<input name="sec" inputmode="numeric" placeholder="0"></label></div><p class="sub">時間は空でも保存できます。</p><div class="err" role="alert"></div><button class="btn">保存</button></form>`);
  }
  const runDone = (d, km) => open(`<h1>おつかれさまでした</h1><p>${L.label(d)}　${km}km</p><div class="card"><div class="sub">${+d.slice(5, 7)}月の合計</div><div class="num">${L.month(st, d.slice(0, 7)).km}km</div></div>${L.plan(st.start, L.monday(d)) ? `<p>この週は <b>${L.weekDone(st, d)}／6回</b> 達成</p>` : ''}<button class="btn" data-act="close">閉じる</button>`);
  const openBody = () => open(`<h1>体の記録</h1><form id="bform" novalidate><label>日付<input type="date" name="date" value="${today()}" max="${today()}"></label><label>体重（kg）<input name="kg" inputmode="decimal"></label><label>お腹まわり（cm）<input name="waist" inputmode="decimal"></label><p class="sub">片方だけでも保存できます。同じ日の記録は上書きされます。</p><div class="err" role="alert"></div><button class="btn">保存</button></form>`);
  const openSettings = () => open(`<h1>設定・記録の控え</h1><form id="sform" novalidate><label>開始日（月曜日）<input type="date" name="start" value="${st.start}"></label><label>目標の体重（kg）<input name="target" inputmode="decimal" value="${st.target}"></label><label><input type="checkbox" name="sound" ${st.sound ? 'checked' : ''}> 切り替わりを音で知らせる</label><p class="sub">音が出ないときは、iPhoneの消音モードと音量を確認してください。</p><div class="err" role="alert"></div><button class="btn">設定を保存</button></form>
    <h2>記録の控え</h2><p class="sub">最後に保存した日：${st.backupOn ? L.label(st.backupOn) : 'まだありません'}</p><button class="btn line" data-act="export">控えを保存する</button><button class="btn line" data-act="import">控えから記録を戻す</button><h2>安全のために</h2><p>${SAFE}${DOCTOR}</p><h2>すべて消す</h2><button class="btn warn" data-act="erase">すべての記録を消す</button>`);

  /* ---- 運動を始める ---- */
  const live = v => { try { v ? localStorage.setItem(LIVE, JSON.stringify(v)) : localStorage.removeItem(LIVE); } catch (e) {} };
  function startRun(d, trial, from) {
    Play.start({ steps: RUNSTEPS.map(([name, sec]) => ({ kind: 'run', name, sec })), title: 'ランニング', sound: st.sound, wall: true, i: from?.i, live: from, skipped: from?.skipped,
      onKeep: v => live({ ...v, d, trial: !!trial, at: Date.now() }), onQuit: () => { live(null); render(); },
      onEnd: sk => { live(null); render(); if (!trial) openRun(d, sk ? '途中を飛ばして終わりました。走った距離があれば入力してください。' : '30分走りました。おつかれさまでした。'); } });
  }
  function resumeRun() {
    let v = null; try { v = JSON.parse(localStorage.getItem(LIVE)); } catch (e) {}
    if (!v || !st.ready) return;
    const ok = Number.isFinite(v.left) && Number.isFinite(v.endAt) && RUNSTEPS[v.i] && L.isDate(v.d) && L.plan(st.start, v.d)?.type === 'run';
    if (!ok || Date.now() - v.at > 6 * 3600000) return live(null);
    startRun(v.d, v.trial, v);
  }
  function startPlan(d, trial, reset) {
    const p = L.plan(st.start, d); if (!p) return;
    if (p.type === 'run') return startRun(d, trial);
    const steps = L.steps(p), s = trial ? { checks: {} } : S(d), saved = !reset && s.prog && s.prog.i < steps.length ? s.prog : null, n = saved ? { ...saved.n } : {};
    Play.start({ steps, i: saved ? saved.i : 0, rounds: p.rounds, title: p.title, sound: st.sound, weights: st.weights,
      onStep: i => { if (!trial && !s.doneOn) { s.prog = { i, n: { ...n } }; save(); } },
      onWork: id => { n[id] = (n[id] || 0) + 1; if (n[id] >= p.rounds && !trial) setCheck(p, id, true); },
      onQuit: render,
      onEnd: () => { if (!trial) { delete s.prog; save(); } render(); finish(p, trial); } });
  }
  function finish(p, trial) {
    if (trial) return open('<h1>お試しが終わりました</h1><p>おつかれさまでした。この回は記録に残りません。</p><button class="btn" data-act="close">今日の画面へ</button>');
    const done = L.isDone(st, p.date);
    open(`<h1>${done ? 'おつかれさまでした' : '最後まで進みました'}</h1><p>今週 <b>${L.weekDone(st, p.date)}／6回</b> 達成</p>${done ? '' : '<p>途中で「次へ」を押した種目には、チェックが付いていません。できた種目は、ここで付けてください。</p>'}${p.ex.map(id => row(p, id)).join('')}<button class="btn" data-act="close">今日の画面へ</button>`);
  }

  /* ---- 控え ---- */
  async function exportData() {
    const name = `kintore-${today()}.json`, prev = st.backupOn; st.backupOn = today();
    const file = new File([JSON.stringify(st)], name, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }
      save();
    } catch (e) { st.backupOn = prev; if (e.name !== 'AbortError') alert('控えを保存できませんでした。もう一度お試しください。'); }
    if (sheet.hidden) render(); else openSettings();
  }
  function importData() {
    const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json';
    f.onchange = async () => {
      let s = null; try { s = L.clean(JSON.parse(await f.files[0].text())); } catch (e) {}
      if (!s) return alert('このファイルは読み込めませんでした。このアプリで保存した控えを選んでください。');
      if (st.ready && !confirm('今の記録を、控えの内容に置き換えます。今の記録は元に戻せません。よろしいですか？')) return;
      s.ready = true; st = s; broken = false; if (save()) { close(); alert('記録を戻しました。'); }
    };
    f.click();
  }

  /* ---- 操作 ---- */
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.closest('#play')) return; const d = b.dataset;
    if (d.tab) { tab = d.tab; ym = null; render(); scrollTo(0, 0); }
    else if (d.trialday) { trialDay = +d.trialday; render(); }
    else if (d.ex) openEx(d.ex);
    else if (d.check) { const p = L.plan(st.start, d.date), on = b.getAttribute('aria-checked') !== 'true', sel = `[data-check="${d.check}"][data-date="${d.date}"]`; setCheck(p, d.check, on); if (sheet.hidden) { render(); $(`#app ${sel}`)?.focus({ preventScroll: true }); } else if (sheetPlan) { openDay(sheetPlan); sh.querySelector(sel)?.focus({ preventScroll: true }); } else finish(p); }
    else if (d.start) startPlan(d.start, d.trial, d.reset);
    else if ('run' in d) openRun(d.run);
    else if (d.day) openDay(d.day);
    else if (d.move) openMove(d.move);
    else if (d.skip) { S(d.skip).asked = L.effective(st, d.skip); save(); render(); }
    else if (d.to) { const s = S(d.from); if (d.to === d.from) delete s.movedTo; else s.movedTo = d.to; save(); close(); }
    else if (d.unmove) { delete S(d.unmove).movedTo; save(); close(); }
    else if (d.ym) { ym = L.addMonth(ym, +d.ym); render(); }
    else if (d.delrun) { const r = st.runs.find(x => x.id === d.delrun); if (r && confirm(`${L.label(r.date)}の${r.km}kmを消しますか？`)) { st.runs = st.runs.filter(x => x !== r); const p = r.plan && L.plan(st.start, r.plan);
      // 同じ日の別の記録があれば予定に結び直す。手で付けた完了は残す
      if (p && p.type === 'run' && !st.runs.some(x => x.plan === r.plan)) { const o = st.runs.find(x => !x.plan && x.date === r.date); if (o) o.plan = r.plan; else if (S(r.plan).byRun) setCheck(p, 'run', false); } save(); render(); } }
    else if (d.delbody) { if (confirm(`${L.label(d.delbody)}の体の記録を消しますか？`)) { st.body = st.body.filter(x => x.date !== d.delbody); save(); render(); } }
    else if (d.act === 'close') close();
    else if (d.act === 'body') openBody();
    else if (d.act === 'settings') openSettings();
    else if (d.act === 'export') exportData();
    else if (d.act === 'import') importData();
    else if (d.act === 'broken') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([localStorage.getItem(KEY + '-broken') || ''], { type: 'application/json' })); a.download = 'kintore-broken.json'; a.click(); }
    else if (d.act === 'erase') { if (confirm('すべての記録を消します。元に戻せません。よろしいですか？')) { st = L.fresh(); save(); tab = 'today'; close(); } }
  });
  document.addEventListener('submit', e => {
    e.preventDefault(); const f = e.target, v = Object.fromEntries(new FormData(f)), er = m => { f.querySelector('.err').textContent = m; };
    const mon = s => L.isDate(s) && L.dow(s) === 0, past = s => L.isDate(s) && s <= today();
    if (f.id === 'hello') {
      const kg = parse(v.kg), goal = parse(v.goal); if (!mon(v.start)) return er('開始日は月曜日を選んでください。'); if (!(kg >= 30 && kg <= 250)) return er('今の体重は30〜250の数字で入れてください。'); if (!(goal >= 30 && goal <= 200)) return er('目標の体重は30〜200の数字で入れてください。');
      st.start = v.start; st.target = goal; st.body = [{ date: today(), kg, waist: null }]; st.ready = true; if (save()) { render(); scrollTo(0, 0); }
    } else if (f.id === 'wform') {
      if (v.w.trim() === '') delete st.weights[f.dataset.id]; else { const w = parse(v.w); if (!(w >= 0 && w <= 200)) return er('重さは0〜200の数字で入れてください。'); st.weights[f.dataset.id] = w; }
      if (save()) close();
    } else if (f.id === 'rform') {
      const km = parse(v.km), mi = v.min.trim() ? parse(v.min) : 0, se = v.sec.trim() ? parse(v.sec) : 0, sec = Math.round(mi * 60 + se);
      if (!past(v.date)) return er('日付は今日までの日を選んでください。'); if (!(km >= .01 && km <= 300)) return er('距離は0.01〜300の数字で入れてください。'); if (!(mi >= 0 && mi <= 3000 && se >= 0 && se < 60)) return er('時間は数字で入れてください。秒は0〜59です。');
      // 予定と結びつける：開いた予定、なければその日の未完了のランニング
      const open = L.menusOn(st, v.date).find(p => p.type === 'run' && !L.isDone(st, p.date)), from = f.dataset.plan && L.effective(st, f.dataset.plan) === v.date ? f.dataset.plan : null, plan = from || open?.date || null;
      st.runs.push({ id: 'r' + Date.now(), date: v.date, km, sec, plan }); if (plan) setCheck(L.plan(st.start, plan), 'run', true, true);
      ym = v.date.slice(0, 7); if (save()) runDone(v.date, km);
    } else if (f.id === 'bform') {
      const kg = v.kg.trim() ? parse(v.kg) : null, waist = v.waist.trim() ? parse(v.waist) : null;
      if (!past(v.date)) return er('日付は今日までの日を選んでください。'); if (kg === null && waist === null) return er('体重かお腹まわりを入れてください。'); if (kg !== null && !(kg >= 30 && kg <= 250)) return er('体重は30〜250の数字で入れてください。'); if (waist !== null && !(waist >= 40 && waist <= 200)) return er('お腹まわりは40〜200の数字で入れてください。');
      const old = st.body.find(x => x.date === v.date); st.body = st.body.filter(x => x !== old).concat({ date: v.date, kg: kg ?? old?.kg ?? null, waist: waist ?? old?.waist ?? null }).sort((a, b) => a.date < b.date ? -1 : 1); if (save()) close();
    } else if (f.id === 'sform') {
      const g = parse(v.target); if (!mon(v.start)) return er('開始日は月曜日を選んでください。'); if (!(g >= 30 && g <= 200)) return er('目標の体重は30〜200の数字で入れてください。');
      if (v.start !== st.start && Object.values(st.sessions).some(s => s.doneOn) && !confirm('開始日を変えると、何週目かが変わり、達成の記録がずれて見えることがあります。変えますか？')) return;
      st.start = v.start; st.target = g; st.sound = !!v.sound; if (save()) close();
    }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) close(); });
  // 日付が変わってから開き直したときに、今日のメニューへ更新する
  document.addEventListener('visibilitychange', () => { if (!document.hidden && shownOn !== today() && !Play.on && sheet.hidden) { tab = 'today'; render(); } });
  try { navigator.storage?.persist?.().catch(() => {}); } catch (e) {}
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  render(); resumeRun();
})();
