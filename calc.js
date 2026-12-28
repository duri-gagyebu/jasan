/* 화면에 보여 줄 합계. 서버가 준 답만 쓴다 */
const Calc = {
  sum: (list, f) => list.reduce((n, x) => n + f(x), 0),
  // 대출은 마이너스 잔액이라 모두 더하면 순자산이다
  groups(accounts) {
    const total = f => Calc.sum(accounts.filter(f), a => a.balance);
    return {cash: total(a => a.kind !== '증권' && a.balance > 0), stock: total(a => a.kind === '증권'), debt: total(a => a.kind !== '증권' && a.balance < 0), net: total(() => true)};
  },
  // 쓴 돈 = 부부 가계부의 내 지출 + 통장에서 바로 쓴 돈 + 대출 이자. 이체와 카드값은 넣지 않는다
  month(d) {
    const out = d.items.filter(x => x.type === '출금' && !d.notSpent.includes(x.category));
    return {income: Calc.sum(d.items.filter(x => x.type === '입금'), x => x.amount), spent: Calc.sum(d.ledger.items, x => x.amount) + Calc.sum(out, x => x.amount) + Calc.sum(d.items, x => x.interest)};
  },
  // 한 달 이자 = 남은 원금 × 금리 ÷ 12
  interest: (loan, amount) => Math.min(amount, Math.max(0, Math.round(-loan.balance * loan.rate / 1200)))
};
if (typeof module !== 'undefined') module.exports = Calc;
