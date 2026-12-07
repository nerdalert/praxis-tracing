const get = (id) => document.getElementById(id);
const histories = [
  'Earlier turns ask and answer a factual question.',
  'Earlier turns set up an induction proof.',
  'The earlier proof turns are omitted.',
  'A separate recorded request asks for a streamed answer.',
];
const models = ['Qwen/Qwen3-0.6B', 'Qwen/Qwen3-1.7B'];
const steps = [...get('path').children];
const ledger = [];
let report;
let busy = false;
function element(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}
function row(values) {
  const item = document.createElement('tr');
  item.append(...values.map((value) => element('td', value)));
  return item;
}
function empty(text, columns) {
  const item = row([text]);
  item.firstChild.colSpan = columns;
  return item;
}
function showConversation() {
  const index = get('case').selectedIndex;
  get('conversation').replaceChildren(element('p', histories[index]));
  if (index < 3) get('conversation').append(element('p', '“For this comparison, give me the answer.”'));
}
function showPools(selected) {
  get('pools').replaceChildren(...models.map((model, index) => {
    const card = document.createElement('article');
    if (model === selected) card.className = 'selected';
    const count = ledger.filter((item) => item.model === model).length;
    card.append(element('strong', index === 0 ? 'Small model' : 'Large model'),
      element('small', model), element('span', `${count} replayed ${count === 1 ? 'request' : 'requests'}`));
    if (index === 1) {
    }
    return card;
  }));
}
function showLedger() {
  get('total').textContent = `${ledger.length} ${ledger.length === 1 ? 'request' : 'requests'}`;
  get('ledger').replaceChildren(...(ledger.length
    ? ledger.map((item) => row([item.title, item.ranks[0].label, item.model, item.requestId]))
    : [empty('Start a request to populate the ledger.', 4)]));
}
function clearResult() {
  steps.forEach((step) => step.classList.remove('active', 'visited'));
  get('route-graphic').dataset.stage = '-1';
  delete get('route-graphic').dataset.route;
  get('phase').textContent = 'Ready to replay';
  get('backend').textContent = 'No request replayed';
  get('classifier').textContent = 'Awaiting request';
  get('receipt-status').textContent = 'Awaiting request';
  get('ranks').replaceChildren(empty('No classification yet.', 3));
  get('receipt').replaceChildren();
  showPools();
}
function setPhase(index, label) {
  get('route-graphic').dataset.stage = String(index);
  steps.forEach((node, position) => {
    node.classList.toggle('active', position === index);
    node.classList.toggle('visited', position < index);
  });
  get('phase').textContent = label;
  get('operation').textContent = label;
}
const pause = () => new Promise((resolve) => setTimeout(resolve, 200));
async function startRequest() {
  if (busy) return;
  busy = true;
  const scene = report.scenes[get('case').selectedIndex];
  const controls = [get('start'), get('reset'), get('case')];
  controls.forEach((control) => { control.disabled = true; });
  clearResult();
  setPhase(0, 'Replaying request');
  await pause();
  setPhase(1, 'Praxis authorization and disclosure');
  await pause();
  setPhase(2, 'Classifier evidence received');
  get('ranks').replaceChildren(...scene.ranks.map(({ label, score }, index) => {
    const item = row([String(index + 1), label, score.toFixed(3)]);
    const meter = document.createElement('span');
    meter.className = 'rank-meter';
    meter.setAttribute('aria-hidden', 'true');
    const fill = document.createElement('i');
    fill.className = score < 0 ? 'negative' : 'positive';
    fill.style.width = `${Math.abs(score) * 50}%`;
    meter.append(fill);
    item.lastChild.append(meter);
    return item;
  }));
  get('classifier').textContent = `${scene.classifierMs} ms recorded`;
  await pause();
  setPhase(3, 'Praxis commits the selected model');
  await pause();
  const fields = [
    ['Client asked for', scene.requestedModel ?? 'No explicit model'], ['Praxis sent', scene.model], ['Path', scene.path], ['Output cap', `${scene.outputLimit} tokens`], ['Request ID', scene.requestId],
  ];
  if (scene.firstEventMs !== null) fields.push(['First SSE', `${scene.firstEventMs.toFixed(0)} ms`], ['Terminal SSE', `${scene.terminalMs.toFixed(0)} ms`]);
  get('receipt').replaceChildren(...fields.flatMap(([key, value]) => [element('dt', key), element('dd', value)]));
  get('backend').textContent = scene.model;
  get('route-graphic').dataset.route = scene.model === models[0] ? 'small' : 'large';
  get('receipt-status').textContent = 'Recorded receipt';
  ledger.unshift(scene);
  showPools(scene.model);
  showLedger();
  setPhase(4, 'Replay complete');
  busy = false;
  controls.forEach((control) => { control.disabled = false; });
}
get('start').addEventListener('click', startRequest);
get('case').addEventListener('change', showConversation);
get('reset').addEventListener('click', () => {
  ledger.length = 0;
  clearResult();
  showLedger();
  get('operation').textContent = 'Ready to replay a request.';
});
try {
  const response = await fetch('evidence.json', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error('Evidence file is missing');
  report = await response.json();
  get('revision').textContent = `AI ${report.aiRevision.slice(0, 8)} · CORE ${report.coreRevision.slice(0, 8)}`;
  get('source').textContent = `Kind run ${report.source} · AI ${report.aiRevision} · Core ${report.coreRevision}`;
  get('case').replaceChildren(...report.scenes.map((scene) => element('option', scene.title)));
  showConversation();
  clearResult();
  showLedger();
  get('operation').textContent = 'Select a conversation and start a request.';
  get('start').disabled = false;
  get('reset').disabled = false;
} catch {
  get('operation').textContent = 'Recorded evidence unavailable. The replay cannot start.';
}
