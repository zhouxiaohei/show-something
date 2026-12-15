(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const rate = byId('errRate');
  const calls = byId('calls');
  const format = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 });

  function updateEstimate() {
    const daily = rate.valueAsNumber * calls.valueAsNumber / 100;
    byId('errRateV').value = rate.value + '%';
    byId('callsV').value = format.format(calls.valueAsNumber) + ' 次';
    byId('accidents1').value = format.format(daily);
  }
  rate.addEventListener('input', updateEstimate);
  calls.addEventListener('input', updateEstimate);
  updateEstimate();

  const problem = byId('d1');
  const source = byId('d2');
  const tolerance = byId('d3');
  const advice = {
    in: '检查回答依据。对照界面和模型实际收到的摘要，补齐获准使用的字段和口径。用缺字段、空记录和请求失败分别验证。',
    cost: '先画出调用之间的依赖。独立任务可试同轮多调用、批量查询或自动合并。核对身份和完整率，再比较模型轮次、下游请求数和用户等待。',
    carry: '程序直接取原值。对照权威记录、查询入参和返回身份。用同名、错号仍能查到人、重复匹配和旁路补查做回归测试。',
    ok: '先试提示词和示例。在固定条件下用同一组任务重复比较，观察出错率和波动，判断剩余风险能否接受。',
    no: '把能确定的规则写成代码检查。无法唯一判断时先澄清。用正反例测试关键路径，确认其他入口也执行同样的校验。'
  };

  function updateAdvice() {
    const needsSource = problem.value === 'out';
    const needsTolerance = needsSource && source.value === 'gen';
    byId('q2row').hidden = !needsSource;
    byId('q3row').hidden = !needsTolerance;
    if (!needsSource) {
      byId('dresult').textContent = advice[problem.value] || '请先选择遇到的问题。';
    } else if (needsTolerance) {
      byId('dresult').textContent = advice[tolerance.value] || '请判断这条约束偶尔失效的后果。';
    } else {
      byId('dresult').textContent = advice[source.value] || '请先判断出错的值从哪里来。';
    }
  }
  problem.addEventListener('change', () => {
    source.value = '';
    tolerance.value = '';
    updateAdvice();
  });
  source.addEventListener('change', () => {
    tolerance.value = '';
    updateAdvice();
  });
  tolerance.addEventListener('change', updateAdvice);
  updateAdvice();
})();
