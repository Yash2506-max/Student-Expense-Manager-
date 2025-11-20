/* ====== Student Expense Tracker (LocalStorage) ====== */
const STORAGE_KEY = "expenses_v1";
let expenses = loadExpenses();

const form = document.getElementById("expense-form");
const amountEl = document.getElementById("amount");
const categoryEl = document.getElementById("category");
const dateEl = document.getElementById("date");
const noteEl = document.getElementById("note");
const totalEl = document.getElementById("total");
const tbody = document.querySelector("#expense-table tbody");

const filterCategoryEl = document.getElementById("filter-category");
const filterMonthEl = document.getElementById("filter-month");
const filterSearchEl = document.getElementById("filter-search");

const exportBtn = document.getElementById("export-btn");
const clearBtn = document.getElementById("clear-btn");

let chart; // Chart.js instance

// ====== Init ======
setDefaultDateToToday();
syncCategoryFilter();
render();

// ====== Events ======
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const amount = Number(amountEl.value);
  const category = categoryEl.value.trim();
  const date = dateEl.value;
  const note = noteEl.value.trim();

  if (!amount || amount <= 0) return alert("Please enter a valid amount.");
  if (!category) return alert("Please enter a category.");
  if (!date) return alert("Please select a date.");

  const item = {
    id: Date.now().toString(36),
    amount,
    category,
    date,
    note
  };

  expenses.push(item);
  persist();
  form.reset();
  setDefaultDateToToday();
  syncCategoryFilter();
  render();
});

filterCategoryEl.addEventListener("change", render);
filterMonthEl.addEventListener("change", render);
filterSearchEl.addEventListener("input", debounce(render, 200));

exportBtn.addEventListener("click", () => {
  const rows = getFilteredExpenses();
  if (rows.length === 0) return alert("Nothing to export.");
  const csv = toCSV(rows);
  downloadFile(csv, `expenses_${Date.now()}.csv`, "text/csv");
});

clearBtn.addEventListener("click", () => {
  if (!confirm("Delete ALL expenses? This cannot be undone.")) return;
  expenses = [];
  persist();
  syncCategoryFilter();
  render();
});

// ====== Core Functions ======
function render() {
  const rows = getFilteredExpenses();
  tbody.innerHTML = "";

  let sum = 0;
  for (const exp of rows) {
    sum += exp.amount;
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${formatINR(exp.amount)}</td>
      <td>${escapeHTML(exp.category)}</td>
      <td>${exp.date}</td>
      <td>${escapeHTML(exp.note || "")}</td>
      <td><button class="icon-btn" data-del="${exp.id}">Delete</button></td>
    `;
    tbody.appendChild(tr);
  }

  totalEl.textContent = formatINR(sum);

  tbody.querySelectorAll("[data-del]").forEach(btn => {
    btn.addEventListener("click", () => deleteExpense(btn.getAttribute("data-del")));
  });

  drawCategoryChart(rows);
}

function getFilteredExpenses() {
  let rows = [...expenses];

  const cat = filterCategoryEl.value;
  if (cat && cat !== "__all__") {
    rows = rows.filter(r => r.category.toLowerCase() === cat.toLowerCase());
  }

  const month = filterMonthEl.value;
  if (month) rows = rows.filter(r => r.date && r.date.startsWith(month));

  const q = filterSearchEl.value.trim().toLowerCase();
  if (q) {
    rows = rows.filter(r =>
      (r.category || "").toLowerCase().includes(q) ||
      (r.note || "").toLowerCase().includes(q)
    );
  }

  rows.sort((a, b) => (b.date.localeCompare(a.date)) || (b.id.localeCompare(a.id)));
  return rows;
}

function deleteExpense(id) {
  expenses = expenses.filter(e => e.id !== id);
  persist();
  syncCategoryFilter();
  render();
}

// ====== Pie Chart (Exact 10 cm) ======
function drawCategoryChart(rows) {
  const byCat = rows.reduce((acc, r) => {
    const k = r.category || "Uncategorized";
    acc[k] = (acc[k] || 0) + r.amount;
    return acc;
  }, {});

  const labels = Object.keys(byCat);
  const data = Object.values(byCat);

  const canvas = document.getElementById("categoryChart");
  const ctx = canvas.getContext("2d");

  // Ensure the canvas bitmap also matches ~10 cm at CSS 96dpi
  const pxPerCm = 96 / 2.54;          // ≈ 37.795 px
  const sizePx = Math.round(pxPerCm * 10); // ≈ 378 px
  canvas.style.width = "10cm";
  canvas.style.height = "10cm";
  canvas.width = sizePx;
  canvas.height = sizePx;

  if (chart) chart.destroy();
  chart = new Chart(ctx, {
    type: "pie",
    data: { labels, datasets: [{ data }] },
    options: {
      responsive: false,              // fixed size (not fluid)
      maintainAspectRatio: false,
      layout: { padding: 8 },
      plugins: {
        legend: { position: "bottom", labels: { color: "#e6e9ef", boxWidth: 12 } },
        title: {
          display: true,
          text: "Spending by Category",
          color: "#e6e9ef",
          font: { size: 16 }
        }
      }
    }
  });
}

// ====== LocalStorage ======
function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
}
function loadExpenses() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch { return []; }
}

// ====== Helpers ======
function setDefaultDateToToday() {
  const t = new Date();
  const yyyy = t.getFullYear();
  const mm = String(t.getMonth() + 1).padStart(2, "0");
  const dd = String(t.getDate()).padStart(2, "0");
  dateEl.value = `${yyyy}-${mm}-${dd}`;
  filterMonthEl.value = `${yyyy}-${mm}`;
}

function syncCategoryFilter() {
  const set = new Set(expenses.map(e => (e.category || "").trim().toLowerCase()).filter(Boolean));
  const previous = filterCategoryEl.value;

  filterCategoryEl.innerHTML = `<option value="__all__">All Categories</option>`;
  [...set].sort().forEach(c => {
    const opt = document.createElement("option");
    opt.value = c;
    opt.textContent = c.charAt(0).toUpperCase() + c.slice(1);
    filterCategoryEl.appendChild(opt);
  });

  filterCategoryEl.value = previous && [...filterCategoryEl.options].some(o => o.value === previous)
    ? previous
    : "__all__";
}

function formatINR(num) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(num);
}
function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;" }[c]));
}
function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}
function toCSV(rows) {
  const csv = ["Amount,Category,Date,Note"];
  rows.forEach(r => csv.push(`${r.amount},${escapeCSV(r.category || "")},${r.date},${escapeCSV(r.note || "")}`));
  return csv.join("\n");
}
function escapeCSV(val) {
  return /[",\n]/.test(val) ? `"${String(val).replace(/"/g, '""')}"` : String(val);
}
function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
