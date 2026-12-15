(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const timer = byId('time-lab');
  const chain = byId('chain-lab');
  if (!timer || !chain) return;

  // Keep related phrases together in the Chinese title at narrow widths.
  document.querySelectorAll('.article-heading h1, .deep-content h1').forEach(title => {
    const phrases = title.textContent.split(/(?=——)|(?<=，)/u);
    title.replaceChildren(...phrases.map(text => {
      const part = document.createElement('span');
      part.textContent = text;
      return part;
    }));
  });

  // Each round is sequential. The last 12 minutes are reserved for the final choice.
  const budget = 60;
  const finish = 12;
  const run = byId('run-time');
  const review = byId('check-time');
  const presets = timer.querySelectorAll('[data-times]');
  const bar = timer.querySelector('.time-bar');
  function updateTime() {
    const machine = Number(run.value);
    const person = Number(review.value);
    const perRound = machine + person;
    const rounds = Math.floor((budget - finish) / perRound);
    const spare = budget - finish - perRound * rounds;
    byId('run-value').value = machine + ' 分钟';
    byId('check-value').value = person + ' 分钟';
    byId('run-total').textContent = rounds * machine + ' 分钟';
    byId('check-total').textContent = rounds * person + ' 分钟';
    byId('time-left').textContent = spare + ' 分钟';
    for (const el of [run, review]) el.setAttribute('aria-valuetext', el.value + ' 分钟');
    presets.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.times === [machine, person].join(','))));
    bar.replaceChildren();
    function segment(kind, minutes) {
      if (!minutes) return;
      const piece = document.createElement('span');
      piece.className = kind;
      piece.style.flexGrow = minutes;
      bar.append(piece);
    }
    for (let i = 0; i < rounds; i++) {
      segment('machine', machine);
      segment('human', person);
    }
    segment('spare', spare);
    segment('finish', finish);
    const detail = spare ? '还剩 ' + spare + ' 分钟，不够再试一轮。' : '刚好用完这 48 分钟。';
    byId('time-result').textContent = rounds
      ? '每轮 ' + perRound + ' 分钟，可以完整试 ' + rounds + ' 轮。' + detail
      : '一轮要 ' + perRound + ' 分钟，48 分钟连一轮也跑不完。';
  }
  for (const slider of [run, review]) slider.addEventListener('input', updateTime);
  presets.forEach(btn => btn.addEventListener('click', () => {
    [run.value, review.value] = btn.dataset.times.split(',');
    updateTime();
  }));
  updateTime();
  timer.hidden = false;

  // This is a first-pass illustration, with independent steps and no retries.
  const steps = byId('steps');
  const accuracy = byId('accuracy');
  function updateChain() {
    const count = Number(steps.value);
    const rate = Number(accuracy.value);
    const base = 100 * 0.8 ** count;
    const improved = 100 * (rate / 100) ** count;
    const percent = value => (value > 0 && value < 0.05 ? '<0.05' : value.toFixed(1)) + '%';
    byId('steps-value').value = count + ' 步';
    byId('accuracy-value').value = rate + '%';
    steps.setAttribute('aria-valuetext', count + ' 步');
    accuracy.setAttribute('aria-valuetext', rate + '%');
    byId('base-rate').textContent = percent(base);
    byId('new-rate').textContent = percent(improved);
    byId('new-label').textContent = '每步 ' + rate + '%';
    byId('base-bar').style.width = base + '%';
    byId('new-bar').style.width = improved + '%';
    const delta = improved - base;
    const gap = delta > 0 && delta < 0.05 ? '不到 0.05' : '约 ' + delta.toFixed(1);
    byId('chain-result').textContent = rate === 80
      ? '每步的成功率一样，两条结果也相同。'
      : '连续走对 ' + count + ' 步的机会相差' + gap + ' 个百分点（按未取整的数值计算）。';
  }
  steps.addEventListener('input', updateChain);
  accuracy.addEventListener('input', updateChain);
  updateChain();
  chain.hidden = false;
})();
