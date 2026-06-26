const STORAGE_KEY = "executive-board-data-v1";

const seedData = {
  tasks: [
    { id: crypto.randomUUID(), name: "完成 A 客户年度框架合同签署", department: "销售中心", priority: "P0", owner: "张总", collaborators: "法务、财务", progress: 75, status: "风险", dueDate: "2026-07-03", nextAction: "确认付款条款让步边界，并安排终版合同评审。", update: "客户已接受价格方案，付款周期仍需管理层确认。", needsDecision: true },
    { id: crypto.randomUUID(), name: "上线费用审批新流程", department: "财务部", priority: "P1", owner: "李经理", collaborators: "行政、人事", progress: 50, status: "正常", dueDate: "2026-07-10", nextAction: "完成部门试运行反馈收集。", update: "试运行覆盖三个部门，审批时长下降约 30%。", needsDecision: false },
    { id: crypto.randomUUID(), name: "交付 XX 项目第一阶段验收", department: "交付中心", priority: "P0", owner: "王总", collaborators: "产品、研发", progress: 25, status: "阻塞", dueDate: "2026-06-30", nextAction: "协调客户确认验收口径并补齐测试环境。", update: "客户测试环境迟迟未开放，影响验收。", needsDecision: true }
  ],
  issues: [
    { id: crypto.randomUUID(), title: "重点客户回款周期拉长，影响现金流预测", impact: "现金流、收入确认", severity: "高", owner: "财务负责人", status: "待决策", dueDate: "2026-07-01", rootCause: "合同账期与交付节点未充分绑定。", solution: "新增大客户付款节点预警，并由销售负责人参与回款周会。", decision: "是否调整大客户授信额度和合同付款模板。", review: "" },
    { id: crypto.randomUUID(), title: "研发排期频繁变更，影响产品发布节奏", impact: "产品发布、客户承诺", severity: "中", owner: "产品负责人", status: "处理中", dueDate: "2026-07-08", rootCause: "需求优先级入口分散，临时插单过多。", solution: "建立 P0 需求审批机制，非 P0 统一进入月度排期。", decision: "", review: "" }
  ]
};

let state = loadState();
let activeView = "dashboard";

const elements = {
  metricFocus: document.querySelector("#metricFocus"), metricDone: document.querySelector("#metricDone"), metricDelayed: document.querySelector("#metricDelayed"), metricBlocked: document.querySelector("#metricBlocked"), metricDecision: document.querySelector("#metricDecision"), metricRisk: document.querySelector("#metricRisk"),
  priorityList: document.querySelector("#priorityList"), attentionList: document.querySelector("#attentionList"), tasksTable: document.querySelector("#tasksTable"), issuesTable: document.querySelector("#issuesTable"), statusFilter: document.querySelector("#statusFilter"), searchInput: document.querySelector("#searchInput"), dialog: document.querySelector("#itemDialog"), form: document.querySelector("#itemForm")
};

document.querySelectorAll(".tab").forEach((button) => {
  button.addEventListener("click", () => {
    activeView = button.dataset.view;
    document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab === button));
    document.querySelectorAll(".view").forEach((view) => view.classList.remove("active-view"));
    document.querySelector(`#${activeView}View`).classList.add("active-view");
    render();
  });
});
document.querySelectorAll("[data-open-form]").forEach((button) => button.addEventListener("click", () => openForm(button.dataset.openForm)));
elements.statusFilter.addEventListener("change", render);
elements.searchInput.addEventListener("input", render);
document.querySelector("#closeDialogBtn").addEventListener("click", closeForm);
document.querySelector("#cancelBtn").addEventListener("click", closeForm);
document.querySelector("#resetBtn").addEventListener("click", resetData);
document.querySelector("#exportBtn").addEventListener("click", exportData);
document.querySelector("#importInput").addEventListener("change", importData);
elements.form.addEventListener("submit", saveItem);
render();

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return structuredClone(seedData);
  try {
    const parsed = JSON.parse(saved);
    return { tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [], issues: Array.isArray(parsed.issues) ? parsed.issues : [] };
  } catch { return structuredClone(seedData); }
}
function persist() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function render() { renderMetrics(); renderDashboard(); renderTables(); }
function renderMetrics() {
  const needsDecision = state.tasks.filter((task) => task.needsDecision).length + state.issues.filter((issue) => issue.status === "待决策" || issue.decision.trim()).length;
  elements.metricFocus.textContent = state.tasks.filter((task) => task.priority === "P0" && task.status !== "完成").length;
  elements.metricDone.textContent = state.tasks.filter((task) => task.status === "完成").length;
  elements.metricDelayed.textContent = state.tasks.filter((task) => task.status === "延期").length;
  elements.metricBlocked.textContent = state.tasks.filter((task) => task.status === "阻塞").length;
  elements.metricDecision.textContent = needsDecision;
  elements.metricRisk.textContent = state.issues.filter((issue) => issue.severity === "高" && issue.status !== "已解决").length;
}
function renderDashboard() {
  const priorities = filteredTasks().filter((task) => task.priority === "P0" || task.status !== "正常").sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority) || new Date(a.dueDate) - new Date(b.dueDate));
  elements.priorityList.innerHTML = priorities.length ? priorities.map(renderPriorityItem).join("") : `<p class="empty-state">暂无重点事项。</p>`;
  const attentionItems = [...filteredTasks().filter((task) => ["风险", "延期", "阻塞"].includes(task.status) || task.needsDecision).map((task) => ({ type: "task", ...task })), ...filteredIssues().filter((issue) => issue.severity === "高" || issue.status === "待决策").map((issue) => ({ type: "issue", ...issue }))];
  elements.attentionList.innerHTML = attentionItems.length ? attentionItems.map(renderAttentionItem).join("") : `<p class="empty-state">暂无需要管理层关注的异常。</p>`;
}
function renderTables() {
  const tasks = filteredTasks();
  const issues = filteredIssues();
  elements.tasksTable.innerHTML = tasks.length ? tasks.map((task) => `<tr><td><strong>${escapeHtml(task.name)}</strong><br><span class="muted">${escapeHtml(task.update)}</span></td><td>${escapeHtml(task.department)}</td><td><span class="priority-badge">${task.priority}</span></td><td>${escapeHtml(task.owner)}</td><td>${task.progress}%<div class="progress-track"><div class="progress-fill" style="width:${task.progress}%"></div></div></td><td>${statusBadge(task.status)}</td><td>${formatDate(task.dueDate)}</td><td>${escapeHtml(task.nextAction)}</td><td>${actionButtons("task", task.id)}</td></tr>`).join("") : `<tr><td colspan="9" class="empty-state">暂无事项。</td></tr>`;
  elements.issuesTable.innerHTML = issues.length ? issues.map((issue) => `<tr><td><strong>${escapeHtml(issue.title)}</strong><br><span class="muted">${escapeHtml(issue.rootCause)}</span></td><td>${escapeHtml(issue.impact)}</td><td>${escapeHtml(issue.severity)}</td><td>${escapeHtml(issue.owner)}</td><td>${statusBadge(issue.status)}</td><td>${formatDate(issue.dueDate)}</td><td>${escapeHtml(issue.decision || "无")}</td><td>${actionButtons("issue", issue.id)}</td></tr>`).join("") : `<tr><td colspan="8" class="empty-state">暂无问题。</td></tr>`;
  bindRowActions();
}
function renderPriorityItem(task) {
  return `<article class="item-row"><div class="item-top"><p class="item-title">${escapeHtml(task.name)}</p>${statusBadge(task.status)}</div><div class="item-meta"><span>${task.priority}</span><span>${escapeHtml(task.department)}</span><span>负责人：${escapeHtml(task.owner)}</span><span>截止：${formatDate(task.dueDate)}</span></div><div class="progress-track"><div class="progress-fill" style="width:${task.progress}%"></div></div><div class="item-meta"><span>下一步：${escapeHtml(task.nextAction)}</span></div></article>`;
}
function renderAttentionItem(item) {
  const title = item.type === "task" ? item.name : item.title;
  const detail = item.type === "task" ? item.nextAction : item.decision || item.solution;
  return `<article class="item-row"><div class="item-top"><p class="item-title">${escapeHtml(title)}</p>${statusBadge(item.status)}</div><div class="item-meta"><span>${item.type === "task" ? "事项" : "问题"}</span><span>负责人：${escapeHtml(item.owner)}</span><span>截止：${formatDate(item.dueDate)}</span></div><div class="item-meta"><span>${escapeHtml(detail || "待补充处理动作")}</span></div></article>`;
}
function filteredTasks() { return state.tasks.filter((task) => matchesFilters([task.name, task.department, task.owner, task.status, task.priority, task.nextAction, task.update], task.status)); }
function filteredIssues() { return state.issues.filter((issue) => matchesFilters([issue.title, issue.impact, issue.owner, issue.status, issue.severity, issue.decision, issue.solution], issue.status)); }
function matchesFilters(fields, status) {
  const wantedStatus = elements.statusFilter.value;
  const keyword = elements.searchInput.value.trim().toLowerCase();
  return (wantedStatus === "all" || status === wantedStatus) && (!keyword || fields.some((field) => String(field || "").toLowerCase().includes(keyword)));
}
function openForm(type, id = "") {
  document.querySelector("#itemType").value = type;
  document.querySelector("#itemId").value = id;
  document.querySelector("#dialogTitle").textContent = `${id ? "编辑" : "新增"}${type === "task" ? "事项" : "问题"}`;
  document.querySelector("#taskFields").classList.toggle("hidden", type !== "task");
  document.querySelector("#issueFields").classList.toggle("hidden", type !== "issue");
  elements.form.reset();
  if (id) fillForm(type, type === "task" ? state.tasks.find((task) => task.id === id) : state.issues.find((issue) => issue.id === id));
  elements.dialog.showModal();
}
function closeForm() { elements.dialog.close(); }
function fillForm(type, item) {
  if (!item) return;
  if (type === "task") {
    setValue("taskName", item.name); setValue("taskDepartment", item.department); setValue("taskPriority", item.priority); setValue("taskOwner", item.owner); setValue("taskCollaborators", item.collaborators); setValue("taskProgress", String(item.progress)); setValue("taskStatus", item.status); setValue("taskDueDate", item.dueDate); setValue("taskNextAction", item.nextAction); setValue("taskUpdate", item.update); document.querySelector("#taskNeedsDecision").checked = item.needsDecision;
  } else {
    setValue("issueTitle", item.title); setValue("issueImpact", item.impact); setValue("issueSeverity", item.severity); setValue("issueOwner", item.owner); setValue("issueStatus", item.status); setValue("issueDueDate", item.dueDate); setValue("issueRootCause", item.rootCause); setValue("issueSolution", item.solution); setValue("issueDecision", item.decision); setValue("issueReview", item.review);
  }
}
function saveItem(event) {
  event.preventDefault();
  const type = document.querySelector("#itemType").value;
  const id = document.querySelector("#itemId").value || crypto.randomUUID();
  const collection = type === "task" ? state.tasks : state.issues;
  const index = collection.findIndex((item) => item.id === id);
  const item = type === "task" ? readTaskForm(id) : readIssueForm(id);
  if (!isValidItem(type, item)) return;
  if (index >= 0) collection[index] = item; else collection.unshift(item);
  persist(); closeForm(); render();
}
function readTaskForm(id) { return { id, name: getValue("taskName"), department: getValue("taskDepartment"), priority: getValue("taskPriority"), owner: getValue("taskOwner"), collaborators: getValue("taskCollaborators"), progress: Number(getValue("taskProgress")), status: getValue("taskStatus"), dueDate: getValue("taskDueDate"), nextAction: getValue("taskNextAction"), update: getValue("taskUpdate"), needsDecision: document.querySelector("#taskNeedsDecision").checked }; }
function readIssueForm(id) { return { id, title: getValue("issueTitle"), impact: getValue("issueImpact"), severity: getValue("issueSeverity"), owner: getValue("issueOwner"), status: getValue("issueStatus"), dueDate: getValue("issueDueDate"), rootCause: getValue("issueRootCause"), solution: getValue("issueSolution"), decision: getValue("issueDecision"), review: getValue("issueReview") }; }
function isValidItem(type, item) {
  const required = type === "task" ? [item.name, item.department, item.owner, item.dueDate, item.nextAction] : [item.title, item.impact, item.owner, item.dueDate, item.solution];
  if (required.every(Boolean)) return true;
  alert(type === "task" ? "请补充事项名称、部门、负责人、截止日期和下一步动作。" : "请补充问题描述、影响范围、负责人、截止日期和解决方案。");
  return false;
}
function bindRowActions() {
  document.querySelectorAll("[data-edit]").forEach((button) => button.addEventListener("click", () => openForm(button.dataset.type, button.dataset.edit)));
  document.querySelectorAll("[data-delete]").forEach((button) => button.addEventListener("click", () => {
    if (!confirm("确认删除这条记录？")) return;
    if (button.dataset.type === "task") state.tasks = state.tasks.filter((task) => task.id !== button.dataset.delete); else state.issues = state.issues.filter((issue) => issue.id !== button.dataset.delete);
    persist(); render();
  }));
}
function actionButtons(type, id) { return `<div class="row-actions"><button class="text-button" data-type="${type}" data-edit="${id}" type="button">编辑</button><button class="text-button delete-button" data-type="${type}" data-delete="${id}" type="button">删除</button></div>`; }
function statusBadge(status) {
  const className = { "正常": "status-normal", "完成": "status-complete", "已解决": "status-resolved", "风险": "status-risk", "处理中": "status-processing", "待决策": "status-decision", "延期": "status-delayed", "阻塞": "status-blocked", "待处理": "status-open" }[status] || "status-paused";
  return `<span class="status-badge ${className}">${status}</span>`;
}
function priorityRank(priority) { return { P0: 0, P1: 1, P2: 2 }[priority] ?? 9; }
function getValue(id) { return document.querySelector(`#${id}`).value.trim(); }
function setValue(id, value) { document.querySelector(`#${id}`).value = value || ""; }
function formatDate(value) { return value || "未设置"; }
function escapeHtml(value) { return String(value || "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;"); }
function resetData() { if (!confirm("确认恢复演示数据？当前本地数据会被覆盖。")) return; state = structuredClone(seedData); persist(); render(); }
function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = `executive-board-${new Date().toISOString().slice(0, 10)}.json`; link.click(); URL.revokeObjectURL(url);
}
function importData(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!Array.isArray(data.tasks) || !Array.isArray(data.issues)) throw new Error("Invalid data");
      state = data; persist(); render();
    } catch { alert("导入失败，请选择由本系统导出的 JSON 文件。"); }
    event.target.value = "";
  };
  reader.readAsText(file);
}
