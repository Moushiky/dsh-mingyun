/* dsh-mingyun — 命·运插件 client 半
 * 三个视图：六十四卦卜卦（铜钱法）/ 紫微排盘（iztro）/ 小六壬
 * 挂进 sidebar.right.pane.tab
 */
import { astro } from 'iztro';
import { Solar } from 'lunar-typescript';
import HEXAGRAMS from './hexagrams.json';

const YAO_NAMES = ['初', '二', '三', '四', '五', '上'];
const LINE_KIND = { 6: ['阴', true], 7: ['阳', false], 8: ['阴', false], 9: ['阳', true] };
const PALACE_ORDER = ['命宫', '兄弟', '夫妻', '子女', '财帛', '疾厄', '迁移', '交友', '官禄', '田宅', '福德', '父母'];
const SHICHEN = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const XL_NAMES = ['大安', '留连', '速喜', '赤口', '小吉', '空亡'];
const XL_INFO = {
  '大安': ['吉', '安稳平稳、身未动', '按计划推进，宜守不宜折腾'],
  '留连': ['凶', '拖延纠缠、事反复', '耐心别急，事情慢慢明朗'],
  '速喜': ['吉', '喜讯来得快、有反馈', '抓住窗口，快速行动'],
  '赤口': ['凶', '口舌是非、争执', '说话做事谨慎，沟通别冲动'],
  '小吉': ['吉', '和合小利、商量成事', '利合作协商，小步快跑'],
  '空亡': ['凶', '落空无果、音信稀', '静待时机，别硬推'],
};
const MUTAGEN_COLOR = { '禄': '#2e9e4f', '权': '#4f6ef7', '科': '#8e44ad', '忌': '#c0392b' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let React; // 由 factory 内的 require('react') 赋值（组件函数在顶层定义，闭包取不到局部 React）

/* ---------- 全局动画样式（注入一次） ---------- */
function injectMingyunStyles() {
  if (typeof document === 'undefined' || document.getElementById('tj-styles')) return;
  const style = document.createElement('style');
  style.id = 'tj-styles';
  style.textContent = [
    '@keyframes tj-fade-in { from { opacity: 0; } to { opacity: 1; } }',
    '@keyframes tj-slide-up { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }',
    '@keyframes tj-line-in { from { opacity: 0; transform: scaleX(0.4); } to { opacity: 1; transform: scaleX(1); } }',
    '@keyframes tj-palace-in { from { opacity: 0; transform: scale(0.85); } to { opacity: 1; transform: scale(1); } }',
    '@keyframes tj-coin-flip { 0% { transform: rotateX(0deg) scale(1); } 50% { transform: rotateX(180deg) scale(1.15); } 100% { transform: rotateX(360deg) scale(1); } }',
    '@keyframes tj-pulse-ring { 0% { box-shadow: 0 0 0 0 rgba(192,57,43,.45); } 70% { box-shadow: 0 0 0 12px rgba(192,57,43,0); } 100% { box-shadow: 0 0 0 0 rgba(192,57,43,0); } }',
    '@keyframes tj-spin-slow { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }',
    '@keyframes tj-twinkle { 0%, 100% { opacity: .35; } 50% { opacity: 1; } }',
    '@keyframes tj-shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }',
    '@keyframes tj-pop { 0% { transform: scale(.7); opacity: 0; } 60% { transform: scale(1.06); } 100% { transform: scale(1); opacity: 1; } }',
  ].join('\n');
  document.head.appendChild(style);
}

/* ---------- 通用小组件 ---------- */
function Section({ title, children }) {
  return React.createElement('div', { style: { marginBottom: 14 } },
    React.createElement('div', { style: { fontWeight: 600, fontSize: 13, marginBottom: 6 } }, title),
    children);
}
function P({ children, style }) {
  return React.createElement('p', { style: { margin: '4px 0', fontSize: 13, lineHeight: 1.6, ...style } }, children);
}
function Btn({ children, onClick, disabled, primary }) {
  return React.createElement('button', {
    onClick, disabled,
    style: {
      padding: '6px 14px', borderRadius: 8, cursor: disabled ? 'default' : 'pointer',
      border: '1px solid ' + (primary ? '#4f6ef7' : '#ccc'),
      background: primary ? '#4f6ef7' : 'transparent', color: primary ? '#fff' : 'inherit',
      fontSize: 13, opacity: disabled ? 0.5 : 1,
    },
  }, children);
}
function Input({ value, onChange, placeholder, type }) {
  return React.createElement('input', {
    value, onChange: (e) => onChange(e.target.value), placeholder, type: type || 'text',
    style: { padding: '6px 8px', borderRadius: 8, border: '1px solid #ccc', fontSize: 13, width: '100%', boxSizing: 'border-box' },
  });
}
function Select({ value, onChange, options }) {
  return React.createElement('select', {
    value, onChange: (e) => onChange(e.target.value),
    style: { padding: '6px 8px', borderRadius: 8, border: '1px solid #ccc', fontSize: 13, width: '100%' },
  }, options.map((o) => React.createElement('option', { key: o.value, value: o.value }, o.label)));
}

/* ---------- 卦爻图 ---------- */
function HexagramLines({ pattern, changing }) {
  // pattern: char[0]=初爻 … char[5]=上爻；自上而下画
  const rows = [];
  for (let i = 5; i >= 0; i--) {
    const isYang = pattern[i] === '1';
    const isChanging = changing && changing.includes(i);
    const bar = { height: 10, background: '#333', borderRadius: 2 };
    let lineEl;
    if (isYang) {
      lineEl = React.createElement('div', { style: { ...bar, width: '100%' } });
    } else {
      lineEl = React.createElement('div', { style: { display: 'flex', width: '100%', gap: 8 } },
        React.createElement('div', { style: { ...bar, width: 'calc(50% - 4px)' } }),
        React.createElement('div', { style: { ...bar, width: 'calc(50% - 4px)' } }));
    }
    rows.push(React.createElement('div', {
      key: i,
      style: {
        display: 'flex', alignItems: 'center', gap: 8, padding: '3px 6px',
        background: isChanging ? '#fff3cd' : 'transparent', borderRadius: 4,
        animation: 'tj-line-in .45s both',
        animationDelay: (i * 120) + 'ms',
        transformOrigin: 'left center',
      },
    },
      React.createElement('span', { style: { width: 34, fontSize: 12, color: '#666' } }, YAO_NAMES[i] + '爻'),
      React.createElement('div', { style: { flex: 1 } }, lineEl),
      React.createElement('span', { style: { width: 44, fontSize: 12, color: isChanging ? '#c0392b' : '#888' } },
        isChanging ? '变爻' : (isYang ? '阳' : '阴'))));
  }
  return React.createElement('div', { style: { maxWidth: 320 } }, rows);
}

/* ---------- 卜卦视图 ---------- */
function CastView() {
  const [question, setQuestion] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState(null); // {lines, pattern, base, target, changing, castTime}
  const [coinLog, setCoinLog] = React.useState([]);
  const [castingYao, setCastingYao] = React.useState(null);

  async function doCast() {
    setBusy(true); setResult(null); setCoinLog([]);
    const lines = [];
    for (let i = 0; i < 6; i++) {
      setCastingYao(i);
      const coins = [0, 1, 2].map(() => (Math.random() < 0.5 ? 3 : 2));
      const total = coins.reduce((a, b) => a + b, 0);
      await sleep(360);
      lines.push(total);
      setCoinLog((prev) => [...prev, { yao: YAO_NAMES[i], coins, total }]);
    }
    setCastingYao(null);
    const pattern = lines.map((v) => (LINE_KIND[v][0] === '阳' ? '1' : '0')).join('');
    const byPattern = {};
    for (const h of HEXAGRAMS) byPattern[h.guaXiang] = h;
    const base = byPattern[pattern];
    const changing = lines.map((v, i) => (LINE_KIND[v][1] ? i : -1)).filter((i) => i >= 0);
    let target = null;
    if (changing.length) {
      const cp = pattern.split('');
      for (const i of changing) cp[i] = cp[i] === '1' ? '0' : '1';
      target = byPattern[cp.join('')] || null;
    }
    setResult({ lines, pattern, base, target, changing, castTime: new Date(), question });
    setBusy(false);
  }

  const yangCount = result ? result.pattern.split('').filter((c) => c === '1').length : 0;
  return React.createElement('div', { style: { animation: 'tj-fade-in .3s both' } },
    React.createElement('div', { style: { display: 'flex', gap: 8, marginBottom: 10 } },
      React.createElement(Input, { value: question, onChange: setQuestion, placeholder: '所问之事（一事一卜）' }),
      React.createElement(Btn, { onClick: doCast, disabled: busy, primary: true }, busy ? '掷中…' : '卜一卦')),
    busy && castingYao !== null && React.createElement('div', { style: { marginBottom: 10, padding: 12, borderRadius: 10, background: '#faf7ef', border: '1px solid #e8dcc0', textAlign: 'center' } },
      React.createElement('div', { style: { fontSize: 13, marginBottom: 8 } }, '正在掷 ' + YAO_NAMES[castingYao] + '爻…'),
      React.createElement('div', { style: { display: 'flex', gap: 10, justifyContent: 'center' } },
        [0, 1, 2].map((k) => React.createElement('div', {
          key: k,
          style: {
            width: 44, height: 44, borderRadius: '50%',
            background: 'radial-gradient(circle at 35% 30%, #fff8e1, #e8c97a 60%, #b8860b)',
            border: '2px solid #8a6d1f', color: '#7a5c00', fontWeight: 700, fontSize: 18,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            animation: 'tj-coin-flip .36s ease-in-out infinite',
            animationDelay: (k * 0.08) + 's',
          },
        }, '●')))),
    coinLog.length > 0 && React.createElement('div', { style: { marginBottom: 10, fontSize: 12, color: '#666' } },
      coinLog.map((c, i) => React.createElement('div', { key: i, style: { animation: 'tj-slide-up .3s both', animationDelay: (i * 0.1) + 's' } },
        c.yao + '爻：' + c.coins.map((x) => (x === 3 ? '正' : '反')).join('') + ' = ' + c.total))),
    result && React.createElement('div', { style: { animation: 'tj-slide-up .45s both' } },
      result.question && React.createElement(P, { style: { fontWeight: 600 } }, '所问：' + result.question),
      React.createElement(P, null, '起卦时间：' + result.castTime.toLocaleString('zh-CN') + '（以此为锚：初爻=起卦前，二爻=当下，三爻=近期，四爻=中期，五爻=后期，上爻=终局）'),
      React.createElement(Section, { title: '本卦：' + result.base.number + '. ' + result.base.name + '（' + result.base.ke_xiang + '）' },
        React.createElement(HexagramLines, { pattern: result.pattern, changing: result.changing }),
        React.createElement('div', { style: { margin: '8px 0' } },
          React.createElement('div', { style: { display: 'flex', height: 12, borderRadius: 6, overflow: 'hidden', border: '1px solid #ddd' } },
            React.createElement('div', { style: { width: (yangCount / 6 * 100) + '%', background: '#c0392b' } }),
            React.createElement('div', { style: { flex: 1, background: '#4f6ef7' } })),
          React.createElement('div', { style: { fontSize: 12, color: '#666', marginTop: 4 } },
            '阴阳配比：阳爻 ' + yangCount + ' / 阴爻 ' + (6 - yangCount) + '（红=阳爻，蓝=阴爻）')),
        React.createElement(P, null, '图中所见：' + result.base.tu_zhong_suo_jian),
        React.createElement(P, null, '卦辞：' + result.base.guaCi),
        result.base.tuanZhuan && React.createElement(P, null, '彖传：' + result.base.tuanZhuan),
        result.base.xiangZhuan && React.createElement(P, null, '大象传：' + result.base.xiangZhuan),
        React.createElement(P, null, '卦图象解：' + result.base.gua_tu_xiang_jie)),
      React.createElement(Section, { title: '六爻爻辞（自初爻起）' },
        result.base.yaoCi.map((y, i) => React.createElement(P, { key: i, style: result.changing.includes(i) ? { color: '#c0392b', fontWeight: 600 } : null },
          y.position + (result.changing.includes(i) ? ' ★变爻' : '') + '：' + y.content))),
      result.target && React.createElement(Section, { title: '之卦：' + result.target.number + '. ' + result.target.name },
        React.createElement(P, null, '之卦卦辞：' + result.target.guaCi),
        result.target.xiangZhuan && React.createElement(P, null, '之卦大象传：' + result.target.xiangZhuan)),
      !result.target && React.createElement(P, null, '六爻皆静，无变爻——以本卦卦辞为准。'),
      React.createElement(P, { style: { color: '#888' } }, '提示：一事一卜，问了要听，别重复卜。')));
}

/* 把星曜名按整词折行，避免被压扁 */
function wrapTokens(tokens, maxChars) {
  const lines = []; let cur = '';
  for (const t of tokens) {
    if (cur === '') cur = t;
    else if ((cur + ' ' + t).length <= maxChars) cur += ' ' + t;
    else { lines.push(cur); cur = t; }
  }
  if (cur) lines.push(cur);
  return lines;
}

/* ---------- 紫微排盘视图 ---------- */
function ZiweiChartSVG({ chart, zoom }) {
  const [selected, setSelected] = React.useState(null);
  const [showFly, setShowFly] = React.useState(false);
  const W = 680, H = 680, ORIGIN = 10, CELL = 162, GAP = 4, STEP = CELL + GAP;
  const byName = {};
  for (const p of chart.palaces) byName[p.name] = p;
  const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  const TRINES = [['申', '子', '辰'], ['巳', '酉', '丑'], ['寅', '午', '戌'], ['亥', '卯', '未']];
  // iztro(zh-CN) 称“仆役”，PALACE_ORDER 里写的是同义的“交友”
  const aliasOf = (n) => (n === '交友' ? '仆役' : (n === '仆役' ? '交友' : n));
  // 正方形盘：命宫在右上角，逆时针排十二宫；中央 2×2 为信息区
  const POS = [
    [0, 3], [0, 2], [0, 1], [0, 0],
    [1, 0], [2, 0], [3, 0], [3, 1],
    [3, 2], [3, 3], [2, 3], [1, 3],
  ];
  const els = [];
  // 外框
  els.push(React.createElement('rect', { key: '__frame', x: ORIGIN - 4, y: ORIGIN - 4, width: 4 * CELL + 3 * GAP + 8, height: 4 * CELL + 3 * GAP + 8, rx: 10, fill: 'none', stroke: '#c9a227', strokeWidth: 2 }));
  // 中央信息区（2×2），带对角线
  const cx0 = ORIGIN + STEP, cy0 = ORIGIN + STEP, cw = 2 * CELL + GAP;
  els.push(React.createElement('rect', { key: '__center', x: cx0, y: cy0, width: cw, height: cw, rx: 8, fill: '#fdf6e3', stroke: '#c9a227', strokeWidth: 1.5 }));
  els.push(React.createElement('line', { key: '__diag1', x1: cx0, y1: cy0, x2: cx0 + cw, y2: cy0 + cw, stroke: '#c9a227', strokeWidth: 1, opacity: 0.45 }));
  els.push(React.createElement('line', { key: '__diag2', x1: cx0 + cw, y1: cy0, x2: cx0, y2: cy0 + cw, stroke: '#c9a227', strokeWidth: 1, opacity: 0.45 }));
  const ccx = cx0 + cw / 2, ccy = cy0 + cw / 2;
  const centerLines = [
    chart.chineseDate,
    '命主：' + chart.soul + '　身主：' + chart.body,
    '农历：' + chart.lunarDate,
    '生肖：' + chart.zodiac + '　' + chart.sign,
    chart.fiveElementsClass ? '五行局：' + chart.fiveElementsClass : '',
  ].filter(Boolean);
  centerLines.forEach((t, i) => {
    els.push(React.createElement('text', { key: '__ct' + i, x: ccx, y: ccy - (centerLines.length - 1) * 13 + i * 26, textAnchor: 'middle', fontSize: 13, fontWeight: i === 0 ? 700 : 400, fill: '#333' }, t));
  });
  // 十二宫格
  const cellCenters = {};
  const branchToName = {};
  const selBranch = selected && byName[selected] ? byName[selected].earthlyBranch : null;
  const selGroup = selBranch ? TRINES.find((g) => g.includes(selBranch)) : null;
  const selOpp = selBranch ? BRANCHES[(BRANCHES.indexOf(selBranch) + 6) % 12] : null;
  PALACE_ORDER.forEach((name, idx) => {
    const p = byName[name] || byName[aliasOf(name)];
    if (!p) return;
    const [row, col] = POS[idx];
    const x = ORIGIN + col * STEP, y = ORIGIN + row * STEP;
    cellCenters[p.name] = { x: x + CELL / 2, y: y + CELL / 2 };
    branchToName[p.earthlyBranch] = p.name;
    const isLife = p.name === '命宫', isBody = p.isBodyPalace;
    const isSel = selected === p.name;
    const inSF = !!(selGroup && selGroup.includes(p.earthlyBranch)) || p.earthlyBranch === selOpp;
    const g = [];
    g.push(React.createElement('rect', { key: 'r', x, y, width: CELL, height: CELL, rx: 6,
      fill: isSel ? '#ffe9c7' : (isLife ? '#fff3cd' : (isBody ? '#e8f4ff' : '#f7f7f7')),
      stroke: isSel ? '#e67e22' : (inSF ? '#c9a227' : (isLife ? '#c0392b' : (isBody ? '#4f6ef7' : '#bbb'))),
      strokeWidth: isSel ? 3 : (inSF ? 2.5 : (isLife || isBody ? 2 : 1)) }));
    g.push(React.createElement('text', { key: 'n', x: x + 8, y: y + 19, fontSize: 13.5, fontWeight: 700, fill: '#222' },
      name + (isLife ? '（命）' : '') + (isBody ? '（身）' : '')));
    g.push(React.createElement('text', { key: 's', x: x + CELL - 8, y: y + 19, textAnchor: 'end', fontSize: 11, fill: '#8a6d1f' },
      p.heavenlyStem + p.earthlyBranch));
    let ty = y + 40;
    (p.majorStars || []).forEach((s, si) => {
      g.push(React.createElement('text', { key: 'mj' + si, x: x + CELL / 2, y: ty, textAnchor: 'middle', fontSize: 12.5, fontWeight: 700,
        fill: s.mutagen ? MUTAGEN_COLOR[s.mutagen] : '#c0392b' },
        s.name + (s.mutagen ? '·' + s.mutagen : '')));
      ty += 19;
    });
    if ((p.minorStars || []).length) {
      ty += 2;
      wrapTokens(p.minorStars.map((s) => s.name), 11).slice(0, 3).forEach((ln, li) => {
        g.push(React.createElement('text', { key: 'mn' + li, x: x + CELL / 2, y: ty, textAnchor: 'middle', fontSize: 10, fill: '#666' }, ln));
        ty += 13;
      });
    }
    if (p.decadal) {
      g.push(React.createElement('text', { key: 'dc', x: x + CELL / 2, y: y + CELL - 8, textAnchor: 'middle', fontSize: 9.5, fill: '#999' },
        '大限 ' + p.decadal.range[0] + '-' + p.decadal.range[1] + '岁'));
    }
    els.push(React.createElement('g', { key: name, onClick: () => setSelected(selected === p.name ? null : p.name), style: { cursor: 'pointer', animation: 'tj-palace-in .5s both', animationDelay: (idx * 80) + 'ms', transformBox: 'fill-box', transformOrigin: 'center' } }, g));
  });
  // 三方四正 overlay：选中宫 → 三合二宫连成三角 + 对宫虚线
  if (selected && byName[selected] && selGroup) {
    const triNames = [selected].concat(selGroup.filter((b) => b !== selBranch).map((b) => branchToName[b])).filter((n) => n && cellCenters[n]);
    for (let i = 0; i < triNames.length; i++) {
      const a = cellCenters[triNames[i]], b = cellCenters[triNames[(i + 1) % triNames.length]];
      els.push(React.createElement('line', { key: '__sf' + i, x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: '#e67e22', strokeWidth: 2.5, opacity: 0.85, strokeLinecap: 'round' }));
    }
    const oppName = branchToName[selOpp];
    if (oppName && cellCenters[oppName]) {
      const a = cellCenters[selected], b = cellCenters[oppName];
      els.push(React.createElement('line', { key: '__opp', x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: '#e67e22', strokeWidth: 2, opacity: 0.7, strokeDasharray: '6 5' }));
    }
  }
  // 飞星：年干宫 → 各四化星所在宫（可开关）
  const yearStem = (chart.chineseDate || '').charAt(0);
  const yearPalace = (chart.palaces || []).find((p) => p.heavenlyStem === yearStem);
  if (showFly && yearPalace && cellCenters[yearPalace.name]) {
    const from = cellCenters[yearPalace.name];
    els.push(React.createElement('defs', { key: '__defs' },
      Object.keys(MUTAGEN_COLOR).map((k) => React.createElement('marker', {
        key: 'mk' + k, id: 'tj-arrow-' + k, markerWidth: 8, markerHeight: 8, refX: 6, refY: 3, orient: 'auto',
      }, React.createElement('path', { d: 'M0,0 L0,6 L7,3 z', fill: MUTAGEN_COLOR[k] })))));
    chart.palaces.forEach((p) => {
      (p.majorStars || []).forEach((s) => {
        if (!s.mutagen || !cellCenters[p.name]) return;
        const to = cellCenters[p.name];
        if (to.x === from.x && to.y === from.y) return;
        els.push(React.createElement('line', { key: '__fly' + p.name + s.name, x1: from.x, y1: from.y, x2: to.x, y2: to.y,
          stroke: MUTAGEN_COLOR[s.mutagen], strokeWidth: 1.6, opacity: 0.55, strokeDasharray: '5 4', markerEnd: 'url(#tj-arrow-' + s.mutagen + ')' }));
      });
    });
  }
  return React.createElement('div', null,
    React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 } },
      React.createElement('span', { style: { fontSize: 12, color: '#888' } },
        selected ? '已选「' + selected + '」三方四正 · 再点一次取消' : '点击任意宫位，看它的三方四正（三角＋对宫）'),
      React.createElement('label', { style: { fontSize: 12, cursor: 'pointer' }, title: '飞星派用法：把生年四化（禄/权/科/忌）从年干宫飞入十二宫，虚线箭头表示四化星落入哪些宫' },
        React.createElement('input', { type: 'checkbox', checked: showFly, onChange: (e) => setShowFly(e.target.checked) }), ' 飞星（四化入宫）')),
    React.createElement('svg', { viewBox: '0 0 ' + W + ' ' + H, style: { width: '100%', maxWidth: zoom ? 'none' : 680, height: 'auto' } }, els));
}

/* ---------- 紫微大限时间轴 ---------- */
/* ---------- AI 解读：把命盘序列化成文本，经宿主端 /api/mingyun/llm 代理问本地 oMLX ---------- */
function chartToContext(chart) {
  if (!chart) return '';
  const L = [];
  L.push('【紫微斗数命盘】');
  L.push('公历：' + chart.solarDate + '；农历：' + chart.lunarDate);
  L.push('四柱干支：' + chart.chineseDate);
  L.push('命主：' + chart.soul + '；身主：' + chart.body + '；五行局：' + (chart.fiveElementsClass || ''));
  L.push('生肖：' + chart.zodiac + '；星座：' + chart.sign);
  L.push('十二宫（宫名 干支 [大限] 主星 辅星）：');
  for (const p of (chart.palaces || [])) {
    const major = (p.majorStars || []).map((s) => s.name + (s.mutagen ? '(' + s.mutagen + ')' : '')).join('、') || '空宫';
    const minor = (p.minorStars || []).map((s) => s.name).join('、');
    const dec = p.decadal && p.decadal.range ? p.decadal.range[0] + '-' + p.decadal.range[1] + '岁' : '';
    L.push('  ' + p.name + ' ' + p.heavenlyStem + p.earthlyBranch + ' [' + dec + '] 主星：' + major + (minor ? '；辅星：' + minor : ''));
  }
  return L.join('\n');
}

const MY_MODELS = [
  { value: 'Qwen4-35B-A3B-oQ4e-mtp', label: 'Qwen4-35B（默认）' },
  { value: 'Muse-Glimmer-1.5-30B-Uncensored-MLX-4bit', label: 'Muse-Glimmer-30B' },
];

function useMingyunAi(chart) {
  const [messages, setMessages] = React.useState([]);
  const [input, setInput] = React.useState('');
  const [model, setModel] = React.useState(MY_MODELS[0].value);
  const [loading, setLoading] = React.useState(false);
  const [err, setErr] = React.useState('');
  const ctxText = chartToContext(chart);

  async function ask(userText) {
    if (!userText || !userText.trim() || loading) return;
    setLoading(true); setErr('');
    const sys = '你是紫微斗数命理专家，熟悉三合派与飞星派。以下是用户的命盘数据，请据此用中文回答，条理清晰、客观温和，不要编造命盘里没有的星曜，结尾注明"仅供娱乐参考"。\n\n' + ctxText;
    const payload = [
      { role: 'system', content: sys },
      ...messages.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: userText },
    ];
    try {
      const r = await fetch('/api/mingyun/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: payload, model: model, max_tokens: 3000 }),
      });
      const data = await r.json();
      if (data.error) throw new Error(data.error.message || 'API 错误');
      const msg = data.choices && data.choices[0] && data.choices[0].message;
      const reply = msg && msg.content ? msg.content : '';
      setMessages((prev) => [...prev, { role: 'user', content: userText }, { role: 'assistant', content: (reply || '').trim() || '(模型未返回正文)' }]);
    } catch (e) {
      setErr(String((e && e.message) || e));
    }
    setLoading(false);
  }

  function send() {
    const t = input.trim();
    if (!t || loading) return;
    setInput('');
    ask(t);
  }
  function clear() { setMessages([]); setErr(''); setInput(''); }

  return { messages, input, setInput, model, setModel, loading, err, ask, send, clear };
}

function AiPanel({ ai }) {
  const { messages, input, setInput, model, setModel, loading, err, ask, send } = ai;
  return React.createElement('div', { style: { marginTop: 14, borderTop: '1px solid #eee', paddingTop: 12 } },
    React.createElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 } },
      React.createElement('span', { style: { fontWeight: 600, fontSize: 13 } }, 'AI 解读（本地模型）'),
      React.createElement('select', {
        value: model, onChange: (e) => setModel(e.target.value),
        style: { fontSize: 12, padding: '3px 6px', borderRadius: 6, border: '1px solid #ccc', background: 'transparent', color: 'inherit' },
      }, MY_MODELS.map((m) => React.createElement('option', { key: m.value, value: m.value }, m.label)))),
    React.createElement('div', { style: { display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' } },
      React.createElement(Btn, { onClick: () => ask('请对这个命盘做整体解读：命格特点、事业、财运、感情、健康各一段，简明扼要。'), disabled: loading }, loading ? '思考中…' : '整体解读'),
      React.createElement(Btn, { onClick: () => ask('请重点分析命宫及其三方四正（财帛宫、官禄宫、迁移宫）的星曜组合，说明命格高低与注意事项。'), disabled: loading }, '命宫三方四正')),
    messages.length > 0 && React.createElement('div', { style: { maxHeight: 320, overflowY: 'auto', marginBottom: 8, padding: '2px' } },
      messages.map((m, i) => React.createElement('div', {
        key: i,
        style: { margin: '6px 0', padding: '8px 10px', borderRadius: 8, background: m.role === 'user' ? '#eef2fe' : '#f7f7f7', fontSize: 13, lineHeight: 1.65, whiteSpace: 'pre-wrap', wordBreak: 'break-word', animation: 'tj-slide-up .3s both' },
      },
        React.createElement('div', { style: { fontSize: 11, color: '#888', marginBottom: 2 } }, m.role === 'user' ? '我' : 'AI'),
        m.content))),
    err && React.createElement(P, { style: { color: '#c0392b' } }, '调用失败：' + err),
    React.createElement('div', { style: { display: 'flex', gap: 8, alignItems: 'flex-end' } },
      React.createElement('textarea', {
        value: input, onChange: (e) => setInput(e.target.value),
        placeholder: '追问，例如"35-44 岁大限怎么样"…（Enter 发送，Shift+Enter 换行）',
        onKeyDown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } },
        rows: 2,
        style: { flex: 1, boxSizing: 'border-box', padding: '6px 8px', borderRadius: 8, border: '1px solid #ccc', fontSize: 13, resize: 'vertical', fontFamily: 'inherit', background: 'transparent', color: 'inherit' },
      }),
      React.createElement(Btn, { onClick: send, disabled: loading || !input.trim(), primary: true }, '发送')));
}

function DecadalTimeline({ chart, onAsk }) {
  const rows = (chart.palaces || []).map((p) => ({ name: p.name, range: p.decadal && p.decadal.range }))
    .filter((r) => r.range && r.range[1] > r.range[0])
    .sort((a, b) => a.range[0] - b.range[0]);
  if (!rows.length) return null;
  return React.createElement('div', { style: { marginTop: 14 } },
    React.createElement('div', { style: { fontWeight: 600, fontSize: 13, marginBottom: 8 } }, '十二宫大限时间轴（年龄 0–120 岁）' + (onAsk ? ' · 点任一行让 AI 解读该大限' : '')),
    rows.map((r, i) => {
      const isLife = r.name === '命宫';
      return React.createElement('div', {
        key: r.name,
        onClick: onAsk ? () => onAsk(r) : undefined,
        title: onAsk ? '让 AI 解读 ' + r.range[0] + '–' + r.range[1] + ' 岁（' + r.name + '）大限' : undefined,
        style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, animation: 'tj-slide-up .4s both', animationDelay: (i * 60) + 'ms', cursor: onAsk ? 'pointer' : 'default', padding: '2px 4px', borderRadius: 6 },
      },
        React.createElement('span', { style: { width: 52, fontSize: 12, textAlign: 'right' } }, r.name),
        React.createElement('div', { style: { flex: 1, height: 14, background: '#eee', borderRadius: 7, position: 'relative' } },
          React.createElement('div', { style: {
            position: 'absolute', top: 2, bottom: 2, borderRadius: 5,
            left: (r.range[0] / 120 * 100) + '%', width: ((r.range[1] - r.range[0]) / 120 * 100) + '%',
            background: isLife ? '#c0392b' : '#4f6ef7', opacity: isLife ? 1 : 0.75,
          } })),
        React.createElement('span', { style: { width: 74, fontSize: 11, color: '#666' } }, r.range[0] + '–' + r.range[1] + '岁'));
    }),
    React.createElement('div', { style: { display: 'flex', marginLeft: 60, marginRight: 82, justifyContent: 'space-between', fontSize: 11, color: '#999' } },
      ['0', '30', '60', '90', '120'].map((t) => React.createElement('span', { key: t }, t + '岁'))));
}

function ZiweiView() {
  const [date, setDate] = React.useState('1990-01-01'); // 中性默认值，用户自行填写
  const [hourIdx, setHourIdx] = React.useState('4'); // 0=早子 1=丑 … 4=辰
  const [gender, setGender] = React.useState('male');
  const [useLunar, setUseLunar] = React.useState(false);
  const [chart, setChart] = React.useState(null);
  const [err, setErr] = React.useState('');
  const [zoom, setZoom] = React.useState(false);
  const ai = useMingyunAi(chart);

  function doChart() {
    try {
      const h = parseInt(hourIdx, 10);
      const c = useLunar
        ? astro.byLunar(date, h, gender, false, true, 'zh-CN')
        : astro.bySolar(date, h, gender, true, 'zh-CN');
      setChart(c); setErr(''); ai.clear();
    } catch (e) { setErr(String(e && e.message ? e.message : e)); setChart(null); }
  }

  const hourOptions = [];
  const labels = ['早子时(23-1)', '丑时(1-3)', '寅时(3-5)', '卯时(5-7)', '辰时(7-9)', '巳时(9-11)', '午时(11-13)', '未时(13-15)', '申时(15-17)', '酉时(17-19)', '戌时(19-21)', '亥时(21-23)', '晚子时(23-1次日)'];
  labels.forEach((l, i) => hourOptions.push({ value: String(i), label: l }));

  return React.createElement('div', { style: { animation: 'tj-fade-in .3s both' } },
    React.createElement('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 } },
      React.createElement('div', null,
        React.createElement('div', { style: { fontSize: 12, marginBottom: 4 } }, useLunar ? '农历日期' : '公历日期'),
        React.createElement(Input, { value: date, onChange: setDate, placeholder: 'YYYY-MM-DD' })),
      React.createElement('div', null,
        React.createElement('div', { style: { fontSize: 12, marginBottom: 4 } }, '时辰'),
        React.createElement(Select, { value: hourIdx, onChange: setHourIdx, options: hourOptions }))),
    React.createElement('div', { style: { display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center' } },
      React.createElement('label', { style: { fontSize: 13 } },
        React.createElement('input', {
          type: 'checkbox', checked: useLunar,
          onChange: (e) => setUseLunar(e.target.checked),
        }), ' 按农历输入'),
      React.createElement('label', { style: { fontSize: 13 } },
        React.createElement('input', {
          type: 'radio', name: 'tj-gender', checked: gender === 'male',
          onChange: () => setGender('male'),
        }), ' 男'),
      React.createElement('label', { style: { fontSize: 13 } },
        React.createElement('input', {
          type: 'radio', name: 'tj-gender', checked: gender === 'female',
          onChange: () => setGender('female'),
        }), ' 女'),
      React.createElement(Btn, { onClick: doChart, primary: true }, '排盘')),
    err && React.createElement(P, { style: { color: '#c0392b' } }, '排盘失败：' + err),
    chart && React.createElement('div', { style: { animation: 'tj-slide-up .4s both' } },
      React.createElement('div', { style: { textAlign: 'right', marginBottom: 4 } },
        React.createElement(Btn, { onClick: () => setZoom(true) }, '放大查看')),
      React.createElement(ZiweiChartSVG, { chart }),
      React.createElement(DecadalTimeline, { chart, onAsk: (r) => ai.ask('请详细解读此命盘大限 ' + r.range[0] + '–' + r.range[1] + ' 岁（走' + r.name + '宫）的运势：这十年总体走向、事业、财运、感情、健康，以及需要留意的年份。') }),
      React.createElement('div', { style: { display: 'flex', gap: 14, fontSize: 12, marginTop: 8 } },
        [['禄', '化禄'], ['权', '化权'], ['科', '化科'], ['忌', '化忌']].map(([k, label]) =>
          React.createElement('span', { key: k, style: { display: 'inline-flex', alignItems: 'center', gap: 4 } },
            React.createElement('span', { style: { display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: MUTAGEN_COLOR[k] } }),
            label)))),
      React.createElement(AiPanel, { ai }),
    zoom && chart && React.createElement('div', {
      onClick: () => setZoom(false),
      style: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 12 },
    },
      React.createElement('div', { onClick: (e) => e.stopPropagation(), style: { background: '#fff', borderRadius: 12, padding: 14, width: 'min(94vw, 88vh)', animation: 'tj-pop .3s both' } },
        React.createElement(ZiweiChartSVG, { chart, zoom: true }),
        React.createElement('div', { style: { textAlign: 'center', fontSize: 12, color: '#888', marginTop: 6 } }, '点击背景任意处关闭'))));
}

/* ---------- 小六壬视图 ---------- */
/* 左手掌诀：拇指在左（手背视角的左手）；大安=食指根、留连=食指尖、速喜=中指尖、赤口=无名指尖、小吉=无名指根、空亡=中指根 */
function XiaoLiuRenHand({ result }) {
  const W = 360, H = 440;
  const ORDER = XL_NAMES; // 大安 留连 速喜 赤口 小吉 空亡（掐算顺序）
  // 六神落指（左手手背视角：从左到右 拇指→食指→中指→无名指→小指）
  const POS = {
    '大安': { x: 143, y: 240 }, '留连': { x: 134, y: 124 },
    '速喜': { x: 177, y: 104 }, '赤口': { x: 217, y: 130 },
    '小吉': { x: 208, y: 240 }, '空亡': { x: 177, y: 240 },
  };
  const colorOf = (name) => {
    const i = ORDER.indexOf(name);
    return i === result.hourPalace ? '#c0392b' : (i === result.dayPalace ? '#e8a33d' : (i === result.monthPalace ? '#4f6ef7' : '#f7ecd0'));
  };
  const tagOf = (name) => {
    const i = ORDER.indexOf(name);
    return i === result.hourPalace ? '时宫★' : (i === result.dayPalace ? '日宫' : (i === result.monthPalace ? '月宫' : ''));
  };
  const skin = '#f8dfc0', outline = '#d0a060';
  const els = [];
  // 五指（粗圆头线：先描边层后肤色层）——左手手背视角，拇指甩向左侧
  const fingers = [
    { key: 'pinky', x1: 239, y1: 264, x2: 254, y2: 188, w: 23 },
    { key: 'ring', x1: 208, y1: 260, x2: 217, y2: 118, w: 26 },
    { key: 'middle', x1: 177, y1: 258, x2: 177, y2: 92, w: 26 },
    { key: 'index', x1: 146, y1: 260, x2: 134, y2: 110, w: 26 },
    { key: 'thumb', x1: 114, y1: 298, x2: 63, y2: 226, w: 28 },
  ];
  fingers.forEach((f) => {
    els.push(React.createElement('line', { key: 'o' + f.key, x1: f.x1, y1: f.y1, x2: f.x2, y2: f.y2, stroke: outline, strokeWidth: f.w + 4, strokeLinecap: 'round' }));
    els.push(React.createElement('line', { key: 's' + f.key, x1: f.x1, y1: f.y1, x2: f.x2, y2: f.y2, stroke: skin, strokeWidth: f.w, strokeLinecap: 'round' }));
  });
  // 手腕 + 手掌
  els.push(React.createElement('rect', { key: 'wrist', x: 138, y: 350, width: 82, height: 56, rx: 24, fill: skin, stroke: outline, strokeWidth: 2 }));
  els.push(React.createElement('rect', { key: 'palm', x: 101, y: 252, width: 160, height: 116, rx: 44, fill: skin, stroke: outline, strokeWidth: 2 }));
  // 掐算环（虚线，箭头指示 大安→留连→速喜→赤口→小吉→空亡 循环）
  const ringD = 'M' + ORDER.map((n) => POS[n].x + ',' + POS[n].y).join(' L') + ' Z';
  els.push(React.createElement('defs', { key: 'ringdefs' },
    React.createElement('marker', { id: 'tj-ring-arrow', markerWidth: 8, markerHeight: 8, refX: 5, refY: 3, orient: 'auto' },
      React.createElement('path', { d: 'M0,0 L0,6 L7,3 z', fill: '#c9a227' }))));
  els.push(React.createElement('path', { key: 'ring', d: ringD, fill: 'none', stroke: '#c9a227', strokeWidth: 1.5, strokeDasharray: '4 5', opacity: 0.8, markerMid: 'url(#tj-ring-arrow)' }));
  // 六神位置
  ORDER.forEach((name, i) => {
    const p = POS[name];
    const fill = colorOf(name);
    const tc = fill === '#f7ecd0' ? '#333' : '#fff';
    const isHour = i === result.hourPalace;
    els.push(React.createElement('g', { key: name, style: { animation: isHour ? 'tj-pulse-ring 1.6s ease-out infinite' : 'tj-pop .45s both', animationDelay: isHour ? undefined : (i * 90) + 'ms', transformBox: 'fill-box', transformOrigin: 'center' } },
      React.createElement('circle', { cx: p.x, cy: p.y, r: 15, fill, stroke: isHour ? '#8e2418' : '#c9a227', strokeWidth: isHour ? 2.5 : 1.5 }),
      React.createElement('text', { x: p.x, y: p.y + 4, textAnchor: 'middle', fontSize: 11, fontWeight: 700, fill: tc }, name),
      React.createElement('text', { x: p.x, y: p.y - 21, textAnchor: 'middle', fontSize: 10.5, fontWeight: 700, fill: '#c0392b' }, tagOf(name))));
  });
  // 手指标签
  els.push(React.createElement('text', { key: 'lb-pinky', x: 262, y: 180, textAnchor: 'middle', fontSize: 10, fill: '#999' }, '小指'));
  els.push(React.createElement('text', { key: 'lb-ring', x: 217, y: 410, textAnchor: 'middle', fontSize: 10.5, fill: '#888' }, '无名指'));
  els.push(React.createElement('text', { key: 'lb-middle', x: 177, y: 410, textAnchor: 'middle', fontSize: 10.5, fill: '#888' }, '中指'));
  els.push(React.createElement('text', { key: 'lb-index', x: 134, y: 410, textAnchor: 'middle', fontSize: 10.5, fill: '#888' }, '食指'));
  els.push(React.createElement('text', { key: 'lb-thumb', x: 48, y: 220, textAnchor: 'middle', fontSize: 10, fill: '#999' }, '拇指'));
  els.push(React.createElement('text', { key: 'lefthand', x: 180, y: 34, textAnchor: 'middle', fontSize: 15, fontWeight: 700, fill: '#8a6d1f' }, '左手掌诀'));
  return React.createElement('svg', { viewBox: '0 0 ' + W + ' ' + H, style: { width: '100%', maxWidth: 360, height: 'auto', margin: '6px auto', display: 'block' } }, els);
}

function XiaoLiuRenView() {
  const [dateStr, setDateStr] = React.useState('');
  const [hourStr, setHourStr] = React.useState('');
  const [result, setResult] = React.useState(null);

  function compute(dStr, hStr) {
    const now = new Date();
    const d = dStr ? new Date(dStr + 'T12:00:00') : now;
    const hour = hStr !== '' ? parseInt(hStr, 10) : now.getHours();
    // 时辰序号：子1 丑2 … 亥12；23:00 后按次日农历
    let shichenIdx;
    if (hour >= 23 || hour < 1) shichenIdx = 1; // 子
    else shichenIdx = Math.floor((hour + 1) / 2) + 1; // 1-2→丑(2), 3-4→寅(3)...
    // 上式：hour=1→2(丑), 2→2, 3→3(寅), 4→3, 5→4(卯), 6→4, 7→5(辰), 8→5, 9→6(巳), 10→6, 11→7(午), 12→7, 13→8(未), 14→8, 15→9(申), 16→9, 17→10(酉), 18→10, 19→11(戌), 20→11, 21→12(亥), 22→12
    const useDate = (hour >= 23) ? new Date(d.getTime() + 86400000) : d;
    const lunar = Solar.fromYmdHms(useDate.getFullYear(), useDate.getMonth() + 1, useDate.getDate(), 12, 0, 0).getLunar();
    const lunarMonth = Math.abs(lunar.getMonth()); // 闰月为负，按本月数
    const lunarDay = lunar.getDay();
    const monthPalace = (lunarMonth - 1) % 6;
    const dayPalace = (monthPalace + lunarDay - 1) % 6;
    const hourPalace = (dayPalace + shichenIdx - 1) % 6;
    return {
      solar: useDate.toLocaleDateString('zh-CN'),
      lunarDesc: lunar.toString(),
      shichen: SHICHEN[shichenIdx - 1],
      monthPalace, dayPalace, hourPalace,
    };
  }

  function doCalc() {
    try { setResult(compute(dateStr, hourStr)); } catch (e) { setResult({ error: String(e && e.message ? e.message : e) }); }
  }

  return React.createElement('div', { style: { animation: 'tj-fade-in .3s both' } },
    React.createElement('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 } },
      React.createElement('div', null,
        React.createElement('div', { style: { fontSize: 12, marginBottom: 4 } }, '日期（空=今天）'),
        React.createElement(Input, { value: dateStr, onChange: setDateStr, placeholder: 'YYYY-MM-DD' })),
      React.createElement('div', null,
        React.createElement('div', { style: { fontSize: 12, marginBottom: 4 } }, '钟点 0-23（空=当前）'),
        React.createElement(Input, { value: hourStr, onChange: setHourStr, placeholder: '如 8' }))),
    React.createElement(Btn, { onClick: doCalc, primary: true }, '起课'),
    result && result.error && React.createElement(P, { style: { color: '#c0392b' } }, '起课失败：' + result.error),
    result && !result.error && React.createElement('div', { style: { animation: 'tj-slide-up .4s both' } },
      React.createElement(XiaoLiuRenHand, { result }),
      React.createElement('div', { style: { textAlign: 'center', fontSize: 12, color: '#888', marginBottom: 6 } }, '左手掌诀 · 掐算顺序：大安→留连→速喜→赤口→小吉→空亡（大安=食指根、留连=食指尖、速喜=中指尖、赤口=无名指尖、小吉=无名指根、空亡=中指根）'),
      React.createElement(P, null, '公历：' + result.solar + '　农历：' + result.lunarDesc + '　时辰：' + result.shichen + '时'),
      React.createElement('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, margin: '10px 0' } },
        XL_NAMES.map((n, i) => {
          const isHour = i === result.hourPalace, isDay = i === result.dayPalace, isMonth = i === result.monthPalace;
          const tag = isHour ? '时宫 ★' : (isDay ? '日宫' : (isMonth ? '月宫' : ''));
          const accent = isHour ? '#c0392b' : (isDay ? '#e8a33d' : (isMonth ? '#4f6ef7' : '#d8d8d8'));
          const bg = isHour ? '#fdecea' : (isDay ? '#fef6e9' : (isMonth ? '#eef2fe' : '#fafafa'));
          const lucky = XL_INFO[n][0] === '吉';
          return React.createElement('div', {
            key: n,
            style: {
              padding: '10px 12px', borderRadius: 10, textAlign: 'center',
              border: '2px solid ' + accent, background: bg,
              minHeight: 96, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 5,
              animation: isHour ? 'tj-pulse-ring 1.6s ease-out infinite' : 'tj-slide-up .4s both',
              animationDelay: isHour ? undefined : (i * 90) + 'ms',
            },
          },
            React.createElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 } },
              React.createElement('span', { style: { fontWeight: 700, fontSize: 16 } }, n),
              React.createElement('span', { style: { fontSize: 11, padding: '1px 7px', borderRadius: 8, background: lucky ? '#e6f4ea' : '#fdecea', color: lucky ? '#2e7d32' : '#c0392b', fontWeight: 700 } }, XL_INFO[n][0])),
            React.createElement('div', { style: { fontSize: 12, color: '#666', lineHeight: 1.45 } }, XL_INFO[n][1]),
            React.createElement('div', { style: { fontSize: 12, fontWeight: 700, color: tag ? '#c0392b' : 'transparent' } }, tag || '·'));
        })),
      React.createElement(Section, { title: '时宫落：' + XL_NAMES[result.hourPalace] },
        React.createElement(P, null, XL_INFO[XL_NAMES[result.hourPalace]][1] + '。' + XL_INFO[XL_NAMES[result.hourPalace]][2] + '。'),
        React.createElement(P, { style: { color: '#888' } }, '月宫=背景/大环境；日宫=过程；时宫=触发点/近期结果倾向。心血来潮时起课，问的是一件具体的事。'))));
}

/* ---------- 主面板 ---------- */
function MingyunPanel() {
  const [tab, setTab] = React.useState('cast');
  const tabs = [['cast', '六十四卦卜卦'], ['ziwei', '紫微排盘'], ['xiaoliuren', '小六壬']];
  return React.createElement('div', { style: { padding: 12, flex: 1, minHeight: 0, height: '100%', overflowY: 'auto', boxSizing: 'border-box' } },
    React.createElement('div', { style: { marginBottom: 12, padding: '10px 12px', borderRadius: 10,
      background: 'linear-gradient(120deg, #7a1f1f, #c0392b 45%, #b8860b)',
      backgroundSize: '200% 100%', animation: 'tj-shimmer 6s linear infinite',
      color: '#fff' } },
      React.createElement('div', { style: { fontWeight: 700, fontSize: 16, letterSpacing: 2 } }, '命·运 · 倪海厦命理'),
      React.createElement('div', { style: { fontSize: 12, opacity: 0.9 } }, '六十四卦卜卦 · 紫微排盘 · 小六壬起课')),
    React.createElement('div', { style: { display: 'flex', gap: 6, marginBottom: 12 } },
      tabs.map(([id, label]) => React.createElement('button', {
        key: id, onClick: () => setTab(id),
        style: {
          padding: '6px 12px', borderRadius: 8, cursor: 'pointer', fontSize: 13,
          border: '1px solid ' + (tab === id ? '#4f6ef7' : '#ccc'),
          background: tab === id ? '#4f6ef7' : 'transparent', color: tab === id ? '#fff' : 'inherit',
        },
      }, label))),
    tab === 'cast' && React.createElement(CastView),
    tab === 'ziwei' && React.createElement(ZiweiView),
    tab === 'xiaoliuren' && React.createElement(XiaoLiuRenView));
}

/* 会话头入口按钮：点一下就打开右侧栏的“命·运”tab */
function MingyunHeaderButton({ openMingyun }) {
  return React.createElement('button', {
    onClick: openMingyun,
    title: '命·运 · 六十四卦 / 紫微排盘 / 小六壬',
    style: {
      padding: '4px 10px', borderRadius: 8, cursor: 'pointer', fontSize: 13,
      border: '1px solid #ccc', background: 'transparent', color: 'inherit',
    },
  }, '命·运');
}

window.__ModuleLoader__.load({
  id: 'dsh-mingyun',
  factory(require) {
    React = require('react');
    injectMingyunStyles();
    const plugin = {
      inject: ['slots', 'sidebarRightTabs', 'sidebarRight'],
      apply(ctx) {
        // 1) 正文 + 标题：按 tab 类型的 id（'mingyun'）注册
        ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: 'mingyun',
          inject: () => ({}),
        }, MingyunPanel));
        ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab.title',
          key: 'mingyun',
          inject: () => ({}),
        }, () => React.createElement('span', null, '命·运')));
        // 2) 关键：注册 tab 类型本身（id/kind/title + 指南卡），否则上面两处
        //    只是“有正文的空壳”，右侧栏没有任何东西能按 kind 打开它。
        //    再挂一个会话头按钮作为入口。
        ctx.inject(['sidebarRightTabs', 'sidebarRight', 'slots'], (injected) => {
          const tabs = injected.get('sidebarRightTabs');
          const right = injected.get('sidebarRight');
          const slots = injected.get('slots') || ctx.slots;
          if (!tabs || typeof tabs.register !== 'function' || !right || typeof right.openTab !== 'function') return;
          const disposeType = tabs.register({
            id: 'mingyun',
            kind: 'mingyun',
            title: () => '命·运',
            guide: [{
              id: 'mingyun',
              order: 60,
              title: () => '命·运',
              description: () => '六十四卦卜卦 · 紫微排盘 · 小六壬起课',
            }],
          });
          const disposeHeader = slots.inject('conversation.session.header.utilities', () => slots.register({
            name: 'conversation.session.header.utilities',
            id: 'mingyun',
            order: 40,
            label: '命·运',
            inject: () => ({ openMingyun: () => right.openTab('mingyun', { destination: 'sidebar' }) }),
          }, MingyunHeaderButton));
          return () => { disposeHeader(); disposeType(); };
        });
      },
    };
    return plugin;
  },
});
