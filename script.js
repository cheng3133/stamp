// 苏超城市邮票互动：数据、抽取、渲染相互独立，便于后续调整。
const DATA_URL = "data/stamps.json";
const STORAGE_KEY = "suchao-stamp-collection-v1";
const DRAW_DELAY = 1050;

let stamps = [];
let collectedIds = new Set();
let isDrawing = false;

const elements = {
  card: document.querySelector("#stamp-card"),
  resultFrame: document.querySelector("#result-frame"),
  stampImage: document.querySelector("#stamp-image"),
  imagePlaceholder: document.querySelector("#image-placeholder"),
  stampCaption: document.querySelector("#stamp-caption"),
  introCopy: document.querySelector("#intro-copy"),
  cityCopy: document.querySelector("#city-copy"),
  cityNumber: document.querySelector("#city-number"),
  cityName: document.querySelector("#city-name"),
  teamName: document.querySelector("#team-name"),
  cityTag: document.querySelector("#city-tag"),
  cityKeywords: document.querySelector("#city-keywords"),
  cityDescription: document.querySelector("#city-description"),
  drawStatus: document.querySelector("#draw-status"),
  drawButton: document.querySelector("#draw-button"),
  buttonLabel: document.querySelector("#button-label"),
  progressCount: document.querySelector("#progress-count"),
  progressStamps: document.querySelector("#progress-stamps"),
  completeMessage: document.querySelector("#complete-message"),
  resetButton: document.querySelector("#reset-button"),
  errorToast: document.querySelector("#error-toast")
};

/** 从 JSON 文件读取并校验邮票数据。 */
async function loadStamps() {
  const response = await fetch(DATA_URL, { cache: "no-store" });
  if (!response.ok) throw new Error(`数据读取失败（${response.status}）`);

  const data = await response.json();
  if (!Array.isArray(data) || !data.length) throw new Error("邮票数据为空或格式不正确");

  stamps = data.filter((stamp) =>
    stamp && stamp.id && stamp.city && stamp.team && stamp.image
  );
  if (!stamps.length) throw new Error("没有可用的城市邮票数据");

  restoreCollection();
  renderProgress();
  elements.drawButton.disabled = false;
  elements.buttonLabel.textContent = "抽取邮票";
}

/** 优先从未点亮城市中随机抽取；全部集齐后再从所有城市中抽取。 */
async function drawStamp() {
  if (isDrawing || !stamps.length) return;
  isDrawing = true;
  elements.drawButton.disabled = true;
  elements.card.disabled = true;
  elements.buttonLabel.textContent = "抽取中";
  elements.drawStatus.textContent = "正在抽取城市记忆";
  elements.drawStatus.classList.add("is-busy");

  // 每次重启动画，确保“再抽一次”仍有完整仪式感。
  elements.card.hidden = false;
  elements.resultFrame.hidden = true;
  elements.card.classList.remove("is-drawing");
  void elements.card.offsetWidth;
  elements.card.classList.add("is-drawing");

  const uncollected = stamps.filter((stamp) => !collectedIds.has(stamp.id));
  const pool = uncollected.length ? uncollected : stamps;
  const stamp = pool[Math.floor(Math.random() * pool.length)];

  await wait(DRAW_DELAY);
  renderStamp(stamp);
  isDrawing = false;
  elements.drawButton.disabled = false;
  elements.card.disabled = false;
}

/** 将抽中的城市渲染为邮票展框与文字展签。 */
function renderStamp(stamp) {
  const wasCollected = collectedIds.has(stamp.id);
  collectedIds.add(stamp.id);
  persistCollection();

  elements.stampImage.hidden = false;
  elements.imagePlaceholder.hidden = true;
  elements.stampImage.src = stamp.image;
  elements.stampImage.alt = `${stamp.city}城市纪念邮票`;
  elements.stampCaption.textContent = `${stamp.city} · 城市纪念邮票`;

  elements.cityNumber.textContent = String(stamps.indexOf(stamp) + 1).padStart(2, "0");
  elements.cityName.textContent = stamp.city;
  elements.teamName.textContent = stamp.team;
  elements.cityTag.textContent = stamp.tag || "";
  elements.cityDescription.textContent = stamp.description || "";
  elements.cityKeywords.replaceChildren(
    ...(Array.isArray(stamp.keywords) ? stamp.keywords : []).map((keyword) => {
      const chip = document.createElement("span");
      chip.textContent = keyword;
      return chip;
    })
  );

  elements.card.hidden = true;
  elements.card.classList.remove("is-drawing");
  elements.resultFrame.hidden = false;
  elements.introCopy.hidden = true;
  elements.cityCopy.hidden = false;
  restartAnimation(elements.resultFrame, "is-revealed");
  restartAnimation(elements.cityCopy, "is-revealed");

  elements.drawStatus.classList.remove("is-busy");
  elements.drawStatus.textContent = wasCollected ? "熟悉的城市记忆，再次抵达。" : "一座城市已收入你的纪念册。";
  elements.buttonLabel.textContent = "再抽一次";
  renderProgress(wasCollected ? null : stamp.id);
}

/** 根据保存状态渲染 13 城邮戳进度。 */
function renderProgress(justCollectedId = null) {
  elements.progressStamps.replaceChildren(
    ...stamps.map((stamp, index) => {
      const item = document.createElement("div");
      item.className = "progress-item";
      item.setAttribute("aria-label", `${stamp.city}：${collectedIds.has(stamp.id) ? "已点亮" : "未点亮"}`);
      if (collectedIds.has(stamp.id)) item.classList.add("is-collected");
      if (stamp.id === justCollectedId) item.classList.add("just-collected");

      const dot = document.createElement("span");
      dot.className = "progress-dot";
      dot.textContent = String(index + 1).padStart(2, "0");
      dot.setAttribute("aria-hidden", "true");

      const name = document.createElement("span");
      name.className = "progress-name";
      name.textContent = stamp.city;
      name.setAttribute("aria-hidden", "true");
      item.append(dot, name);
      return item;
    })
  );

  const count = stamps.filter((stamp) => collectedIds.has(stamp.id)).length;
  elements.progressCount.textContent = `${count} / ${stamps.length}`;
  elements.completeMessage.hidden = count !== stamps.length;
}

/** 清空本机保存的集邮状态并恢复抽取前界面。 */
function resetCollection() {
  if (isDrawing) return;
  collectedIds.clear();
  try { localStorage.removeItem(STORAGE_KEY); } catch (_) { /* 隐私模式下仍可在本次页面使用 */ }

  elements.resultFrame.hidden = true;
  elements.card.hidden = false;
  elements.introCopy.hidden = false;
  elements.cityCopy.hidden = true;
  elements.drawStatus.textContent = "集邮册已重置。";
  elements.buttonLabel.textContent = "抽取邮票";
  renderProgress();
}

function restoreCollection() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    const validIds = new Set(stamps.map((stamp) => stamp.id));
    collectedIds = new Set(Array.isArray(saved) ? saved.filter((id) => validIds.has(id)) : []);
  } catch (_) {
    collectedIds = new Set();
  }
}

function persistCollection() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...collectedIds])); } catch (_) { /* 保留内存状态 */ }
}

function restartAnimation(element, className) {
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
}

function wait(milliseconds) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

function showError(message) {
  elements.errorToast.textContent = message;
  elements.errorToast.hidden = false;
}

elements.drawButton.addEventListener("click", drawStamp);
elements.card.addEventListener("click", drawStamp);
elements.resetButton.addEventListener("click", resetCollection);
elements.stampImage.addEventListener("error", () => {
  elements.stampImage.hidden = true;
  elements.imagePlaceholder.hidden = false;
});
elements.stampImage.addEventListener("load", () => {
  elements.stampImage.hidden = false;
  elements.imagePlaceholder.hidden = true;
});

loadStamps().catch((error) => {
  console.error(error);
  elements.buttonLabel.textContent = "暂时无法抽取";
  elements.drawStatus.textContent = "请通过本地服务器或已部署的网址打开页面。";
  showError("未能读取邮票数据，请检查 data/stamps.json 是否存在。");
});
