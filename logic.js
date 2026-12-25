// 日付・予定・集計の計算だけを行う（画面には触れない）
window.L = (() => {
  const DAY = 86400000, DOW = ['月', '火', '水', '木', '金', '土', '日'];
  const isDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && fmt(num(s)) === s;
  function num(s) { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / DAY); }
  function fmt(n) { const t = new Date(n * DAY); return isNaN(t) ? '' : t.toISOString().slice(0, 10); }
  const add = (s, n) => fmt(num(s) + n);
  const diff = (a, b) => num(a) - num(b);
  const dow = s => (((num(s) + 3) % 7) + 7) % 7; // 月=0
  const monday = s => add(s, -dow(s));
  const label = s => `${+s.slice(5, 7)}月${+s.slice(8)}日（${DOW[dow(s)]}）`;
  const localToday = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

  // その日の本来の予定。期間外と日曜は null
  function plan(start, date) {
    const n = diff(date, start); if (n < 0 || n >= 84) return null;
    const m = MENU[dow(date)]; if (!m) return null;
    const week = Math.floor(n / 7) + 1, p = PHASES.find(x => week <= x.to);
    return { date, week, ...m, work: p.work, rest: p.rest, rounds: p.rounds, aim: p.aim };
  }
  const ses = (st, d) => st.sessions[d] || {};
  const effective = (st, d) => ses(st, d).movedTo || d;
  const weekPlans = (st, date) => [0, 1, 2, 3, 4, 5].map(i => plan(st.start, add(monday(date), i))).filter(Boolean);
  // その日に実際にやるもの（振り替えを反映）
  const menusOn = (st, date) => weekPlans(st, date).filter(p => effective(st, p.date) === date);
  const isDone = (st, d) => !!ses(st, d).doneOn;
  function status(st, d, today) {
    if (isDone(st, d)) return 'done';
    const e = effective(st, d);
    return e < today ? 'off' : e !== d ? 'moved' : e === today ? 'today' : 'future';
  }
  // 「振り替えますか？」と聞く対象：同じ週で、まだ聞いていない直近のできなかった日
  const missed = (st, today) => weekPlans(st, today)
    .filter(p => status(st, p.date, today) === 'off' && ses(st, p.date).asked !== effective(st, p.date))
    .sort((a, b) => effective(st, b.date) < effective(st, a.date) ? -1 : 1)[0] || null;
  // 振り替え先。運動のない日を先に出す
  function targets(st, d, today) {
    const end = add(monday(d), 6), out = [];
    for (let x = today > monday(d) ? today : monday(d); x <= end; x = add(x, 1)) {
      if (x === effective(st, d)) continue;
      out.push({ date: x, busy: menusOn(st, x).filter(p => p.date !== d).length });
    }
    return out.sort((a, b) => a.busy - b.busy || (a.date < b.date ? -1 : 1));
  }
  const weekDone = (st, date) => weekPlans(st, date).filter(p => isDone(st, p.date)).length;
  const totalDone = st => { let n = 0; for (let i = 0; i < 84; i++) { const d = add(st.start, i); if (plan(st.start, d) && isDone(st, d)) n++; } return n; };

  function steps(p) {
    const out = [];
    WARMUP.forEach((w, i) => out.push({ kind: 'warm', name: w[0], tip: w[1], sec: 30, i }));
    for (let r = 1; r <= p.rounds; r++) p.ex.forEach((id, i) => {
      out.push({ kind: 'work', id, round: r, n: i + 1, sec: p.work });
      const last = r === p.rounds && i === p.ex.length - 1;
      if (!last) out.push({ kind: 'rest', id: p.ex[(i + 1) % p.ex.length], sec: p.rest });
    });
    STRETCH.forEach((w, i) => out.push({ kind: 'cool', name: w[0], tip: w[1], sec: 30, i }));
    return out;
  }
  const minutes = p => p.type === 'run' ? 30 : Math.round(steps(p).reduce((a, s) => a + s.sec, 0) / 60);

  function month(st, ym) {
    const r = st.runs.filter(x => x.date.startsWith(ym)), km = r.reduce((a, x) => a + x.km, 0), t = r.filter(x => x.sec);
    const tk = t.reduce((a, x) => a + x.km, 0), ts = t.reduce((a, x) => a + x.sec, 0);
    return { runs: r, km: Math.round(km * 100) / 100, count: r.length, pace: tk ? ts / tk : 0 };
  }
  const addMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number), t = y * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
  const pace = s => { const v = Math.round(s); return `${Math.floor(v / 60)}分${String(v % 60).padStart(2, '0')}秒`; };

  const fresh = () => ({ v: 1, ready: false, start: '2027-01-04', target: null, sound: true, sessions: {}, runs: [], body: [], weights: {}, backupOn: null });
  // 読み込んだ記録を検査し、決まった形だけを取り出す。壊れていれば null
  function clean(o) {
    if (!o || typeof o !== 'object' || o.v !== 1 || !isDate(o.start) || dow(o.start) !== 0) return null;
    const s = fresh(), ok = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b;
    s.ready = !!o.ready; s.start = o.start; if (ok(o.target, 30, 200)) s.target = o.target; else if (s.ready) return null; s.sound = o.sound !== false;
    if (isDate(o.backupOn)) s.backupOn = o.backupOn;
    for (const [d, x] of Object.entries(o.sessions || {})) {
      if (!isDate(d) || !x || typeof x !== 'object') continue;
      const y = { checks: {} };
      for (const k of Object.keys(x.checks || {})) if ((Object.hasOwn(EX, k) || k === 'run') && x.checks[k] === true) y.checks[k] = true;
      if (isDate(x.doneOn)) y.doneOn = x.doneOn;
      if (isDate(x.movedTo) && monday(x.movedTo) === monday(d)) y.movedTo = x.movedTo;
      if (isDate(x.asked)) y.asked = x.asked; if (x.byRun === true) y.byRun = true;
      if (x.prog && Number.isInteger(x.prog.i) && x.prog.i >= 0 && x.prog.i < 100) {
        y.prog = { i: x.prog.i, n: {} };
        for (const k of Object.keys(x.prog.n || {})) if (Object.hasOwn(EX, k) && ok(x.prog.n[k], 0, 9)) y.prog.n[k] = x.prog.n[k];
      }
      s.sessions[d] = y;
    }
    if (Array.isArray(o.runs)) o.runs.forEach((r, i) => { if (r && isDate(r.date) && ok(r.km, 0.01, 300)) s.runs.push({ id: 'r' + i, date: r.date, km: r.km, sec: ok(r.sec, 1, 200000) ? r.sec : 0, plan: isDate(r.plan) ? r.plan : null }); });
    if (Array.isArray(o.body)) o.body.forEach(b => { if (b && isDate(b.date) && (ok(b.kg, 30, 250) || ok(b.waist, 40, 200))) s.body.push({ date: b.date, kg: ok(b.kg, 30, 250) ? b.kg : null, waist: ok(b.waist, 40, 200) ? b.waist : null }); });
    s.body.sort((a, b) => a.date < b.date ? -1 : 1);
    for (const k of Object.keys(o.weights || {})) if (Object.hasOwn(EX, k) && ok(o.weights[k], 0, 200)) s.weights[k] = o.weights[k];
    return s;
  }
  return { DOW, isDate, add, diff, dow, monday, label, localToday, plan, ses, effective, weekPlans, menusOn, isDone, status, missed, targets, weekDone, totalDone, steps, minutes, month, addMonth, pace, fresh, clean };
})();
