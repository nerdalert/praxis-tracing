const $ = (id) => document.getElementById(id);
const sceneContract = [
  ["Factual question · full history", "MEDIUM", "Qwen/Qwen3-0.6B", 32, false],
  ["Math proof · full history", "REASONING", "Qwen/Qwen3-1.7B", 32, false],
  ["Math proof · final message only", "MEDIUM", "Qwen/Qwen3-0.6B", 32, false],
  ["Streaming response", "SIMPLE", "Qwen/Qwen3-0.6B", 8, true],
];
const messageViews = {
  "Factual question · full history": {
    mode: "Full history",
    explanation: "All supported messages in the request were supplied to the classifier in order.",
    bullets: ["Earlier user asks for the capital of Portugal.", "Earlier assistant answers: Lisbon."],
    final: "For this comparison, give me the answer.",
  },
  "Math proof · full history": {
    mode: "Full history",
    explanation: "The same final user message is interpreted with the proof context that came before it.",
    bullets: ["Earlier turns establish a mathematical induction proof.", "Those supplied turns remain in the classifier input."],
    final: "For this comparison, give me the answer.",
  },
  "Math proof · final message only": {
    mode: "Final message only",
    explanation: "This is an explicitly constructed one-message fixture. Praxis did not clip or silently discard history.",
    bullets: ["Earlier proof turns are absent from this request.", "The classifier receives only the final user message shown below."],
    final: "For this comparison, give me the answer.",
  },
  "Streaming response": {
    mode: "Single-turn request",
    explanation: "A separate request demonstrates progressive response streaming with an eight-token output cap.",
    bullets: ["The request contains one user message.", "The saved backend receipt includes the first data event and terminal DONE event."],
    final: "What is the capital of Portugal?",
  },
};

const pathSteps = [...$("path").children];
let report;
let busy = false;
const ledger = [];

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function assertEvidence(data) {
  if (data?.schemaVersion !== 1 || data.qualificationPassed !== true || data.historical !== false) {
    throw new Error("Evidence is not a fresh passing qualification.");
  }
  const source = data.source ?? {};
  if (source.classifierBackend !== "native" || source.generation !== "simulated" || source.llmDComponentsDeployed !== 0) {
    throw new Error("Evidence source or runtime inventory does not match the native replay.");
  }
  if (data.scenes?.length !== sceneContract.length) throw new Error("The four qualified scenes are not present.");
  data.scenes.forEach((scene, index) => {
    const [title, label, model, cap, streaming] = sceneContract[index];
    if (scene.title !== title || scene.topLabel !== label || scene.effectiveModel !== model || scene.forwardedModel !== model
        || scene.receivedModel !== model || scene.outputLimit !== cap || scene.receivedOutputLimit !== cap
        || scene.stream !== streaming || scene.receiptCount !== 1) {
      throw new Error(`Evidence does not match the qualified receipt for ${title}.`);
    }
    if (!Array.isArray(scene.ranks) || scene.ranks.length !== 4 || scene.scoreKind !== "cosine_similarity") {
      throw new Error(`Classifier ranking is incomplete for ${title}.`);
    }
  });
  if (source.nativeClassifierRevision !== "350b5e07223dd9c2a77276909ccf340258959da6") {
    throw new Error("The native classifier revision is not the qualified source.");
  }
}

function emptyRow(text, columns) {
  const tr = el("tr");
  const td = el("td", text);
  td.colSpan = columns;
  tr.append(td);
  return tr;
}

function row(values) {
  const tr = el("tr");
  values.forEach((value) => tr.append(el("td", value)));
  return tr;
}

function renderConversation() {
  const scene = report.scenes[$("case").selectedIndex];
  const view = messageViews[scene.title];
  $("history-mode").textContent = view.mode;
  $("context-explain").textContent = view.explanation;
  $("earlier-context").querySelector("h3").textContent = scene.title === "Streaming response" ? "Request context" : "Earlier context";
  $("context-bullets").replaceChildren(...view.bullets.map((item) => el("li", item)));
  $("final-message").textContent = view.final;
  clearResults();
}

function renderBackends(selectedModel = null) {
  const backends = [
    { model: "Qwen/Qwen3-0.6B", name: "Small model", backend: "Small vLLM VCR", tier: "On-premises tier" },
    { model: "Qwen/Qwen3-1.7B", name: "Large model", backend: "Large vLLM VCR", tier: "Higher-capacity tier" },
  ];
  $("pools").replaceChildren(...backends.map((item) => {
    const card = el("div", undefined, `backend-card${item.model === selectedModel ? " selected" : ""}`);
    card.append(el("span", item.tier, "backend-tier"), el("strong", item.name), el("code", item.model));
    card.append(el("small", `${item.backend} · simulated generation`));
    return card;
  }));
}

function clearResults() {
  pathSteps.forEach((step) => step.classList.remove("active", "visited"));
  $("route-graphic").dataset.stage = "-1";
  delete $("route-graphic").dataset.route;
  $("phase").textContent = "Ready";
  $("backend").textContent = "No request replayed";
  $("classifier").textContent = "Awaiting replay";
  $("receipt-status").textContent = "Awaiting replay";
  $("ranks").replaceChildren(emptyRow("Choose a scene to inspect its ranking.", 3));
  $("receipt").replaceChildren();
  $("sse-proof").hidden = true;
  renderBackends();
}

function setStage(index, label) {
  $("route-graphic").dataset.stage = String(index);
  pathSteps.forEach((step, position) => {
    step.classList.toggle("active", position === index);
    step.classList.toggle("visited", position < index);
  });
  $("phase").textContent = label;
  $("operation").textContent = label;
}

const pause = (ms = 180) => new Promise((resolve) => setTimeout(resolve, ms));

function displayRanks(scene) {
  $("ranks").replaceChildren(...scene.ranks.map((rank, index) => {
    const tr = row([String(index + 1), rank.label, rank.score.toFixed(8)]);
    const meter = el("span", undefined, `score-meter${rank.score < 0 ? " negative" : ""}`);
    const fill = el("i");
    fill.style.width = `${Math.min(100, Math.abs(rank.score) * 100)}%`;
    meter.append(fill);
    tr.lastElementChild.append(meter);
    if (index === 0) tr.classList.add("leading-rank");
    return tr;
  }));
  $("classifier").textContent = `${scene.classifierMs.toFixed(2)} ms · ${scene.inputTokens} tokens`;
  $("artifact-line").textContent = `Score kind: ${scene.scoreKind} · Correlation: ${scene.classifierCorrelationId}`;
}

function displayReceipt(scene) {
  const fields = [
    ["Requested model", scene.requestedModel ?? "No explicit model"],
    ["Praxis effective model", scene.effectiveModel],
    ["Forwarded model", scene.forwardedModel],
    ["Received by backend", scene.receivedModel],
    ["Selected backend", scene.selectedBackend],
    ["Output cap / received", `${scene.outputLimit} / ${scene.receivedOutputLimit} tokens`],
    ["Path", scene.path],
    ["Backend request ID", scene.requestId],
    ["Request body SHA-256", scene.bodySha256],
  ];
  $("receipt").replaceChildren(...fields.flatMap(([key, value]) => [el("dt", key), el("dd", value)]));
  $("receipt-status").textContent = "One matching receipt";
  $("backend").textContent = `${scene.selectedBackend} received ${scene.receivedModel}`;
  $("route-graphic").dataset.route = scene.receivedModel === "Qwen/Qwen3-0.6B" ? "small" : "large";
  renderBackends(scene.receivedModel);
  if (scene.stream) {
    $("sse-times").textContent = `Client first event ${scene.firstEventMs.toFixed(2)} ms · terminal event ${scene.terminalEventMs.toFixed(2)} ms. Backend data ${scene.backendFirstEventMs.toFixed(2)} ms · DONE ${scene.backendTerminalEventMs.toFixed(2)} ms.`;
    $("sse-proof").hidden = false;
  }
}

function updateLedger() {
  $("total").textContent = `${ledger.length} ${ledger.length === 1 ? "request" : "requests"}`;
  $("ledger").replaceChildren(...(ledger.length
    ? ledger.map((scene) => row([scene.title, scene.topLabel, scene.receivedModel, scene.requestId]))
    : [emptyRow("Replay a saved request to add it to the ledger.", 4)]));
}

async function replay() {
  if (busy || !report) return;
  busy = true;
  const scene = report.scenes[$("case").selectedIndex];
  const controls = [$("start"), $("reset"), $("case")];
  controls.forEach((control) => { control.disabled = true; });
  clearResults();
  const phases = [
    [0, "Reading saved Chat request"],
    [1, "Recorded test authorization and disclosure"],
    [2, "Native classifier evidence"],
    [3, "Praxis applies model policy"],
    [4, "Backend receipt verified"],
  ];
  for (const [index, label] of phases) {
    setStage(index, label);
    if (index === 2) displayRanks(scene);
    if (index === 4) displayReceipt(scene);
    await pause(170);
  }
  ledger.unshift(scene);
  updateLedger();
  $("operation").textContent = "Replay complete · saved evidence only · no inference traffic sent.";
  busy = false;
  controls.forEach((control) => { control.disabled = false; });
}

function fillIdentity() {
  const source = report.source;
  $("revision").textContent = `AI ${source.aiRevision.slice(0, 8)} · Core ${source.coreRevision.slice(0, 8)}`;
  $("source").textContent = `Kind run ${source.runId} · cluster ${source.cluster} · AI ${source.aiRevision} · Core ${source.coreRevision} · native classifier ${source.nativeClassifierRevision}.`;
  const scopeItems = [
    "Fresh native Kind lane passed; four classifier-to-backend receipts matched.",
    "Runtime Pod inventory contained zero llm-d components.",
    "Synthetic Basic Auth and simulated VCR generation do not qualify production authorization or real model quality.",
    "Native listener rollback and deployed HTTP/2 sibling-stream cancellation were not run; HTTP/1 classifier cancellation was observed.",
  ];
  $("scope").replaceChildren(...scopeItems.map((item) => el("li", item)));
  const imageLines = source.runtimeImages.map((image) => `${image.pod} · ${image.container}: ${image.imageID}`);
  $("runtime-images").textContent = `Native classifier imageID ${source.nativeClassifierImageID}. Runtime image IDs: ${imageLines.join("; ")}`;
}

async function loadEvidence() {
  try {
    const response = await fetch("evidence.json", { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error("Native evidence file is missing.");
    const candidate = await response.json();
    assertEvidence(candidate);
    report = candidate;
    fillIdentity();
    $("case").replaceChildren(...report.scenes.map((scene) => {
      const option = el("option", scene.title);
      option.value = scene.requestId;
      return option;
    }));
    $("case").disabled = false;
    $("start").disabled = false;
    $("reset").disabled = false;
    renderConversation();
    updateLedger();
    $("operation").textContent = "Choose a scene, then click Replay request.";
  } catch (error) {
    $("operation").textContent = `Replay unavailable: ${error.message}`;
    $("case").disabled = true;
    $("start").disabled = true;
    $("reset").disabled = true;
  }
}

$("case").addEventListener("change", renderConversation);
$("start").addEventListener("click", replay);
$("reset").addEventListener("click", () => {
  ledger.length = 0;
  clearResults();
  updateLedger();
  $("operation").textContent = "Ledger and result panels reset. No inference traffic sent.";
});

renderBackends();
loadEvidence();
