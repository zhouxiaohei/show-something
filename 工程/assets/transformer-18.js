(() => {
  'use strict';
  const attention = document.querySelector('#attention-lab');
  const decode = document.querySelector('#decode-lab');
  if (!attention || !decode) return;

  const input = attention.querySelector('#query-bias');
  const rows = [...attention.querySelectorAll('[data-value]')];
  const fixed = (n, digits) => n.toFixed(digits).replace('-', '−');

  // A two-dimensional teaching example. The two keys have equal norms.
  // After scaling, the scores are (1 - t) ln 2, t ln 2, and 0.
  function updateQuery() {
    const t = Number(input.value) / 100;
    const scores = [(1 - t) * Math.LN2, t * Math.LN2, 0];
    const values = scores.map(Math.exp);
    const total = values.reduce((a, b) => a + b);
    let result = 0;
    rows.forEach((row, i) => {
      const weight = values[i] / total;
      const part = weight * Number(row.dataset.value);
      result += part;
      row.querySelector('[data-score]').textContent = fixed(scores[i], 3);
      row.querySelector('[data-share]').textContent = fixed(weight * 100, 1) + '%';
      row.querySelector('.q18-level i').style.width = (weight * 100) + '%';
      row.querySelector('[data-part]').textContent = fixed(part, 2);
    });
    const summary = t === 0.5 ? '两行的份额相同，取回的值却一正一负。' :
      t === 1 ? '“蓝”的份额最大。两项贡献刚好抵消，这一维得到 0。' :
      t === 0 ? '一半的份额给了“红”。把滑块拖到右端，看输出会怎样变化。' :
      t < 0.5 ? '“红”的匹配分数更高，混合时它的正值占得更多。' :
      '“蓝”的匹配分数更高，负值抵消了更多正值。';
    attention.querySelector('#query-result').textContent = fixed(result, 2);
    attention.querySelector('#query-note').textContent = summary;
    input.setAttribute('aria-valuetext', '红色权重' + fixed(100 * values[0] / total, 1) +
      '%，蓝色权重' + fixed(100 * values[1] / total, 1) + '%，结果' + fixed(result, 2));
  }
  input.addEventListener('input', updateQuery);
  attention.querySelector('.q18-reset').addEventListener('click', () => {
    input.value = '0';
    updateQuery();
  });
  updateQuery();
  attention.querySelectorAll('[hidden]').forEach(node => { node.hidden = false; });

  const words = ['钥匙', '在', '红', '盒', '，', '手机', '在', '蓝', '盒', '。', '钥匙', '在', '哪个', '盒', '子里', '？'];
  const answers = ['红', '盒'];
  const modes = [...decode.querySelectorAll('[data-cache]')];
  const steps = [...decode.querySelectorAll('[data-dir]')];
  const field = key => decode.querySelector('[data-field="' + key + '"]');
  let turn = 0;
  let cache = true;
  function updateDecode() {
    const prompt = words.length;
    const length = prompt + turn;
    const reused = cache && turn > 0 ? length - 1 : 0;
    const total = cache ? length : (turn + 1) * prompt + turn * (turn + 1) / 2;
    const row = words.concat(answers.slice(0, turn + 1));
    const cells = row.map((word, i) => {
      const cell = document.createElement('span');
      cell.className = i < reused ? 'past' : i < length ? 'now' : 'next';
      cell.textContent = word;
      return cell;
    });
    decode.querySelector('.q18-tape').replaceChildren(...cells);
    field('work').textContent = String(length - reused);
    field('sum').textContent = String(total);
    field('cache').textContent = String(cache ? length : 0);
    const titles = ['第 1 轮 · 读题，选出“红”', '第 2 轮 · 读入“红”，选出“盒”', '第 3 轮 · 读入“盒”，选出结束标记'];
    const summaries = [
      '处理完 16 个位置，才选出“红”。它还没有自己的键和值。',
      cache ? '只新算“红”这一个位置。它仍要走完 28 层，读取前 16 个位置的键和值。' :
        '为了选出“盒”，前面 16 个位置跟着“红”又算了一遍。',
      cache ? '三轮共新算 18 个位置。关掉缓存，看看要多算多少。' :
        '三轮共算了 16 + 17 + 18 = 51 个位置，比复用缓存多算了 33 个。'
    ];
    field('turn').textContent = titles[turn];
    field('text').textContent = summaries[turn];
    modes.forEach(button => button.setAttribute('aria-pressed', String((button.dataset.cache === 'on') === cache)));
    steps[0].disabled = turn === 0;
    steps[1].disabled = turn === answers.length;
    steps[1].textContent = ['读入“红” →', '读入“盒” →', '生成结束'][turn];
    steps[2].disabled = turn === 0 && cache;
  }
  modes.forEach(button => button.addEventListener('click', () => {
    cache = button.dataset.cache === 'on';
    updateDecode();
  }));
  steps.forEach(button => button.addEventListener('click', () => {
    const dir = Number(button.dataset.dir);
    if (dir === 0) { turn = 0; cache = true; }
    else turn = Math.max(0, Math.min(answers.length, turn + dir));
    updateDecode();
  }));
  updateDecode();
  decode.querySelector('.q18-js').hidden = false;
  decode.querySelector('.q18-fallback').hidden = true;
})();
