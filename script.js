const categories = {
  class: { label: "Class", color: "#cfe7dc", text: "#236452" },
  rehearsal: { label: "Rehearsal", color: "#d8e5ef", text: "#305b7a" },
  deadline: { label: "Deadline", color: "#f2dcdc", text: "#87514e" },
  personal: { label: "Personal", color: "#f0e3b9", text: "#715d22" }
};

function readSharedPayload() {
  const encoded = new URLSearchParams(window.location.search).get("share");
  if (!encoded) return null;
  try {
    let value = encoded.replace(/-/g, "+").replace(/_/g, "/");
    value += "=".repeat((4 - value.length % 4) % 4);
    return JSON.parse(decodeURIComponent(escape(atob(value))));
  } catch { return null; }
}
const sharedPayload = readSharedPayload();

const starterEvents = [
  { id: "sample-1", title: "Physics lecture", date: "2026-08-03", time: "09:00", category: "class" },
  { id: "sample-2", title: "Choir rehearsal", date: "2026-08-05", time: "15:30", category: "rehearsal" },
  { id: "sample-3", title: "Essay due", date: "2026-08-07", time: "", category: "deadline" },
  { id: "sample-4", title: "Coffee with Maya", date: "2026-08-09", time: "11:00", category: "personal" },
  { id: "sample-5", title: "Math study group", date: "2026-08-12", time: "16:00", category: "class" },
  { id: "sample-6", title: "Dance rehearsal", date: "2026-08-15", time: "14:00", category: "rehearsal" },
  { id: "sample-7", title: "Project draft", date: "2026-08-19", time: "", category: "deadline" },
  { id: "sample-8", title: "Movie night", date: "2026-08-21", time: "19:00", category: "personal" },
  { id: "sample-9", title: "History seminar", date: "2026-08-24", time: "10:30", category: "class" },
  { id: "sample-10", title: "Band rehearsal", date: "2026-08-27", time: "17:00", category: "rehearsal" },
  { id: "sample-11", title: "Lab report due", date: "2026-08-31", time: "", category: "deadline" }
];

const state = {
  viewDate: sharedPayload?.month ? new Date(`${sharedPayload.month}-01T12:00:00`) : new Date(2026, 7, 1),
  readOnly: !!sharedPayload,
  account: loadSession(),
  events: [],
  tags: [],
  dateTags: {},
  activeTags: new Set(),
  filters: new Set(Object.keys(categories)),
  query: ""
};
loadAccountData();

const grid = document.querySelector("#calendarGrid");
const title = document.querySelector("#monthTitle");
const count = document.querySelector("#eventCount");
const modal = document.querySelector("#eventModal");
const form = document.querySelector("#eventForm");
const filterMenu = document.querySelector(".filter-menu");

function getAccounts() { try { return JSON.parse(localStorage.getItem("daymark-accounts")) || {}; } catch { return {}; } }
function loadSession() { return localStorage.getItem("daymark-session") || ""; }
function loadAccountData() {
  if (sharedPayload) {
    state.events = Array.isArray(sharedPayload.events) ? sharedPayload.events : [];
    state.tags = [];
    state.dateTags = {};
    state.activeTags = new Set();
    return;
  }
  if (state.account) {
    const account = getAccounts()[state.account];
    state.events = account?.events || [];
    state.tags = account?.tags || [];
    state.dateTags = account?.dateTags || {};
  } else {
    try { state.events = JSON.parse(localStorage.getItem("daymark-guest-events")) || starterEvents; } catch { state.events = starterEvents; }
    try { state.tags = JSON.parse(localStorage.getItem("daymark-guest-tags")) || []; } catch { state.tags = []; }
    try { state.dateTags = JSON.parse(localStorage.getItem("daymark-guest-date-tags")) || {}; } catch { state.dateTags = {}; }
  }
  state.activeTags = new Set(state.tags.map(t => t.id));
}
function saveData() {
  if (state.account) {
    const accounts = getAccounts();
    if (!accounts[state.account]) return;
    accounts[state.account].events = state.events;
    accounts[state.account].tags = state.tags;
    accounts[state.account].dateTags = state.dateTags;
    localStorage.setItem("daymark-accounts", JSON.stringify(accounts));
  } else {
    localStorage.setItem("daymark-guest-events", JSON.stringify(state.events));
    localStorage.setItem("daymark-guest-tags", JSON.stringify(state.tags));
    localStorage.setItem("daymark-guest-date-tags", JSON.stringify(state.dateTags));
  }
}
function saveEvents() { saveData(); }
function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function prettyTime(time) {
  if (!time) return "";
  const [h, m] = time.split(":");
  return new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" }).format(new Date(2000, 0, 1, +h, +m));
}

function render() {
  const year = state.viewDate.getFullYear();
  const month = state.viewDate.getMonth();
  title.innerHTML = `${state.viewDate.toLocaleString("en", { month: "long" })} <span>${year}</span>`;
  const first = new Date(year, month, 1);
  const mondayOffset = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - mondayOffset);
  grid.innerHTML = "";

  for (let i = 0; i < 42; i++) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    const key = dateKey(date);
    const cell = document.createElement("div");
    cell.className = "day-cell";
    if (date.getMonth() !== month) cell.classList.add("outside");
    if (key === dateKey(new Date())) cell.classList.add("today");
    cell.dataset.date = key;
    cell.innerHTML = `<span class="day-number">${date.getDate()}</span><button class="quick-add" type="button" aria-label="Add event on ${key}">+</button><div class="date-tags"></div><div class="events"></div>`;
    if (!state.readOnly) {
      cell.querySelector(".quick-add").addEventListener("click", () => openModal(key));
      cell.addEventListener("dblclick", e => { if (!e.target.closest(".event")) openModal(key); });
      setupDrop(cell);
    }
    renderDateTags(cell, key);
    grid.appendChild(cell);
  }

  state.events
    .filter(e => e.date >= dateKey(start) && e.date <= dateKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + 41)))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .forEach(renderEvent);

  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
  const monthCount = state.events.filter(e => e.date.startsWith(monthPrefix)).length;
  count.textContent = `${monthCount} ${monthCount === 1 ? "plan" : "plans"}`;
  if (state.readOnly) document.querySelector(".month-summary").textContent = "A shared snapshot of this month.";
  else document.querySelector(".month-summary").lastChild.textContent = monthCount ? " this month. You’re in good shape." : " this month. Plenty of room to make it yours.";
}

function renderDateTags(cell, key) {
  const holder = cell.querySelector(".date-tags");
  (state.dateTags[key] || []).forEach(id => {
    const tag = state.tags.find(t => t.id === id);
    if (!tag) return;
    const chip = document.createElement("button");
    chip.type = "button"; chip.className = "date-tag"; chip.style.background = tag.color;
    chip.textContent = tag.name; chip.title = `${tag.name} — click to remove from this date`;
    chip.addEventListener("click", () => { state.dateTags[key] = state.dateTags[key].filter(x => x !== id); saveData(); render(); showToast("Tag removed from date"); });
    holder.appendChild(chip);
  });
}

function renderEvent(event) {
  const holder = grid.querySelector(`[data-date="${event.date}"] .events`);
  if (!holder) return;
  const item = document.createElement("button");
  const category = categories[event.category] || categories.personal;
  item.className = "event";
  item.type = "button";
  item.draggable = !state.readOnly;
  item.dataset.id = event.id;
  item.style.background = category.color;
  item.style.color = category.text;
  item.title = `${event.title}${event.time ? ` at ${prettyTime(event.time)}` : ""}${state.readOnly ? "" : " — click to edit"}`;
  const eventTags = (event.tags || []).map(id => state.tags.find(t => t.id === id)).filter(Boolean);
  const dots = eventTags.length ? `<span class="event-tag-dots">${eventTags.map(t => `<i style="background:${t.color}" title="${escapeHTML(t.name)}"></i>`).join("")}</span>` : "";
  item.innerHTML = `${event.time ? `<small>${prettyTime(event.time)}</small>` : ""}${escapeHTML(event.title)}${dots}`;
  const tagMatches = !eventTags.length || eventTags.some(t => state.activeTags.has(t.id));
  const matches = state.filters.has(event.category) && tagMatches && event.title.toLowerCase().includes(state.query.toLowerCase());
  if (!matches) item.classList.add("filtered");
  if (!state.readOnly) item.addEventListener("click", () => openModal(event.date, event));
  item.addEventListener("dragstart", e => { if (!state.readOnly) e.dataTransfer.setData("text/plain", event.id); });
  item.addEventListener("dragover", e => { if (e.dataTransfer.types.includes("application/x-daymark-tag")) { e.preventDefault(); e.stopPropagation(); item.classList.add("tag-over"); } });
  item.addEventListener("dragleave", () => item.classList.remove("tag-over"));
  item.addEventListener("drop", e => {
    const tagId = e.dataTransfer.getData("application/x-daymark-tag");
    if (!tagId) return;
    e.preventDefault(); e.stopPropagation(); item.classList.remove("tag-over");
    event.tags ||= [];
    if (!event.tags.includes(tagId)) event.tags.push(tagId); else event.tags = event.tags.filter(id => id !== tagId);
    saveData(); render(); showToast(event.tags.includes(tagId) ? "Tag added" : "Tag removed");
  });
  holder.appendChild(item);
}

function setupDrop(cell) {
  cell.addEventListener("dragover", e => { e.preventDefault(); cell.classList.add("drag-over"); });
  cell.addEventListener("dragleave", () => cell.classList.remove("drag-over"));
  cell.addEventListener("drop", e => {
    e.preventDefault(); cell.classList.remove("drag-over");
    const tagId = e.dataTransfer.getData("application/x-daymark-tag");
    if (tagId) {
      state.dateTags[cell.dataset.date] ||= [];
      if (!state.dateTags[cell.dataset.date].includes(tagId)) state.dateTags[cell.dataset.date].push(tagId);
      saveData(); render(); showToast("Tag added to date"); return;
    }
    const event = state.events.find(x => x.id === e.dataTransfer.getData("text/plain"));
    if (!event) return;
    event.date = cell.dataset.date;
    saveEvents(); render(); showToast("Event moved");
  });
}

function openModal(date = dateKey(new Date()), event = null) {
  form.reset();
  document.querySelector("#eventId").value = event?.id || "";
  document.querySelector("#eventName").value = event?.title || "";
  document.querySelector("#eventDate").value = event?.date || date;
  document.querySelector("#eventTime").value = event?.time || "";
  const category = event?.category || "class";
  form.querySelector(`[value="${category}"]`).checked = true;
  renderEventTagOptions(event?.tags || state.dateTags[date] || []);
  document.querySelector("#modalTitle").textContent = event ? "Edit your plan" : "Add something";
  document.querySelector(".save-button").textContent = event ? "Save changes" : "Add to month";
  document.querySelector(".delete-button").hidden = !event;
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  setTimeout(() => document.querySelector("#eventName").focus(), 50);
}

function renderEventTagOptions(selected = []) {
  const holder = document.querySelector("#eventTagOptions");
  holder.innerHTML = state.tags.length ? state.tags.map(tag => `<label class="event-tag-choice"><input type="checkbox" name="eventTags" value="${tag.id}" ${selected.includes(tag.id) ? "checked" : ""}><i class="dot" style="background:${tag.color}"></i>${escapeHTML(tag.name)}</label>`).join("") : `<p class="no-tags-note">Create tags from the Tags panel first.</p>`;
}
function closeModal() { modal.hidden = true; document.body.style.overflow = ""; }
function escapeHTML(value) { const el = document.createElement("div"); el.textContent = value; return el.innerHTML; }
function showToast(message) {
  const toast = document.querySelector(".toast"); toast.textContent = message; toast.classList.add("show");
  clearTimeout(showToast.timer); showToast.timer = setTimeout(() => toast.classList.remove("show"), 1800);
}

function buildControls() {
  document.querySelector("#categoryOptions").innerHTML = Object.entries(categories).map(([key, c]) =>
    `<label class="category-label"><input type="radio" name="category" value="${key}" required><span class="dot" style="background:${c.text}"></span>${c.label}</label>`
  ).join("");
  document.querySelector("#legend").innerHTML = Object.values(categories).map(c => `<span><i class="dot" style="background:${c.text}"></i>${c.label}</span>`).join("");
  filterMenu.innerHTML = Object.entries(categories).map(([key, c]) => `<button class="filter-option" data-category="${key}" aria-pressed="true"><i class="dot" style="background:${c.text}"></i>${c.label}</button>`).join("");
  filterMenu.querySelectorAll("button").forEach(button => button.addEventListener("click", () => {
    const key = button.dataset.category;
    state.filters.has(key) ? state.filters.delete(key) : state.filters.add(key);
    button.setAttribute("aria-pressed", state.filters.has(key));
    document.querySelector("#filterCount").textContent = state.filters.size === 4 ? "" : state.filters.size;
    render();
  }));
  renderTags();
  updateAccountUI();
}

function renderTags() {
  const list = document.querySelector("#tagList");
  if (!state.tags.length) {
    list.innerHTML = `<p class="tag-help">No tags yet. Add one above, then drag it onto an event.</p>`;
    return;
  }
  list.innerHTML = state.tags.map(tag => `<div class="tag-row"><button type="button" class="tag-chip ${state.activeTags.has(tag.id) ? "" : "inactive"}" draggable="true" data-tag="${tag.id}" title="Drag onto an event or date"><i class="dot" style="background:${tag.color}"></i>${escapeHTML(tag.name)}</button><input class="tag-color-edit" type="color" value="${tag.color}" data-color-tag="${tag.id}" aria-label="Change ${escapeHTML(tag.name)} color"><button type="button" class="tag-delete" data-delete-tag="${tag.id}" aria-label="Delete ${escapeHTML(tag.name)}">×</button></div>`).join("");
  list.querySelectorAll(".tag-chip").forEach(chip => {
    chip.addEventListener("dragstart", e => { e.dataTransfer.setData("application/x-daymark-tag", chip.dataset.tag); e.dataTransfer.effectAllowed = "copy"; });
    chip.addEventListener("click", () => {
      const id = chip.dataset.tag;
      state.activeTags.has(id) ? state.activeTags.delete(id) : state.activeTags.add(id);
      renderTags(); render();
    });
  });
  list.querySelectorAll(".tag-color-edit").forEach(input => input.addEventListener("input", () => {
    const tag = state.tags.find(t => t.id === input.dataset.colorTag);
    if (tag) tag.color = input.value;
    saveData(); renderTags(); render();
  }));
  list.querySelectorAll(".tag-delete").forEach(button => button.addEventListener("click", () => {
    const id = button.dataset.deleteTag;
    state.tags = state.tags.filter(t => t.id !== id);
    state.events.forEach(event => { event.tags = (event.tags || []).filter(tagId => tagId !== id); });
    Object.keys(state.dateTags).forEach(date => { state.dateTags[date] = state.dateTags[date].filter(tagId => tagId !== id); });
    state.activeTags.delete(id); saveData(); renderTags(); render(); showToast("Tag deleted");
  }));
}

function updateAccountUI() {
  const account = state.account ? getAccounts()[state.account] : null;
  document.querySelector(".avatar").textContent = account ? account.name.split(/\s+/).map(x => x[0]).join("").slice(0, 2).toUpperCase() : "?";
  document.querySelector(".account-summary").innerHTML = account ? `<strong>${escapeHTML(account.name)}</strong><small>${escapeHTML(account.email)}</small>` : `<strong>Guest</strong><small>Not signed in</small>`;
  document.querySelector(".account-action").hidden = !!account;
  document.querySelector(".logout-action").hidden = !account;
}

function openShareModal() {
  const month = `${state.viewDate.getFullYear()}-${String(state.viewDate.getMonth() + 1).padStart(2, "0")}`;
  const events = state.events.filter(event => event.date.startsWith(month)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const holder = document.querySelector("#shareEventList");
  holder.innerHTML = events.map(event => `<div class="share-event-row" data-share-id="${event.id}"><div class="share-event-info"><strong>${escapeHTML(event.title)}</strong><small>${new Date(`${event.date}T12:00:00`).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" })}${event.time ? ` · ${prettyTime(event.time)}` : ""}</small></div><div class="privacy-choice"><label><input type="radio" name="privacy-${event.id}" value="show" checked>Show</label><label><input type="radio" name="privacy-${event.id}" value="disguise">Disguise</label><label><input type="radio" name="privacy-${event.id}" value="hide">Hide</label></div></div>`).join("");
  document.querySelector(".share-empty").hidden = events.length > 0;
  document.querySelector(".create-link").disabled = !events.length;
  document.querySelector(".share-result").hidden = true;
  document.querySelector("#shareModal").hidden = false;
  document.body.style.overflow = "hidden";
}
function closeShareModal() { document.querySelector("#shareModal").hidden = true; document.body.style.overflow = ""; }
function createShareLink() {
  const month = `${state.viewDate.getFullYear()}-${String(state.viewDate.getMonth() + 1).padStart(2, "0")}`;
  const sharedEvents = [];
  document.querySelectorAll(".share-event-row").forEach(row => {
    const event = state.events.find(item => item.id === row.dataset.shareId);
    const choice = row.querySelector("input:checked").value;
    if (!event || choice === "hide") return;
    sharedEvents.push({
      id: `shared-${sharedEvents.length}`,
      title: choice === "disguise" ? "Personal" : event.title,
      date: event.date,
      time: event.time,
      category: choice === "disguise" ? "personal" : event.category,
      tags: []
    });
  });
  const json = JSON.stringify({ version: 1, month, events: sharedEvents });
  const encoded = btoa(unescape(encodeURIComponent(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const url = `${window.location.href.split(/[?#]/)[0]}?share=${encoded}`;
  document.querySelector("#shareUrl").value = url;
  document.querySelector(".share-result").hidden = false;
  document.querySelector(".share-result").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function openAuth() { document.querySelector("#authModal").hidden = false; document.body.style.overflow = "hidden"; }
function closeAuth() { document.querySelector("#authModal").hidden = true; document.body.style.overflow = ""; document.querySelector(".auth-error").textContent = ""; }
function switchAuthMode(mode) {
  document.querySelectorAll(".auth-tab").forEach(tab => tab.classList.toggle("active", tab.dataset.mode === mode));
  document.querySelector(".register-name").hidden = mode !== "register";
  document.querySelector("#authName").required = mode === "register";
  document.querySelector(".auth-submit").textContent = mode === "register" ? "Create my account" : "Log in";
  document.querySelector("#authPassword").autocomplete = mode === "register" ? "new-password" : "current-password";
  document.querySelector("#authForm").dataset.mode = mode;
  document.querySelector(".auth-error").textContent = "";
}

form.addEventListener("submit", e => {
  e.preventDefault();
  const id = document.querySelector("#eventId").value;
  const data = {
    id: id || `event-${Date.now()}`,
    title: document.querySelector("#eventName").value.trim(),
    date: document.querySelector("#eventDate").value,
    time: document.querySelector("#eventTime").value,
    category: form.elements.category.value
  };
  data.tags = [...form.querySelectorAll('input[name="eventTags"]:checked')].map(input => input.value);
  if (id) state.events[state.events.findIndex(x => x.id === id)] = data;
  else state.events.push(data);
  saveEvents();
  const eventMonth = new Date(`${data.date}T12:00:00`);
  state.viewDate = new Date(eventMonth.getFullYear(), eventMonth.getMonth(), 1);
  closeModal(); render(); showToast(id ? "Plan updated" : "Added to your month");
});

document.querySelector(".delete-button").addEventListener("click", () => {
  const id = document.querySelector("#eventId").value;
  state.events = state.events.filter(e => e.id !== id); saveEvents(); closeModal(); render(); showToast("Event deleted");
});
document.querySelector(".add-button").addEventListener("click", () => openModal(dateKey(state.viewDate)));
document.querySelector(".modal-close").addEventListener("click", closeModal);
document.querySelector(".cancel-button").addEventListener("click", closeModal);
modal.addEventListener("click", e => { if (e.target === modal) closeModal(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });
document.querySelector(".prev-month").addEventListener("click", () => { state.viewDate.setMonth(state.viewDate.getMonth() - 1); render(); });
document.querySelector(".next-month").addEventListener("click", () => { state.viewDate.setMonth(state.viewDate.getMonth() + 1); render(); });
document.querySelector(".today-button").addEventListener("click", () => { const now = new Date(); state.viewDate = new Date(now.getFullYear(), now.getMonth(), 1); render(); });
document.querySelector(".filter-button").addEventListener("click", e => {
  filterMenu.hidden = !filterMenu.hidden; e.currentTarget.setAttribute("aria-expanded", !filterMenu.hidden);
});
document.querySelector(".search-toggle").addEventListener("click", () => {
  const box = document.querySelector(".search-box"); box.hidden = !box.hidden; if (!box.hidden) box.querySelector("input").focus();
});
document.querySelector("#searchInput").addEventListener("input", e => { state.query = e.target.value; render(); });
document.addEventListener("click", e => { if (!e.target.closest(".view-tools")) filterMenu.hidden = true; });
document.querySelector(".tags-button").addEventListener("click", () => { document.querySelector(".tag-panel").hidden = false; });
document.querySelector(".share-button").addEventListener("click", openShareModal);
document.querySelector(".share-close").addEventListener("click", closeShareModal);
document.querySelector(".cancel-share").addEventListener("click", closeShareModal);
document.querySelector("#shareModal").addEventListener("click", e => { if (e.target.id === "shareModal") closeShareModal(); });
document.querySelector(".create-link").addEventListener("click", createShareLink);
document.querySelector(".share-all").addEventListener("click", () => {
  document.querySelectorAll('.share-event-row input[value="show"]').forEach(input => { input.checked = true; });
  showToast("All events set to share");
});
document.querySelector(".disguise-all").addEventListener("click", () => {
  document.querySelectorAll('.share-event-row input[value="disguise"]').forEach(input => { input.checked = true; });
  showToast("All events set to disguised");
});
document.querySelector(".hide-all").addEventListener("click", () => {
  document.querySelectorAll('.share-event-row input[value="hide"]').forEach(input => { input.checked = true; });
  showToast("All events set to hidden");
});
document.querySelector(".copy-link").addEventListener("click", async () => {
  const input = document.querySelector("#shareUrl");
  try { await navigator.clipboard.writeText(input.value); showToast("Share link copied"); }
  catch { input.select(); document.execCommand("copy"); showToast("Share link copied"); }
});
document.querySelector(".tag-panel-close").addEventListener("click", () => { document.querySelector(".tag-panel").hidden = true; });
document.querySelector("#tagForm").addEventListener("submit", e => {
  e.preventDefault();
  const input = document.querySelector("#tagName");
  state.tags.push({ id: `tag-${Date.now()}`, name: input.value.trim(), color: document.querySelector("#tagColor").value });
  state.activeTags.add(state.tags[state.tags.length - 1].id); input.value = ""; saveData(); renderTags(); showToast("Tag created");
});
document.querySelector(".avatar").addEventListener("click", () => { const menu = document.querySelector(".account-menu"); menu.hidden = !menu.hidden; });
document.querySelector(".account-action").addEventListener("click", () => { document.querySelector(".account-menu").hidden = true; openAuth(); });
document.querySelector(".logout-action").addEventListener("click", () => {
  localStorage.removeItem("daymark-session"); state.account = ""; loadAccountData(); updateAccountUI(); renderTags(); render(); document.querySelector(".account-menu").hidden = true; showToast("Logged out");
});
document.querySelector(".auth-close").addEventListener("click", closeAuth);
document.querySelector("#authModal").addEventListener("click", e => { if (e.target.id === "authModal") closeAuth(); });
document.querySelectorAll(".auth-tab").forEach(tab => tab.addEventListener("click", () => switchAuthMode(tab.dataset.mode)));
document.querySelector("#authForm").addEventListener("submit", e => {
  e.preventDefault();
  const mode = e.currentTarget.dataset.mode || "login";
  const email = document.querySelector("#authEmail").value.trim().toLowerCase();
  const password = document.querySelector("#authPassword").value;
  const accounts = getAccounts();
  if (mode === "register") {
    if (accounts[email]) { document.querySelector(".auth-error").textContent = "An account with that email already exists."; return; }
    accounts[email] = { name: document.querySelector("#authName").value.trim(), email, password, events: [], tags: [], dateTags: {} };
    localStorage.setItem("daymark-accounts", JSON.stringify(accounts));
  } else if (!accounts[email] || accounts[email].password !== password) {
    document.querySelector(".auth-error").textContent = "Email or password doesn’t match."; return;
  }
  localStorage.setItem("daymark-session", email); state.account = email; loadAccountData(); updateAccountUI(); renderTags(); render(); closeAuth(); e.currentTarget.reset(); showToast(mode === "register" ? "Account created" : "Welcome back");
});
document.addEventListener("click", e => { if (!e.target.closest(".account-area")) document.querySelector(".account-menu").hidden = true; });

buildControls();
switchAuthMode("login");
if (state.readOnly) {
  document.body.classList.add("read-only");
  document.querySelector(".shared-banner").hidden = false;
  document.querySelector(".month-summary").textContent = "A shared snapshot of this month.";
}
render();
