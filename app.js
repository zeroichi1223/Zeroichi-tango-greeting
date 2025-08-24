// Hash router + Quiz + History + Settings (TTS)
const $ = (q)=>document.querySelector(q);
const view = $('#view');
const tabs = ['home','quiz','history','settings'];
let DATA = []; // greetings
let session = { total:0, correct:0, started:null };
let settings = JSON.parse(localStorage.getItem('kj_settings')||'{}');
settings.tts = settings.tts ?? true;
settings.rate = settings.rate ?? 1.0;

function saveSettings(){ localStorage.setItem('kj_settings', JSON.stringify(settings)); }
function nowISO(){ return new Date().toISOString(); }

async function loadData(){
  if(DATA.length) return;
  const res = await fetch('./greetings.json');
  DATA = await res.json();
}

function setActiveTab(name){
  tabs.forEach(t=>{
    const el = $('#tab-'+t); if(!el) return;
    el.classList.toggle('active', t===name);
  });
}

function route(){
  const hash = location.hash.replace('#','') || 'home';
  setActiveTab(hash);
  if(hash==='home') return renderHome();
  if(hash==='quiz') return renderQuiz();
  if(hash==='history') return renderHistory();
  if(hash==='settings') return renderSettings();
  renderHome();
}

// ---------- Views ----------
function renderHome(){
  view.innerHTML = `
    <section class="view-card">
      <div class="hero">
        <img src="assets/koala.svg" alt="koala" width="72" height="72">
        <div>
          <h2 style="margin:0">ようこそ！</h2>
          <p class="small">あいさつ30語を4択クイズで練習。スコアは端末に保存されます。</p>
          <div class="actions">
            <a class="btn primary" href="#quiz">クイズを始める</a>
            <a class="btn" href="#history">成績を見る</a>
            <a class="btn" href="#settings">設定</a>
          </div>
        </div>
      </div>
    </section>
    <section style="margin-top:12px" class="view-card">
      <h3 style="margin:0 0 8px">やり方</h3>
      <ol class="small" style="margin:0; padding-left:18px">
        <li>日本語が表示されます。意味の英語を4択から選びます。</li>
        <li>正解/不正解が色で表示され、次へ進めます。</li>
        <li>5問ごとに自動でセーブ。終了時に履歴へ保存されます。</li>
      </ol>
    </section>
  `;
}

let order=[], qi=0, correct=0, locked=false, lastQ=null;
function shuffle(a){ for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]] } return a; }
function sampleChoices(idx){
  const pool = DATA.map((d,i)=>({ja:d.ja, i})).filter(x=>x.i!==idx);
  shuffle(pool);
  const arr = [ {ja:DATA[idx].ja, i:idx}, ...pool.slice(0,3) ];
  return shuffle(arr);
}

async function renderQuiz(){
  await loadData();
  order = Array.from({length:DATA.length}, (_,i)=>i);
  shuffle(order); qi=0; correct=0; locked=false;
  session = { total:DATA.length, correct:0, started: nowISO() };

  view.innerHTML = `
    <section class="row">
      <div class="small">進捗: <b id="progress">1/${DATA.length}</b></div>
      <div class="small">正解: <b id="score">0</b></div>
      <div class="range small">音声 <input type="checkbox" id="ttsToggle"${settings.tts?' checked':''}> 速度 <input id="rate" type="range" min="0.7" max="1.3" step="0.05" value="${settings.rate}"><span id="rateVal">${settings.rate}</span></div>
    </section>
    <section class="card" style="margin-top:10px">
      <div class="prompt" id="prompt">…</div>
      <div class="sub" id="sub">（かな / ローマ字）</div>
    </section>
    <section class="grid" style="margin-top:12px">
      <button class="choice" id="ch0"></button>
      <button class="choice" id="ch1"></button>
      <button class="choice" id="ch2"></button>
      <button class="choice" id="ch3"></button>
    </section>
    <section class="row small">
      <div id="exJa"></div><div id="exEn" class="small"></div>
    </section>
    <div class="actions">
      <button class="btn" id="nextBtn">次へ ▶</button>
    </div>
  `;
  $('#ttsToggle').addEventListener('change', (e)=>{ settings.tts = e.target.checked; saveSettings(); });
  $('#rate').addEventListener('input', (e)=>{ settings.rate = Number(e.target.value); $('#rateVal').textContent = settings.rate; saveSettings(); });

  for(let k=0;k<4;k++){ $('#ch'+k).addEventListener('click', ()=>choose(k)); }
  $('#nextBtn').addEventListener('click', nextQ);
  drawQ();
}

function speakJa(text){
  if(!settings.tts || !('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US'; u.rate = settings.rate;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

let curChoices=[];
function drawQ(){
  const idx = order[qi];
  const q = DATA[idx];
  lastQ = q;
  curChoices = sampleChoices(idx);
  $('#prompt').textContent = q.en;
  $('#sub').textContent = `${q.ja}（${q.kana} / ${q.romaji}）`;
  for(let k=0;k<4;k++){
    const b = $('#ch'+k);
    b.textContent = curChoices[k].ja;
    b.disabled = false; b.classList.remove('correct','wrong');
  }
  $('#progress').textContent = `${qi+1}/${DATA.length}`;
  $('#score').textContent = `${correct}`;
  speakJa(q.ja);
}

function choose(k){
  const idxCorrect = order[qi];
  const is = curChoices[k].i === idxCorrect;
  if(is){ correct++; $('#ch'+k).classList.add('correct'); }
  else{
    $('#ch'+k).classList.add('wrong');
    const good = curChoices.findIndex(c=>c.i===idxCorrect);
    if(good>=0) $('#ch'+good).classList.add('correct');
  }
  for(let t=0;t<4;t++){ $('#ch'+t).disabled = true; }
  $('#score').textContent = `${correct}`;
}

function nextQ(){
  if(qi < DATA.length-1){
    qi++; drawQ();
    if((qi%5)===0){ saveCheckpoint(); }
  }else{
    saveResult();
    location.hash = '#history';
  }
}

function saveCheckpoint(){
  // optional small autosave
  localStorage.setItem('kj_checkpoint', JSON.stringify({when: nowISO(), qi, correct}));
}

function saveResult(){
  session.correct = correct;
  const item = { mode:'greetings-30', started: session.started, finished: nowISO(), total: session.total, correct: session.correct, accuracy: Math.round((session.correct/session.total)*100) };
  const arr = JSON.parse(localStorage.getItem('kj_history')||'[]');
  arr.unshift(item);
  localStorage.setItem('kj_history', JSON.stringify(arr));
}

function renderHistory(){
  const arr = JSON.parse(localStorage.getItem('kj_history')||'[]');
  let rows = arr.map(r=>`<tr><td>${new Date(r.started).toLocaleString()}</td><td>${new Date(r.finished).toLocaleString()}</td><td>${r.mode}</td><td>${r.correct}/${r.total}</td><td>${r.accuracy}%</td></tr>`).join('');
  if(!rows) rows = `<tr><td colspan="5" class="small">まだ履歴がありません。クイズを開始しましょう。</td></tr>`;
  view.innerHTML = `
    <section class="view-card">
      <div class="row"><h3 style="margin:0">成績履歴</h3>
        <div class="actions">
          <button class="btn" id="export">CSVエクスポート</button>
          <button class="btn" id="clear">履歴クリア</button>
        </div>
      </div>
      <table class="table" style="margin-top:12px">
        <thead><tr><th>開始</th><th>終了</th><th>モード</th><th>スコア</th><th>正答率</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </section>
  `;
  $('#export').addEventListener('click', exportCSV);
  $('#clear').addEventListener('click', ()=>{
    if(confirm('履歴を削除しますか？')){ localStorage.removeItem('kj_history'); renderHistory(); }
  });
}

function exportCSV(){
  const arr = JSON.parse(localStorage.getItem('kj_history')||'[]');
  if(!arr.length){ alert('履歴がありません'); return; }
  const header = ['started','finished','mode','correct','total','accuracy'];
  const lines = [header.join(',')].concat(arr.map(r=>header.map(k=>r[k]).join(',')));
  const blob = new Blob([lines.join('\n')], {type:'text/csv'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'koala_history.csv'; a.click();
  URL.revokeObjectURL(url);
}

function renderSettings(){
  view.innerHTML = `
    <section class="view-card">
      <h3 style="margin-top:0">設定</h3>
      <div class="row"><div>音声（読み上げ）</div><label><input type="checkbox" id="tts"${settings.tts?' checked':''}> 有効</label></div>
      <div class="row"><div>速度</div><div><input type="range" id="rate" min="0.7" max="1.3" step="0.05" value="${settings.rate}"><span class="small" id="rateVal">${settings.rate}</span></div></div>
      <hr>
      <p class="small">アイコン画像：<code>assets/koala.png</code> をアップロードすると置き換えられます。</p>
      <div class="actions">
        <button class="btn" id="clearAll">学習データ初期化</button>
      </div>
    </section>
  `;
  $('#tts').addEventListener('change', (e)=>{ settings.tts = e.target.checked; saveSettings(); });
  $('#rate').addEventListener('input', (e)=>{ settings.rate = Number(e.target.value); $('#rateVal').textContent = settings.rate; saveSettings(); });
  $('#clearAll').addEventListener('click', ()=>{
    if(confirm('履歴・設定を削除しますか？')){
      localStorage.removeItem('kj_history'); localStorage.removeItem('kj_checkpoint'); localStorage.removeItem('kj_settings'); alert('削除しました');
    }
  });
}

window.addEventListener('hashchange', route);
route();

// PWA
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
