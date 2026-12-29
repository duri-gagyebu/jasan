(() => {
const $ = id => document.getElementById(id);
const PAGES = ['home', 'list', 'assets', 'entry', 'account', 'holding', 'alert', 'settings'];
const TABS = [['home', '홈'], ['list', '거래'], ['assets', '자산'], ['settings', '설정']];
const TYPES = ['출금', '입금', '이체'], KINDS = ['통장', '마이너스통장', '증권', '대출'], SIGNS = ['마이너스', '플러스'], MARKETS = ['국내', '미국'];
const clock = () => new Date().toLocaleString('sv-SE', {timeZone: 'Asia/Seoul'});
const thisMonth = () => clock().slice(0, 7);
const addMonth = (m, n) => { const [y, mm] = m.split('-').map(Number); return new Date(Date.UTC(y, mm - 1 + n, 1)).toISOString().slice(0, 7); };
const dayName = date => new Date(date + 'T12:00:00Z').toLocaleDateString('ko-KR', {timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'short'});
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number = n => (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('ko-KR');
const won = n => number(n) + '원';
/* 자리에 맞게 글자 크기가 줄어드는 큰 금액 */
const big = n => `<span class="fit" style="--n:${number(n).length + .7}">${number(n)}<small>원</small></span>`;
const typed = id => Number($(id).value.replace(/\D/g, ''));
const comma = n => n ? n.toLocaleString('ko-KR') : '';
const buttons = (names, picked) => names.map(n => `<button type="button" aria-pressed="${n === picked}">${esc(n)}</button>`).join('');
const pickAccount = (list, id) => list.map(a => `<button type="button" data-id="${esc(a.id)}" aria-pressed="${a.id === id}">${esc(a.name)}</button>`).join('');
const ICONS = {
  home: '<path class="f" d="M10.600 3.500a2.200 2.200 0 0 1 2.800 0l6 5a2.200 2.200 0 0 1 .8 1.700v8.300a2.500 2.500 0 0 1-2.500 2.500H6.300a2.500 2.500 0 0 1-2.500-2.500v-8.300a2.200 2.200 0 0 1 .8-1.700z"/>',
  list: '<path d="M4 8h15l-4-4M20 16H5l4 4"/>',
  assets: '<rect class="f" x="4" y="11" width="4.200" height="9.500" rx="1.600"/><rect class="f" x="9.900" y="3.500" width="4.200" height="17" rx="1.600"/><rect class="f" x="15.800" y="7.500" width="4.200" height="13" rx="1.600"/>',
  settings: '<path d="M4 7.500h8M19 7.500h1M4 16.500h1M12 16.500h8"/><circle class="f" cx="15.500" cy="7.500" r="2.800"/><circle class="f" cx="8.500" cy="16.500" r="2.800"/>',
  left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>'
};
const svg = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

let cfg = {}, data = null, month = thisMonth(), draft = {}, account = {}, holding = {}, notice = {}, loadNo = 0, removing = null;
const connected = () => !!(cfg.url && cfg.token);
const find = id => data.accounts.find(a => a.id === id);

/* 화면 이동: 휴대폰의 뒤로 가기 버튼도 똑같이 동작하게 history를 쓴다 */
const depth = () => history.state?.depth || 0;
function show(page) {
  if (page === 'entry' && !draft.id || page === 'account' && !account.id || page === 'holding' && !holding.id || page === 'alert' && !notice.id) page = 'home'; // 새로 고치면 적던 것이 없다
  PAGES.forEach(p => { $(p).hidden = p !== page; });
  $('error').hidden = true;
  if (page === 'home' && month !== thisMonth()) { month = thisMonth(); render(); load(); } // 홈은 늘 이번 달이다
  if (page === 'settings') { $('url').value = cfg.url || ''; $('token').value = cfg.token || ''; }
  $('dock').hidden = !connected() || !TABS.some(t => t[0] === page);
  $('nav').innerHTML = TABS.map(([p, name]) => `<button type="button" data-page="${p}" aria-label="${name}"${p === page ? ' aria-current="page"' : ''}>${svg(p)}<span>${name}</span></button>`).join('');
  $(page).querySelector('h1').focus({preventScroll: true});
  scrollTo(0, 0);
}
const open = page => { history.pushState({page, depth: depth() + 1}, ''); show(page); };
// 어느 메뉴에서든 뒤로 가기는 홈으로 간다
const goTab = page => { if (page === 'home') return depth() ? history.go(-depth()) : show('home'); if (depth()) { history.replaceState({page, depth: depth()}, ''); show(page); } else open(page); };
addEventListener('popstate', e => show(e.state?.page || 'home'));

function fail(message, retry) { $('errorText').textContent = message; $('retry').hidden = !retry; $('error').hidden = false; }
let toastTimer;
function toast(message) { $('toast').textContent = message; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 2200); }
async function api(action, body = {}, to = cfg) {
  let r, j;
  try { r = await fetch(to.url, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify({token: to.token, action, ...body})}); }
  catch { throw Error('연결하지 못했어요. 인터넷과 웹 앱 주소를 확인해 주세요'); }
  try { j = await r.json(); } catch { throw Error('자산 시트가 아닌 곳에서 답이 왔어요. 웹 앱 주소를 확인해 주세요'); }
  if (!r.ok || !j.ok) throw Error(j.error || '요청을 처리하지 못했어요');
  return j;
}
/* 처리 중에는 버튼을 잠가 두 번 저장되지 않게 한다 */
async function busy(button, text, work) {
  const label = button.textContent;
  button.disabled = true; button.textContent = text; $('error').hidden = true;
  try { await work(); } catch (e) { fail(e.message); } finally { button.disabled = false; button.textContent = label; }
}
async function load() {
  const no = ++loadNo, want = month;
  try {
    const j = await api('list', {month: want});
    if (no !== loadNo) return; // 그사이 다른 달로 넘어갔다
    data = {...j, month: want}; $('error').hidden = true; render();
    if (want === thisMonth()) try { localStorage.setItem('asset-list', JSON.stringify(data)); } catch {}
  } catch (e) { if (no === loadNo) fail(e.message, true); }
}

function row(x) {
  if (!x.id) return `<div class="item"><span><strong>${esc(x.memo || x.category)}</strong><small>${esc(['부부 가계부', x.category, x.card].filter(Boolean).join(' · '))}</small></span><span class="money">${won(-x.amount)}</span></div>`;
  const from = find(x.from)?.name, to = find(x.to)?.name, move = x.type === '이체';
  const small = move ? `${from} → ${to}${x.interest ? ` · 이자 ${won(x.interest)}` : ''}` : `${x.category} · ${from || to}`;
  return `<button class="item" type="button" data-id="${esc(x.id)}"><span><strong>${esc(x.memo || (move ? '이체' : x.category))}</strong><small>${esc(small)}</small></span><span class="money ${move ? 'mute' : x.type === '입금' ? 'plus' : ''}">${x.type === '입금' ? '+' : ''}${won(x.type === '출금' ? -x.amount : x.amount)}</span></button>`;
}
const all = () => [...data.items, ...data.ledger.items].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
const owned = id => (data.holdings || []).filter(h => h.account === id);
const unpriced = () => { const names = (data.holdings || []).filter(h => h.won === null).map(h => h.name); return names.length ? `<p class="tile warn-tile">${esc(names.join(', '))}의 가격을 아직 읽지 못했어요. 주식 금액에서 빠져 있어요.</p>` : ''; };
const warning = () => unpriced() + ledgerWarning();
const ledgerWarning = () => data.ledger.error ? `<p class="tile warn-tile">${esc(data.ledger.error)}. 쓴 돈에 카드 지출이 빠져 있어요.</p>` : '';

function render() {
  $('month').textContent = `${month.slice(0, 4) === thisMonth().slice(0, 4) ? '' : month.slice(0, 4) + '년 '}${Number(month.slice(5))}월 거래`;
  $('next').disabled = month >= thisMonth();
  if (!data || data.month !== month) { const wait = '<div class="skeleton"></div>'.repeat(4); $('listBody').innerHTML = wait; if (!data) $('homeBody').innerHTML = $('assetsBody').innerHTML = wait; return; }
  const m = Calc.month(data), list = all();
  $('listBody').innerHTML = `<p class="tile flow"><span>들어온 돈 <b class="plus">${won(m.income)}</b></span><span>쓴 돈 <b>${won(m.spent)}</b></span></p>${warning()}<div class="panel">${
    list.map((x, i) => (list[i - 1]?.date === x.date ? '' : `<div class="day"><h2>${dayName(x.date)}</h2></div>`) + row(x)).join('') || '<p class="empty"><b>거래가 없어요</b>오른쪽 아래 +를 눌러 적어 주세요</p>'}</div>`;
  renderAssets();
  if (month === thisMonth()) renderHome(m, list);
}
/* 은행 알림 가운데 사람이 정해 줘야 하는 것 */
function todo(list) {
  const alerts = data.alerts || [], seen = alerts.filter((x, i) => !x.key || alerts.findIndex(y => y.key === x.key) === i), odd = list.filter(x => x.id && x.category === '미분류');
  if (!seen.length && !odd.length) return '';
  return `<div class="panel"><h2>확인할 거래</h2>${seen.map(x => `<button class="item" type="button" data-alert="${esc(x.id)}"><span><strong>${x.key ? `${esc(x.key)} 계좌를 골라 주세요` : '읽지 못한 알림이에요'}</strong><small>${esc(x.key ? `알림 ${alerts.filter(y => y.key === x.key).length}개가 기다리고 있어요` : x.text)}</small></span></button>`).join('')}${odd.map(row).join('')}</div>`;
}
function openAlert(x) {
  notice = x;
  $('alertTitle').textContent = x.key ? `${x.key} 알림은 어느 계좌인가요?` : '읽지 못한 알림';
  $('alertText').textContent = x.text; $('alertBox').hidden = !x.key;
  $('alertAccounts').innerHTML = pickAccount(data.accounts.filter(a => ['통장', '마이너스통장'].includes(a.kind) && !a.key), '');
  $('alertHint').textContent = x.key ? '한 번만 고르면 다음부터 자동으로 적어요. 목록에 없으면 자산에서 계좌를 먼저 등록해 주세요.' : '필요하면 거래로 직접 적은 뒤 이 알림은 삭제해 주세요.';
  open('alert');
}
function renderHome(m, list) {
  const g = Calc.groups(data.accounts), b = data.before, diff = b && g.net - b.net;
  if (!data.accounts.length) { $('homeBody').innerHTML = '<div class="tile"><p class="empty"><b>계좌부터 등록해 주세요</b>통장, 주식, 대출의 지금 금액을 적으면 순자산이 보여요</p><button class="primary" type="button" data-go="account">계좌 등록하기</button></div>' + warning(); return; }
  $('homeBody').innerHTML = `<div class="tile hero"><div class="tile-top"><p class="caption">순자산</p>${b ? `<span id="pill"${diff < 0 ? ' class="warn"' : ''}>${dayName(b.date).replace(/ \(.*/, '')}보다 ${diff < 0 ? '' : '+'}${won(diff)}</span>` : ''}</div><p class="total">${big(g.net)}</p></div>
    <div class="bento">${[['통장', g.cash, 'assets'], ['주식', g.stock, 'assets'], ['대출', g.debt, 'assets'], ['이번 달 쓴 돈', m.spent, 'list']].map(([name, n, go]) => `<button class="tile" type="button" data-go="${go}"><span class="tile-top">${name}</span><b${n < 0 ? ' class="debt"' : ''}>${big(n)}</b></button>`).join('')}</div>${warning()}${todo(list)}
    <div class="panel"><h2>최근 거래</h2>${list.slice(0, 5).map(row).join('') || '<p class="hint">이번 달 거래가 아직 없어요.</p>'}${list.length > 5 ? '<button class="more" type="button" data-go="list">모두 보기</button>' : ''}</div>`;
}
/* 종목 한 줄: 수익률은 증권 앱처럼 그 나라 돈으로 계산한다 */
function stock(h) {
  const us = !h.code.startsWith('KRX:'), rate = h.price && h.avg ? (h.price / h.avg - 1) * 100 : null;
  const small = [`${h.qty.toLocaleString('ko-KR', {maximumFractionDigits: 6})}주`, h.price === null ? '가격을 아직 못 읽었어요' : us ? '$' + h.price.toLocaleString('en-US', {maximumFractionDigits: 2}) : won(h.price), rate === null ? '' : `${rate < 0 ? '−' : '+'}${Math.abs(rate).toFixed(1)}%`, h.old && `${dayName(h.old).replace(/ \(.*/, '')} 가격`].filter(Boolean).join(' · ');
  return `<button class="item sub" type="button" data-holding="${esc(h.id)}"><span><strong>${esc(h.name)}</strong><small>${esc(small)}</small></span><span class="money">${h.won === null ? '–' : won(h.won)}</span></button>`;
}
function renderAssets() {
  $('assetsBody').innerHTML = unpriced() + KINDS.map(kind => {
    const list = data.accounts.filter(a => a.kind === kind); if (!list.length) return '';
    return `<div class="panel"><h2>${kind}<span>${won(Calc.sum(list, a => a.balance))}</span></h2>${list.map(a => {
      const small = [a.limit && `남은 한도 ${won(a.limit + Math.min(0, a.balance))}`, a.rate && `연 ${a.rate}%`, a.payDay && `매달 ${a.payDay}일`, a.key && `${a.key} 알림`, owned(a.id).length && `예수금 ${won(a.cash)}`].filter(Boolean).join(' · ') || `${dayName(a.baseAt.slice(0, 10))}에 맞춤`;
      return `<button class="item" type="button" data-id="${esc(a.id)}"><span><strong>${esc(a.name)}</strong><small>${esc(small)}</small></span><span class="money${a.balance < 0 ? ' debt' : ''}">${won(a.balance)}</span></button>${owned(a.id).map(stock).join('')}${kind === '증권' ? `<button class="more" type="button" data-add="${esc(a.id)}">${esc(a.name)}에 종목 더하기</button>` : ''}`;
    }).join('')}${kind === '증권' && (data.holdings || []).length ? `<p class="hint">국내 주가는 약 20분 늦어요.${data.usd ? ` 1달러 ${data.usd.toLocaleString('ko-KR', {maximumFractionDigits: 2})}원으로 계산했어요.` : ''}</p>` : ''}</div>`;
  }).join('') || '<p class="empty"><b>아직 등록한 계좌가 없어요</b>지금 금액만 적으면 돼요</p>';
}

/* 거래 적기 */
function openEntry(x) {
  if (!data) return;
  if (!data.accounts.length) { toast('계좌를 먼저 등록해 주세요'); return openAccount(); }
  const now = clock(), one = data.accounts.find(a => a.kind !== '대출')?.id || '';
  draft = x ? {...x, saved: true, manual: true} : {id: crypto.randomUUID(), type: '출금', amount: 0, interest: 0, from: one, to: '', category: '', memo: '', date: now.slice(0, 10), time: now.slice(11, 16)};
  $('entryTitle').textContent = x ? '거래 고치기' : '거래 적기';
  $('entryRemove').hidden = !x;
  $('amountInput').value = comma(draft.amount); $('memo').value = draft.memo; $('date').value = draft.date; $('date').max = now.slice(0, 10); $('time').value = draft.time;
  renderEntry(); open('entry');
}
function renderEntry() {
  const move = draft.type === '이체', list = data.accounts.filter(a => move || a.kind !== '대출'), loan = move && find(draft.to)?.kind === '대출' ? find(draft.to) : null;
  $('type').innerHTML = buttons(TYPES, draft.type);
  $('fromBox').hidden = draft.type === '입금'; $('toBox').hidden = draft.type === '출금';
  $('from').innerHTML = pickAccount(list, draft.from); $('to').innerHTML = pickAccount(list, draft.to);
  $('categoryBox').hidden = move; if (!move) $('category').innerHTML = buttons(data.categories[draft.type], draft.category);
  $('categoryHint').textContent = data.notSpent.includes(draft.category) ? '잔액에서만 빼고 쓴 돈에는 다시 더하지 않아요.' : '';
  $('interestBox').hidden = !loan;
  if (!loan) draft.interest = 0; else if (!draft.manual) draft.interest = Calc.interest(loan, draft.amount);
  if (loan && document.activeElement !== $('interestInput')) $('interestInput').value = comma(draft.interest);
  $('interestHint').textContent = loan ? `원금은 ${won(draft.amount - draft.interest)} 줄어요. 은행이 알려 준 이자와 다르면 고쳐 주세요.` : '';
  const at = `${draft.date} ${draft.time}`, old = [draft.type !== '입금' && find(draft.from), draft.type !== '출금' && find(draft.to)].filter(a => a && at < a.baseAt.slice(0, 16));
  $('oldHint').textContent = old.length ? `${old.map(a => a.name).join(', ')}은(는) 이 시각 뒤에 잔액을 맞춰서, 저장해도 잔액이 바뀌지 않아요.` : '';
}
/* 계좌 등록과 잔액 맞추기 */
function openAccount(a) {
  account = a ? {...a, saved: true} : {id: crypto.randomUUID(), kind: '통장', name: '', balance: 0, limit: 0, rate: 0, payDay: 0};
  account.sign = a && a.balance >= 0 ? '플러스' : '마이너스';
  $('accountTitle').textContent = a ? '계좌 고치기' : '계좌 등록';
  $('accountRemove').hidden = !a; $('kindBox').hidden = !!a;
  $('nameInput').value = account.name; $('balanceInput').value = a ? Math.abs(a.cash ?? a.balance).toLocaleString('ko-KR') : '';
  $('limitInput').value = comma(account.limit); $('rateInput').value = account.rate || ''; $('payDayInput').value = account.payDay || '';
  renderAccount(); open('account');
}
function renderAccount() {
  const k = account.kind, minus = k === '마이너스통장', loan = k === '대출';
  $('kind').innerHTML = buttons(KINDS, k); $('sign').innerHTML = buttons(SIGNS, account.sign);
  $('balanceLabel').textContent = loan ? '남은 원금' : owned(account.id).length ? '예수금' : k === '증권' ? '지금 평가 금액 (주식 + 예수금)' : '지금 잔액';
  $('balanceHint').textContent = owned(account.id).length ? '주식은 종목별 현재가로 계산해요. 주식을 뺀 현금만 적어 주세요.' : k === '증권' ? '저장한 뒤 종목을 더하면 주가가 자동으로 반영돼요.' : '금액을 바꾸면 지금 시각의 잔액으로 맞춰요. 이전 거래는 그대로 남아요.';
  $('signBox').hidden = $('limitBox').hidden = !minus; $('rateBox').hidden = !minus && !loan; $('payDayBox').hidden = !loan;
}
/* 종목 적기 */
function openHolding(h, accountId) {
  holding = h ? {...h, saved: true} : {id: crypto.randomUUID(), account: accountId, code: 'KRX:', name: '', qty: 0, avg: 0};
  holding.market = MARKETS[holding.code.startsWith('KRX:') ? 0 : 1];
  $('holdingTitle').textContent = h ? '종목 고치기' : '종목 더하기'; $('holdingRemove').hidden = !h;
  $('codeInput').value = holding.code.replace('KRX:', ''); $('stockName').value = holding.name; $('qtyInput').value = holding.qty || ''; $('avgInput').value = holding.avg || ''; $('cashInput').value = '';
  $('cashBox').hidden = !!owned(holding.account).length; $('holdingHint').hidden = !$('cashBox').hidden;
  renderHolding(); open('holding');
}
function renderHolding() {
  const us = holding.market === '미국';
  $('market').innerHTML = buttons(MARKETS, holding.market); $('avgLabel').textContent = `평균 매수가 (${us ? '달러' : '원'})`; $('codeInput').placeholder = us ? '예: AMD' : '예: 005930';
  $('codeHint').textContent = us ? '저장한 뒤 가격이 증권 앱과 많이 다르면 이름만 같은 다른 상품이에요. NASDAQ:, NYSE:, NYSEARCA:, BATS: 가운데 맞는 것을 앞에 붙여 주세요.' : '숫자와 영문 6자리예요. 증권 앱의 종목 화면에 나와요.';
}

const on = (id, selector, run) => { $(id).onclick = e => { const b = e.target.closest(selector); if (b) run(b); }; };
const reopen = b => { const x = data.items.find(x => x.id === b.dataset.id); if (x) openEntry(x); }; // 다른 달을 불러오는 중이면 없을 수 있다
on('nav', 'button', b => goTab(b.dataset.page));
on('homeBody', 'button', b => b.dataset.alert ? openAlert(data.alerts.find(x => x.id === b.dataset.alert)) : b.dataset.go === 'account' ? openAccount() : b.dataset.go ? goTab(b.dataset.go) : reopen(b));
on('listBody', 'button', reopen);
on('assetsBody', 'button', b => b.dataset.add ? openHolding(null, b.dataset.add) : b.dataset.holding ? openHolding(data.holdings.find(h => h.id === b.dataset.holding)) : openAccount(find(b.dataset.id)));
$('accountAdd').onclick = () => data && openAccount();
$('add').onclick = () => openEntry();
$('add').innerHTML = svg('plus'); $('prev').innerHTML = svg('left'); $('next').innerHTML = svg('right');
document.querySelectorAll('.back').forEach(b => { b.innerHTML = svg('left'); b.onclick = () => history.back(); });
$('retry').onclick = load;
function moveMonth(n) { month = addMonth(month, n); render(); load(); }
$('prev').onclick = () => moveMonth(-1); $('next').onclick = () => moveMonth(1);

on('type', 'button', b => {
  draft.type = b.textContent; draft.category = '';
  const usable = id => find(id) && (draft.type === '이체' || find(id).kind !== '대출') ? id : '';
  draft.from = draft.type === '입금' ? '' : usable(draft.from || draft.to); draft.to = draft.type === '출금' ? '' : draft.type === '이체' ? '' : usable(draft.to || draft.from) || data.accounts.find(a => a.kind !== '대출')?.id || '';
  renderEntry();
});
on('from', 'button', b => { draft.from = b.dataset.id; if (draft.to === draft.from) draft.to = ''; renderEntry(); });
on('to', 'button', b => { draft.to = b.dataset.id; if (draft.from === draft.to) draft.from = ''; draft.manual = false; renderEntry(); });
on('category', 'button', b => { draft.category = b.textContent; renderEntry(); });
const money = (id, run) => { $(id).oninput = () => { $(id).value = $(id).value.replace(/\D/g, '') === '' ? '' : typed(id).toLocaleString('ko-KR'); run?.(); }; };
money('amountInput', () => { draft.amount = typed('amountInput'); renderEntry(); });
money('interestInput', () => { draft.interest = typed('interestInput'); draft.manual = true; renderEntry(); });
money('balanceInput'); money('limitInput'); money('cashInput');
$('date').onchange = () => { draft.date = $('date').value; renderEntry(); };
$('time').onchange = () => { draft.time = $('time').value; renderEntry(); };
// 저장하면 이번 달 잔액이 바뀌므로 보던 달을 다시 불러온다
async function done(message) { $('confirm').close(); history.back(); toast(message); await load(); }
$('entrySave').onclick = () => busy($('entrySave'), '저장하고 있어요', async () => {
  const {id, type, amount, interest, from, to, category, date, time} = draft;
  await api('item', {id, item: {type, amount, interest, from, to, category, date, time, memo: $('memo').value.trim()}});
  await done(date.slice(0, 7) === month ? '저장했어요' : `${Number(date.slice(5, 7))}월 거래로 저장했어요`);
});

on('kind', 'button', b => { account.kind = b.textContent; renderAccount(); });
on('sign', 'button', b => { account.sign = b.textContent; renderAccount(); });
$('accountSave').onclick = () => busy($('accountSave'), '저장하고 있어요', async () => {
  const k = account.kind, minus = k === '마이너스통장', loan = k === '대출', n = typed('balanceInput'), rate = Number($('rateInput').value.replace(',', '.') || 0);
  if (!$('balanceInput').value) throw Error('금액을 적어 주세요. 없으면 0을 적어 주세요');
  if (Number.isNaN(rate)) throw Error('금리는 4.2처럼 숫자로 적어 주세요');
  const balance = n && (loan || (minus && account.sign === '마이너스')) ? -n : n;
  await api('account', {id: account.id, keep: !!account.saved && balance === (account.cash ?? account.balance), account: {name: $('nameInput').value.trim(), kind: k, balance,
    limit: minus ? typed('limitInput') : 0, rate: minus || loan ? rate : 0, payDay: loan ? typed('payDayInput') : 0}});
  await done('저장했어요');
});

on('market', 'button', b => { holding.market = b.textContent; renderHolding(); });
$('holdingSave').onclick = () => busy($('holdingSave'), '저장하고 있어요', async () => {
  const read = id => Number($(id).value.replace(/,/g, '').trim() || 0), qty = read('qtyInput'), avg = read('avgInput'), code = $('codeInput').value.trim().toUpperCase();
  if (Number.isNaN(qty) || Number.isNaN(avg)) throw Error('수량과 가격은 숫자로 적어 주세요');
  if (!$('cashBox').hidden && !$('cashInput').value) throw Error('이 계좌의 예수금을 적어 주세요. 없으면 0을 적어 주세요');
  await api('holding', {id: holding.id, cash: typed('cashInput'), holding: {account: holding.account, code: (holding.market === '국내' ? 'KRX:' : '') + code, name: $('stockName').value.trim(), qty, avg}});
  await done('저장했어요');
});
on('alertAccounts', 'button', b => busy(b, '적고 있어요', async () => { await api('link', {id: b.dataset.id, key: notice.key}); await done('계좌를 이었어요'); }));
const ask = (action, id, title) => { removing = {action, id}; $('confirmTitle').textContent = title; $('confirm').showModal(); };
$('entryRemove').onclick = () => ask('itemDelete', draft.id, '이 거래를 삭제할까요?');
$('accountRemove').onclick = () => ask('accountDelete', account.id, '이 계좌를 삭제할까요?');
$('holdingRemove').onclick = () => ask('holdingDelete', holding.id, '이 종목을 삭제할까요?');
$('alertRemove').onclick = () => ask('alertDelete', notice.id, '이 알림을 삭제할까요?');
$('no').onclick = () => $('confirm').close();
$('yes').onclick = () => busy($('yes'), '삭제하고 있어요', async () => {
  try { await api(removing.action, {id: removing.id}); } catch (e) { $('confirm').close(); throw e; }
  await done('삭제했어요');
});

$('saveSettings').onclick = () => busy($('saveSettings'), '연결하고 있어요', async () => {
  const next = {url: $('url').value.trim(), token: $('token').value.trim()};
  if (!next.url || !next.token) throw Error('웹 앱 주소와 토큰을 모두 넣어 주세요');
  await api('list', {month}, next); // 연결되는 값만 저장한다
  cfg = next; localStorage.setItem('asset-config', JSON.stringify(cfg));
  goTab('home'); show('home'); toast('연결했어요'); await load();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && connected() && $('entry').hidden && $('account').hidden && $('holding').hidden && $('alert').hidden && $('settings').hidden) { if (!$('home').hidden) month = thisMonth(); load(); } });

try { cfg = JSON.parse(localStorage.getItem('asset-config')) || {}; } catch {}
history.replaceState({page: 'home', depth: 0}, '');
show(connected() ? 'home' : 'settings');
if (connected()) {
  // 지난번에 본 내용을 먼저 보여 주고, 그동안 새로 불러온다
  try { const last = JSON.parse(localStorage.getItem('asset-list')); if (last?.month === month) data = last; } catch {}
  render(); load();
}
navigator.serviceWorker?.register('sw.js').catch(() => {});
})();
