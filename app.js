const canvas = document.getElementById("diagramCanvas");
const ctx = canvas.getContext("2d");

const xDInput = document.getElementById("xDInput");
const xBInput = document.getElementById("xBInput");
const zFInput = document.getElementById("zFInput");
const alphaInput = document.getElementById("alphaInput");
const refluxInput = document.getElementById("refluxInput");
const qDInput = document.getElementById("qDInput");
const qWInput = document.getElementById("qWInput");
const maxStagesInput = document.getElementById("maxStagesInput");
const showTieLinesInput = document.getElementById("showTieLinesInput");
const showConstructionInput = document.getElementById("showConstructionInput");

const simulateBtn = document.getElementById("simulateBtn");
const presetBtn = document.getElementById("presetBtn");
const downloadBtn = document.getElementById("downloadBtn");
const copyTableBtn = document.getElementById("copyTableBtn");

const resultList = document.getElementById("resultList");
const stagesTable = document.getElementById("stagesTable");

const commandInput = document.getElementById("commandInput");
const parseCommandBtn = document.getElementById("parseCommandBtn");
const exampleCommandBtn = document.getElementById("exampleCommandBtn");
const stepIndex = document.getElementById("stepIndex");
const stepDetail = document.getElementById("stepDetail");
const solverSteps = document.getElementById("solverSteps");
const diagnosticsList = document.getElementById("diagnosticsList");
const prevStepBtn = document.getElementById("prevStepBtn");
const nextStepBtn = document.getElementById("nextStepBtn");
const copyStepsBtn = document.getElementById("copyStepsBtn");

let solverStepData = [];
let activeSolverStep = 0;
let solverText = "";

const margin = 72;
let simulation = null;
let tableText = "";

function init() {
  simulateBtn.addEventListener("click", simulate);
  presetBtn.addEventListener("click", loadPreset);
  downloadBtn.addEventListener("click", downloadSummary);
  copyTableBtn.addEventListener("click", copyTable);

  parseCommandBtn.addEventListener("click", applyCommandInput);
  exampleCommandBtn.addEventListener("click", loadCommandExample);
  prevStepBtn.addEventListener("click", () => setActiveSolverStep(activeSolverStep - 1));
  nextStepBtn.addEventListener("click", () => setActiveSolverStep(activeSolverStep + 1));
  copyStepsBtn.addEventListener("click", copySolverSteps);

  [
    xDInput,
    xBInput,
    zFInput,
    alphaInput,
    refluxInput,
    qDInput,
    qWInput,
    maxStagesInput,
    showTieLinesInput,
    showConstructionInput
  ].forEach(input => {
    input.addEventListener("change", simulate);
  });

  simulate();

  if (window.MathJax) {
    MathJax.typesetPromise();
  }
}

function loadPreset() {
  xDInput.value = 0.92;
  xBInput.value = 0.08;
  zFInput.value = 0.45;
  alphaInput.value = 2.4;
  refluxInput.value = 2.2;
  qDInput.value = 155;
  qWInput.value = -55;
  maxStagesInput.value = 12;
  showTieLinesInput.checked = true;
  showConstructionInput.checked = true;

  simulate();
}

function readParams() {
  let xD = clamp(Number(xDInput.value), 0.05, 0.99);
  let xB = clamp(Number(xBInput.value), 0.001, 0.9);
  let zF = clamp(Number(zFInput.value), 0.01, 0.99);
  let alpha = Math.max(1.1, Number(alphaInput.value));
  let reflux = Math.max(0.1, Number(refluxInput.value));
  let qD = Number(qDInput.value);
  let qW = Number(qWInput.value);
  let maxStages = Math.max(3, Math.min(30, Math.round(Number(maxStagesInput.value))));

  if (xB >= xD) {
    xB = Math.max(0.001, xD - 0.1);
  }

  zF = clamp(zF, xB + 0.01, xD - 0.01);

  xDInput.value = xD;
  xBInput.value = xB;
  zFInput.value = zF;
  alphaInput.value = alpha;
  refluxInput.value = reflux;
  maxStagesInput.value = maxStages;

  return {
    xD,
    xB,
    zF,
    alpha,
    reflux,
    qD,
    qW,
    maxStages,
    showTieLines: showTieLinesInput.checked,
    showConstruction: showConstructionInput.checked
  };
}

function simulate() {
  const p = readParams();
  const points = buildKeyPoints(p);
  const stages = buildStages(p, points);
  const bounds = buildBounds(p, points, stages);

  simulation = {
    p,
    points,
    stages,
    bounds
  };

  drawDiagram();
  renderResults();
  renderStagesTable();
  renderSolverSteps();
  renderDiagnostics();
}

function buildKeyPoints(p) {
  const D = { name: "D", x: p.xD, h: liquidH(p.xD) - 8, color: "#15803d" };
  const V = { name: "V'", x: p.xD, h: p.qD, color: "#7c3aed" };
  const W = { name: "W", x: p.xB, h: liquidH(p.xB) - 6, color: "#f97316" };
  const M = { name: "M'", x: p.xB, h: p.qW, color: "#dc2626" };

  const feedH = interpolateLine(p.zF, M.x, M.h, V.x, V.h);
  const F = { name: "F", x: p.zF, h: feedH, color: "#0891b2" };

  const G1 = { name: "G1", x: p.xD, h: vaporH(p.xD), color: "#2563eb" };

  return { D, V, W, M, F, G1 };
}

function buildStages(p, points) {
  const stages = [];
  let currentG = points.G1;
  let currentSection = "Rectificación";

  for (let i = 1; i <= p.maxStages; i++) {
    const xLiquid = inverseEquilibriumX(currentG.x, p.alpha);

    if (!Number.isFinite(xLiquid)) {
      break;
    }

    const liquidPoint = {
      name: `L${i}`,
      x: clamp(xLiquid, 0, 1),
      h: liquidH(clamp(xLiquid, 0, 1)),
      color: "#15803d"
    };

    if (liquidPoint.x <= p.xB) {
      stages.push({
        stage: i,
        section: currentSection,
        G: currentG,
        L: liquidPoint
      });
      break;
    }

    currentSection = liquidPoint.x >= p.zF ? "Rectificación" : "Agotamiento";
    const differencePoint = currentSection === "Rectificación" ? points.V : points.M;
    const nextVapor = intersectionLineWithVaporCurve(liquidPoint, differencePoint, p.alpha);

    stages.push({
      stage: i,
      section: currentSection,
      G: currentG,
      L: liquidPoint,
      differencePoint,
      nextG: nextVapor
    });

    if (!nextVapor) {
      break;
    }

    currentG = {
      ...nextVapor,
      name: `G${i + 1}`,
      color: "#2563eb"
    };

    if (liquidPoint.x <= p.xB + 0.01) {
      break;
    }
  }

  return stages;
}

function equilibriumY(x, alpha) {
  return (alpha * x) / (1 + (alpha - 1) * x);
}

function inverseEquilibriumX(y, alpha) {
  return y / (alpha - y * (alpha - 1));
}

function liquidH(x) {
  return 22 + 28 * x + 16 * x * (1 - x);
}

function vaporH(y) {
  return 84 + 42 * y + 24 * y * (1 - y);
}

function intersectionLineWithVaporCurve(liquidPoint, differencePoint, alpha) {
  const candidates = [];

  for (let i = 0; i <= 1000; i++) {
    const x = i / 1000;
    const hLine = interpolateLine(x, liquidPoint.x, liquidPoint.h, differencePoint.x, differencePoint.h);
    const hVapor = vaporH(x);
    const error = Math.abs(hLine - hVapor);

    candidates.push({ x, h: hVapor, error });
  }

  candidates.sort((a, b) => a.error - b.error);

  const best = candidates[0];

  if (!best || best.error > 7) {
    return null;
  }

  return {
    x: best.x,
    h: best.h,
    color: "#2563eb"
  };
}

function buildBounds(p, points, stages) {
  const hValues = [
    points.D.h,
    points.V.h,
    points.W.h,
    points.M.h,
    points.F.h,
    points.G1.h,
    p.qD,
    p.qW
  ];

  for (let i = 0; i <= 100; i++) {
    const x = i / 100;
    hValues.push(liquidH(x), vaporH(x));
  }

  stages.forEach(stage => {
    hValues.push(stage.G.h, stage.L.h);

    if (stage.nextG) {
      hValues.push(stage.nextG.h);
    }
  });

  const minH = Math.min(...hValues) - 25;
  const maxH = Math.max(...hValues) + 25;

  return {
    xMin: 0,
    xMax: 1,
    hMin: minH,
    hMax: maxH
  };
}

function drawDiagram() {
  const width = canvas.width;
  const height = canvas.height;
  const { bounds, p, points, stages } = simulation;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  drawGrid(bounds, width, height);
  drawAxes(bounds, width, height);
  drawEquilibriumPanel(bounds, width, height);
  drawCurves(bounds, width, height);
  drawFeedAndDifferenceLines(bounds, width, height);
  drawKeyPoints(bounds, width, height);

  if (p.showTieLines) {
    drawTieLines(bounds, width, height);
  }

  if (p.showConstruction) {
    drawStageConstruction(bounds, width, height);
  }

  drawLegend(width);
  drawTitle();
}

function drawGrid(bounds, width, height) {
  ctx.save();
  ctx.strokeStyle = "#e2f2e8";
  ctx.lineWidth = 1;

  for (let i = 0; i <= 10; i++) {
    const x = i / 10;
    const sx = toScreenX(x, bounds, width);

    ctx.beginPath();
    ctx.moveTo(sx, margin);
    ctx.lineTo(sx, height - margin);
    ctx.stroke();
  }

  const hStep = chooseHStep(bounds.hMin, bounds.hMax);
  for (let h = Math.ceil(bounds.hMin / hStep) * hStep; h <= bounds.hMax; h += hStep) {
    const sy = toScreenH(h, bounds, height);

    ctx.beginPath();
    ctx.moveTo(margin, sy);
    ctx.lineTo(width - margin, sy);
    ctx.stroke();
  }

  ctx.restore();
}

function drawAxes(bounds, width, height) {
  ctx.save();
  ctx.strokeStyle = "#102018";
  ctx.fillStyle = "#102018";
  ctx.lineWidth = 2;
  ctx.font = "13px Segoe UI";

  ctx.strokeRect(margin, margin, width - 2 * margin, height - 2 * margin);

  for (let i = 0; i <= 10; i++) {
    const x = i / 10;
    const sx = toScreenX(x, bounds, width);

    ctx.fillText(format(x), sx - 10, height - margin + 24);
  }

  const hStep = chooseHStep(bounds.hMin, bounds.hMax);
  for (let h = Math.ceil(bounds.hMin / hStep) * hStep; h <= bounds.hMax; h += hStep) {
    const sy = toScreenH(h, bounds, height);

    ctx.fillText(format(h), margin - 58, sy + 4);
  }

  ctx.font = "bold 14px Segoe UI";
  ctx.fillText("Composición x / y", width / 2 - 58, height - 22);

  ctx.save();
  ctx.translate(20, height / 2 + 75);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText("Entalpía H", 0, 0);
  ctx.restore();

  ctx.restore();
}

function drawEquilibriumPanel(bounds, width, height) {
  const panelX = width - 300;
  const panelY = 92;
  const panelW = 230;
  const panelH = 190;

  ctx.save();

  ctx.fillStyle = "rgba(248, 255, 251, 0.92)";
  ctx.strokeStyle = "#d5e7dc";
  ctx.lineWidth = 1;
  roundRect(ctx, panelX, panelY, panelW, panelH, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#102018";
  ctx.font = "bold 14px Segoe UI";
  ctx.fillText("Equilibrio x-y", panelX + 16, panelY + 25);

  ctx.strokeStyle = "#64748b";
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(panelX + 25, panelY + panelH - 25);
  ctx.lineTo(panelX + panelW - 25, panelY + 25);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = "#2563eb";
  ctx.lineWidth = 2;
  ctx.beginPath();

  for (let i = 0; i <= 200; i++) {
    const x = i / 200;
    const y = equilibriumY(x, simulation.p.alpha);

    const sx = panelX + 25 + x * (panelW - 50);
    const sy = panelY + panelH - 25 - y * (panelH - 50);

    if (i === 0) {
      ctx.moveTo(sx, sy);
    } else {
      ctx.lineTo(sx, sy);
    }
  }

  ctx.stroke();

  ctx.fillStyle = "#63766b";
  ctx.font = "12px Segoe UI";
  ctx.fillText("x", panelX + panelW - 24, panelY + panelH - 8);
  ctx.fillText("y", panelX + 10, panelY + 24);

  ctx.restore();
}

function drawCurves(bounds, width, height) {
  drawCurve(x => liquidH(x), bounds, width, height, "#15803d", "Líquido saturado Hᴸ(x)");
  drawCurve(x => vaporH(x), bounds, width, height, "#2563eb", "Vapor saturado Hᴳ(y)");
}

function drawCurve(fn, bounds, width, height, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();

  for (let i = 0; i <= 500; i++) {
    const x = i / 500;
    const h = fn(x);
    const sx = toScreenX(x, bounds, width);
    const sy = toScreenH(h, bounds, height);

    if (i === 0) {
      ctx.moveTo(sx, sy);
    } else {
      ctx.lineTo(sx, sy);
    }
  }

  ctx.stroke();
  ctx.restore();
}

function drawFeedAndDifferenceLines(bounds, width, height) {
  const { points } = simulation;

  drawLineBetween(points.M, points.V, bounds, width, height, "#0891b2", 2, [8, 6]);
  drawLineBetween(points.D, points.V, bounds, width, height, "#7c3aed", 2, [8, 6]);
  drawLineBetween(points.W, points.M, bounds, width, height, "#dc2626", 2, [8, 6]);
}

function drawKeyPoints(bounds, width, height) {
  const { points } = simulation;
  [points.D, points.V, points.W, points.M, points.F, points.G1].forEach(point => {
    drawPoint(point, bounds, width, height);
  });
}

function drawTieLines(bounds, width, height) {
  const stages = simulation.stages;

  stages.forEach(stage => {
    drawLineBetween(stage.G, stage.L, bounds, width, height, "#94a3b8", 1.5, [5, 5]);
  });
}

function drawStageConstruction(bounds, width, height) {
  const stages = simulation.stages;

  ctx.save();

  stages.forEach(stage => {
    const color = stage.section === "Rectificación" ? "#7c3aed" : "#dc2626";

    drawLineBetween(stage.G, stage.L, bounds, width, height, "#f97316", 2);

    if (stage.differencePoint && stage.nextG) {
      drawLineBetween(stage.L, stage.differencePoint, bounds, width, height, color, 2, [9, 6]);
      drawPoint(stage.nextG, bounds, width, height, stage.nextG.name);
    }

    drawPoint(stage.L, bounds, width, height, stage.L.name);
  });

  ctx.restore();
}

function drawLineBetween(a, b, bounds, width, height, color, lineWidth = 2, dash = []) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.setLineDash(dash);

  ctx.beginPath();
  ctx.moveTo(toScreenX(a.x, bounds, width), toScreenH(a.h, bounds, height));
  ctx.lineTo(toScreenX(b.x, bounds, width), toScreenH(b.h, bounds, height));
  ctx.stroke();

  ctx.restore();
}

function drawPoint(point, bounds, width, height, forcedLabel = null) {
  const sx = toScreenX(point.x, bounds, width);
  const sy = toScreenH(point.h, bounds, height);
  const label = forcedLabel || point.name;

  ctx.save();
  ctx.fillStyle = point.color || "#102018";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;

  ctx.beginPath();
  ctx.arc(sx, sy, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#102018";
  ctx.font = "bold 12px Segoe UI";
  ctx.fillText(label, sx + 9, sy - 9);

  ctx.restore();
}

function drawLegend(width) {
  const x = 24;
  const y = 76;

  ctx.save();
  ctx.font = "13px Segoe UI";

  legendItem(x, y, "#15803d", "Hᴸ(x)");
  legendItem(x, y + 22, "#2563eb", "Hᴳ(y)");
  legendItem(x, y + 44, "#0891b2", "Feed line M'-F-V'");
  legendItem(x, y + 66, "#7c3aed", "Rectificación");
  legendItem(x, y + 88, "#dc2626", "Agotamiento");
  legendItem(x, y + 110, "#f97316", "Construcción de etapas");

  ctx.restore();
}

function legendItem(x, y, color, text) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;

  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 32, y);
  ctx.stroke();

  ctx.fillStyle = "#102018";
  ctx.fillText(text, x + 42, y + 4);
  ctx.restore();
}

function drawTitle() {
  ctx.save();
  ctx.fillStyle = "#102018";
  ctx.font = "bold 20px Segoe UI";
  ctx.fillText("Diagrama entalpía-composición H-x-y", 24, 34);
  ctx.restore();
}

function renderResults() {
  const { p, points, stages } = simulation;

  const rectifying = stages.filter(stage => stage.section === "Rectificación").length;
  const stripping = stages.filter(stage => stage.section === "Agotamiento").length;

  const DFlow = (p.zF - p.xB) / (p.xD - p.xB);
  const WFlow = 1 - DFlow;

  resultList.innerHTML = "";

  const items = [
    `Etapas construidas: ${stages.length}`,
    `Etapas en rectificación: ${rectifying}`,
    `Etapas en agotamiento: ${stripping}`,
    `D/F aproximado: ${format(DFlow)}`,
    `W/F aproximado: ${format(WFlow)}`,
    `F = (${format(points.F.x)}, ${format(points.F.h)}) sobre la línea M'-V'`,
    `V' = (${format(points.V.x)}, ${format(points.V.h)})`,
    `M' = (${format(points.M.x)}, ${format(points.M.h)})`
  ];

  items.forEach(item => {
    const li = document.createElement("li");
    li.textContent = item;
    resultList.appendChild(li);
  });
}

function renderStagesTable() {
  const { stages } = simulation;
  stagesTable.innerHTML = "";

  const rows = ["Etapa\tSección\tx líquido\tH líquido\ty vapor\tH vapor"];

  stages.forEach(stage => {
    const tr = document.createElement("tr");

    tr.innerHTML = `
      <td>${stage.stage}</td>
      <td>${stage.section}</td>
      <td>${format(stage.L.x)}</td>
      <td>${format(stage.L.h)}</td>
      <td>${format(stage.G.x)}</td>
      <td>${format(stage.G.h)}</td>
    `;

    stagesTable.appendChild(tr);
    rows.push(`${stage.stage}\t${stage.section}\t${format(stage.L.x)}\t${format(stage.L.h)}\t${format(stage.G.x)}\t${format(stage.G.h)}`);
  });

  tableText = rows.join("\n");
}

function downloadSummary() {
  const { p, points, stages } = simulation;

  const lines = [
    "SIMULADOR PONCHON-SAVARIT",
    "==========================",
    "",
    "Parámetros:",
    `xD = ${p.xD}`,
    `xB = ${p.xB}`,
    `zF = ${p.zF}`,
    `alpha = ${p.alpha}`,
    `R = ${p.reflux}`,
    `QD' = ${p.qD}`,
    `QW' = ${p.qW}`,
    "",
    "Puntos principales:",
    `D = (${format(points.D.x)}, ${format(points.D.h)})`,
    `V' = (${format(points.V.x)}, ${format(points.V.h)})`,
    `W = (${format(points.W.x)}, ${format(points.W.h)})`,
    `M' = (${format(points.M.x)}, ${format(points.M.h)})`,
    `F = (${format(points.F.x)}, ${format(points.F.h)})`,
    "",
    `Etapas construidas: ${stages.length}`,
    "",
    tableText
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "resumen_ponchon_savarit.txt";
  link.click();

  URL.revokeObjectURL(url);
}

async function copyTable() {
  await navigator.clipboard.writeText(tableText);
  copyTableBtn.textContent = "Copiado";
  setTimeout(() => copyTableBtn.textContent = "Copiar tabla", 1200);
}

function toScreenX(x, bounds, width) {
  const ratio = (x - bounds.xMin) / (bounds.xMax - bounds.xMin);
  return margin + ratio * (width - 2 * margin);
}

function toScreenH(h, bounds, height) {
  const ratio = (h - bounds.hMin) / (bounds.hMax - bounds.hMin);
  return height - margin - ratio * (height - 2 * margin);
}

function interpolateLine(x, x1, h1, x2, h2) {
  if (Math.abs(x2 - x1) < 0.000001) {
    return (h1 + h2) / 2;
  }

  const m = (h2 - h1) / (x2 - x1);
  return h1 + m * (x - x1);
}

function chooseHStep(min, max) {
  const range = max - min;

  if (range <= 120) return 20;
  if (range <= 220) return 40;

  return 60;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function format(value) {
  if (!Number.isFinite(value)) return "—";
  const rounded = Math.round(value * 1000) / 1000;

  if (Object.is(rounded, -0)) return "0";

  return String(rounded);
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}


function loadCommandExample() {
  commandInput.value = "xD=0.92; xB=0.08; zF=0.45; alpha=2.4; R=2.2; QD=155; QW=-55; stages=12";
  applyCommandInput();
}

function applyCommandInput() {
  const text = commandInput.value;
  const pairs = parseCommandPairs(text);

  const mapping = {
    xd: xDInput,
    xb: xBInput,
    zf: zFInput,
    alpha: alphaInput,
    a: alphaInput,
    r: refluxInput,
    reflux: refluxInput,
    qd: qDInput,
    "qd'": qDInput,
    qw: qWInput,
    "qw'": qWInput,
    stages: maxStagesInput,
    etapas: maxStagesInput
  };

  Object.entries(pairs).forEach(([key, value]) => {
    const normalized = key.toLowerCase().replace(/\s+/g, "");
    const input = mapping[normalized];

    if (input && Number.isFinite(value)) {
      input.value = value;
    }
  });

  simulate();
}

function parseCommandPairs(text) {
  const result = {};
  const normalized = text
    .replaceAll(",", ";")
    .replace(/\n/g, ";")
    .split(";");

  normalized.forEach(part => {
    const match = part.match(/([a-zA-Zα']+)\s*=\s*(-?\d+(\.\d+)?)/);

    if (!match) {
      return;
    }

    result[match[1]] = Number(match[2]);
  });

  return result;
}

function renderSolverSteps() {
  if (!simulation) {
    return;
  }

  solverStepData = buildSolverSteps();
  activeSolverStep = clamp(activeSolverStep, 0, solverStepData.length - 1);

  stepIndex.innerHTML = "";
  solverStepData.forEach((step, index) => {
    const button = document.createElement("button");
    button.className = "step-tab";
    button.type = "button";
    button.innerHTML = `${index + 1}. ${step.short}<small>${step.tag}</small>`;
    button.addEventListener("click", () => setActiveSolverStep(index));

    if (index === activeSolverStep) {
      button.classList.add("active");
    }

    stepIndex.appendChild(button);
  });

  renderActiveSolverStep();
  renderSolverMiniCards();
  solverText = buildSolverText();
}

function buildSolverSteps() {
  const { p, points, stages } = simulation;
  const DFlow = (p.zF - p.xB) / (p.xD - p.xB);
  const WFlow = 1 - DFlow;
  const rectifying = stages.filter(stage => stage.section === "Rectificación").length;
  const stripping = stages.filter(stage => stage.section === "Agotamiento").length;
  const firstStage = stages[0];
  const lastStage = stages[stages.length - 1];

  return [
    {
      short: "Validar datos",
      tag: "Entrada",
      title: "Validación de parámetros de entrada",
      text: "El cálculo inicia verificando que las composiciones estén en orden físico y que los parámetros principales sean positivos.",
      formula: "\\[0 < x_B < z_F < x_D < 1, \\quad \\alpha>1, \\quad R>0\\]",
      values: [
        ["xD", p.xD],
        ["xB", p.xB],
        ["zF", p.zF],
        ["α", p.alpha],
        ["R", p.reflux],
        ["Etapas máx.", p.maxStages]
      ]
    },
    {
      short: "Balance global",
      tag: "Materia",
      title: "Balance global de materia",
      text: "Con base de cálculo F = 1, se estiman las fracciones de destilado y fondos mediante el balance total y el balance de componente.",
      formula: "\\[F=D+W\\] \\[Fz_F=Dx_D+Wx_B\\]",
      values: [
        ["D/F", DFlow],
        ["W/F", WFlow],
        ["D + W", DFlow + WFlow]
      ]
    },
    {
      short: "Equilibrio x-y",
      tag: "VLE",
      title: "Modelo de equilibrio vapor-líquido",
      text: "Para generar los pares de equilibrio se usa una volatilidad relativa constante. Esto alimenta la construcción de líneas de amarre.",
      formula: "\\[y=\\frac{\\alpha x}{1+(\\alpha-1)x}\\]",
      values: [
        ["α", p.alpha],
        ["y(xB)", equilibriumY(p.xB, p.alpha)],
        ["y(zF)", equilibriumY(p.zF, p.alpha)],
        ["y(xD)", equilibriumY(p.xD, p.alpha)]
      ]
    },
    {
      short: "Curvas H-x-y",
      tag: "Entalpía",
      title: "Curvas de entalpía-composición",
      text: "El simulador usa correlaciones didácticas para representar líquido saturado y vapor saturado sobre el plano H-x-y.",
      formula: "\\[H^L(x)=22+28x+16x(1-x)\\] \\[H^G(y)=84+42y+24y(1-y)\\]",
      values: [
        ["HL(xB)", liquidH(p.xB)],
        ["HL(xD)", liquidH(p.xD)],
        ["HG(xB)", vaporH(p.xB)],
        ["HG(xD)", vaporH(p.xD)]
      ]
    },
    {
      short: "Ubicar puntos",
      tag: "D, W, F, V', M'",
      title: "Ubicación de puntos principales",
      text: "Se colocan los productos D y W, los puntos ficticios V' y M', y el punto de alimentación F sobre la línea que une M' con V'.",
      formula: "\\[M' \\; - \\; F \\; - \\; V'\\]",
      values: [
        ["D", `(${format(points.D.x)}, ${format(points.D.h)})`],
        ["W", `(${format(points.W.x)}, ${format(points.W.h)})`],
        ["F", `(${format(points.F.x)}, ${format(points.F.h)})`],
        ["V'", `(${format(points.V.x)}, ${format(points.V.h)})`],
        ["M'", `(${format(points.M.x)}, ${format(points.M.h)})`]
      ]
    },
    {
      short: "Construir etapas",
      tag: "Gráfico",
      title: "Construcción gráfica de etapas",
      text: "Cada etapa alterna una línea de amarre con una línea de operación hacia el punto ficticio correspondiente. La sección cambia al cruzar la alimentación.",
      formula: "\\[G_i \\leftrightarrow L_i \\rightarrow V' \\text{ o } M'\\]",
      values: [
        ["Etapas", stages.length],
        ["Rectificación", rectifying],
        ["Agotamiento", stripping],
        ["Primera xL", firstStage ? firstStage.L.x : "—"],
        ["Última xL", lastStage ? lastStage.L.x : "—"]
      ]
    },
    {
      short: "Interpretar salida",
      tag: "Resultado",
      title: "Interpretación del resultado",
      text: "El número de etapas es una aproximación visual. La tabla resume los puntos usados en la construcción y permite revisar el cambio entre secciones.",
      formula: "\\[N_{aprox}=N_{rectificación}+N_{agotamiento}\\]",
      values: [
        ["N aprox.", stages.length],
        ["Sección final", lastStage ? lastStage.section : "—"],
        ["xB objetivo", p.xB],
        ["xL final", lastStage ? lastStage.L.x : "—"]
      ]
    }
  ];
}

function setActiveSolverStep(index) {
  if (!solverStepData.length) {
    return;
  }

  activeSolverStep = clamp(index, 0, solverStepData.length - 1);
  renderSolverSteps();
}

function renderActiveSolverStep() {
  const step = solverStepData[activeSolverStep];

  if (!step) {
    stepDetail.innerHTML = "";
    return;
  }

  const values = step.values.map(([label, value]) => `
    <div class="value-pill">
      <span>${label}</span>
      <strong>${formatValue(value)}</strong>
    </div>
  `).join("");

  stepDetail.innerHTML = `
    <h3>${activeSolverStep + 1}. ${step.title}</h3>
    <p>${step.text}</p>
    <div class="formula-line">${step.formula}</div>
    <div class="value-grid">${values}</div>
  `;

  if (window.MathJax) {
    MathJax.typesetPromise([stepDetail]);
  }
}

function renderSolverMiniCards() {
  const { p, points, stages } = simulation;
  const DFlow = (p.zF - p.xB) / (p.xD - p.xB);
  const WFlow = 1 - DFlow;
  const lastStage = stages[stages.length - 1];
  const stageCompletion = lastStage ? Math.abs(lastStage.L.x - p.xB) : null;

  solverSteps.innerHTML = `
    <article class="solver-mini-card">
      <h3>Balance</h3>
      <p>D/F = <strong>${format(DFlow)}</strong><br>W/F = <strong>${format(WFlow)}</strong></p>
    </article>
    <article class="solver-mini-card">
      <h3>Alimentación</h3>
      <p>F = <strong>(${format(points.F.x)}, ${format(points.F.h)})</strong><br>sobre la línea M'-V'.</p>
    </article>
    <article class="solver-mini-card">
      <h3>Etapas</h3>
      <p>Construidas: <strong>${stages.length}</strong><br>Máximo permitido: <strong>${p.maxStages}</strong></p>
    </article>
    <article class="solver-mini-card">
      <h3>Cierre</h3>
      <p>Distancia a xB: <strong>${stageCompletion === null ? "—" : format(stageCompletion)}</strong><br>Objetivo: <strong>${format(p.xB)}</strong></p>
    </article>
  `;
}

function renderDiagnostics() {
  if (!simulation) {
    return;
  }

  const checks = buildDiagnostics();

  diagnosticsList.innerHTML = checks.map(check => `
    <div class="diagnostic-item ${check.level}">
      <div class="diagnostic-icon">${check.level === "ok" ? "✓" : check.level === "warn" ? "!" : "×"}</div>
      <div>
        <strong>${check.title}</strong>
        <p>${check.text}</p>
      </div>
    </div>
  `).join("");
}

function buildDiagnostics() {
  const { p, points, stages } = simulation;
  const checks = [];

  checks.push(
    p.xB < p.zF && p.zF < p.xD
      ? { level: "ok", title: "Orden de composiciones correcto", text: "Se cumple xB < zF < xD." }
      : { level: "error", title: "Orden de composiciones inválido", text: "Debe cumplirse xB < zF < xD para una separación binaria directa." }
  );

  checks.push(
    p.alpha > 1
      ? { level: "ok", title: "Volatilidad relativa válida", text: "α > 1 permite generar una curva de equilibrio útil para la separación." }
      : { level: "error", title: "Volatilidad relativa inválida", text: "α debe ser mayor que 1." }
  );

  checks.push(
    p.reflux > 0
      ? { level: "ok", title: "Relación de reflujo positiva", text: "R > 0 permite construir una zona de rectificación." }
      : { level: "error", title: "Relación de reflujo inválida", text: "R debe ser mayor que cero." }
  );

  checks.push(
    points.F.h >= Math.min(points.M.h, points.V.h) && points.F.h <= Math.max(points.M.h, points.V.h)
      ? { level: "ok", title: "Alimentación colineal", text: "F queda entre M' y V' sobre la línea de alimentación." }
      : { level: "warn", title: "Revisar punto de alimentación", text: "F no queda visualmente entre los puntos ficticios." }
  );

  const lastStage = stages[stages.length - 1];
  if (lastStage) {
    checks.push(
      lastStage.L.x <= p.xB + 0.035
        ? { level: "ok", title: "Separación alcanzada", text: `La última etapa llega cerca de xB. xL final = ${format(lastStage.L.x)}.` }
        : { level: "warn", title: "Aumentar etapas máximas", text: `La construcción no alcanzó xB. xL final = ${format(lastStage.L.x)}.` }
    );
  }

  checks.push(
    stages.length < p.maxStages
      ? { level: "ok", title: "Construcción cerrada", text: "El cálculo terminó antes del límite máximo de etapas." }
      : { level: "warn", title: "Límite de etapas alcanzado", text: "Se llegó al máximo de etapas configurado." }
  );

  return checks;
}

function buildSolverText() {
  if (!solverStepData.length) {
    return "";
  }

  const lines = [
    "SOLUCIÓN GUIADA PONCHON-SAVARIT",
    "================================",
    ""
  ];

  solverStepData.forEach((step, index) => {
    lines.push(`${index + 1}. ${step.title}`);
    lines.push(step.text);
    step.values.forEach(([label, value]) => {
      lines.push(`   ${label}: ${formatValue(value)}`);
    });
    lines.push("");
  });

  return lines.join("\n");
}

async function copySolverSteps() {
  await navigator.clipboard.writeText(solverText);
  copyStepsBtn.textContent = "Copiado";
  setTimeout(() => copyStepsBtn.textContent = "Copiar pasos", 1200);
}

function formatValue(value) {
  if (typeof value === "number") {
    return format(value);
  }

  return String(value);
}


init();


// Permite desplazar el diagrama arrastrando con el mouse.
// En móvil/tablet se mantiene el desplazamiento nativo del contenedor.
function enableDiagramDragScroll() {
  const diagramCard = document.querySelector(".diagram-card");

  if (!diagramCard) {
    return;
  }

  let isDragging = false;
  let startX = 0;
  let startY = 0;
  let startScrollLeft = 0;
  let startScrollTop = 0;

  diagramCard.addEventListener("mousedown", event => {
    if (event.button !== 0) {
      return;
    }

    isDragging = true;
    startX = event.clientX;
    startY = event.clientY;
    startScrollLeft = diagramCard.scrollLeft;
    startScrollTop = diagramCard.scrollTop;
    diagramCard.classList.add("dragging");
  });

  window.addEventListener("mousemove", event => {
    if (!isDragging) {
      return;
    }

    event.preventDefault();

    const deltaX = event.clientX - startX;
    const deltaY = event.clientY - startY;

    diagramCard.scrollLeft = startScrollLeft - deltaX;
    diagramCard.scrollTop = startScrollTop - deltaY;
  });

  window.addEventListener("mouseup", () => {
    isDragging = false;
    diagramCard.classList.remove("dragging");
  });
}

enableDiagramDragScroll();


// FIX 2: desplazamiento del diagrama con "manita" usando Pointer Events.
// setPointerCapture mantiene el arrastre activo aunque el cursor se mueva rápido
// o salga temporalmente del área capturada.
function enableDiagramPointerDragScroll() {
  const diagramCard = document.querySelector(".diagram-card");
  const canvas = document.getElementById("diagramCanvas");

  if (!diagramCard || !canvas || diagramCard.dataset.dragReady === "true") {
    return;
  }

  diagramCard.dataset.dragReady = "true";

  let dragLayer = diagramCard.querySelector(".diagram-drag-layer");

  if (!dragLayer) {
    dragLayer = document.createElement("div");
    dragLayer.className = "diagram-drag-layer";
    dragLayer.setAttribute("aria-hidden", "true");
    diagramCard.appendChild(dragLayer);
  }

  let isDragging = false;
  let startX = 0;
  let startY = 0;
  let startScrollLeft = 0;
  let startScrollTop = 0;
  let activePointerId = null;

  dragLayer.addEventListener("pointerdown", event => {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }

    isDragging = true;
    activePointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    startScrollLeft = diagramCard.scrollLeft;
    startScrollTop = diagramCard.scrollTop;

    diagramCard.classList.add("dragging");
    dragLayer.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  dragLayer.addEventListener("pointermove", event => {
    if (!isDragging || event.pointerId !== activePointerId) {
      return;
    }

    const deltaX = event.clientX - startX;
    const deltaY = event.clientY - startY;

    diagramCard.scrollLeft = startScrollLeft - deltaX;
    diagramCard.scrollTop = startScrollTop - deltaY;

    event.preventDefault();
  });

  function stopDragging(event) {
    if (activePointerId !== null && event.pointerId !== activePointerId) {
      return;
    }

    if (activePointerId !== null && dragLayer.hasPointerCapture(activePointerId)) {
      dragLayer.releasePointerCapture(activePointerId);
    }

    isDragging = false;
    activePointerId = null;
    diagramCard.classList.remove("dragging");
  }

  dragLayer.addEventListener("pointerup", stopDragging);
  dragLayer.addEventListener("pointercancel", stopDragging);
  dragLayer.addEventListener("lostpointercapture", () => {
    isDragging = false;
    activePointerId = null;
    diagramCard.classList.remove("dragging");
  });
}

enableDiagramPointerDragScroll();
