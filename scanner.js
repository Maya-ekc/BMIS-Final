// Receipt Scanner
// 1. Read the receipt photo with Tesseract.js (OCR = turning a picture into text)
// 2. Pull out each line that ends in a price
// 3. Sort each item into a category using keyword lists
// 4. Let the user fix anything, then download a spreadsheet

// ---------- Step 3: category keywords ----------
// If an item name contains one of these words, it goes in that category.
// Anything that matches nothing goes in "Extras". Add your own words here!
const CATEGORIES = {
  Food: [
    "milk", "mlk", "bread", "egg", "cheese", "butter", "yogurt", "yogrt", "apple", "banana", "bnna",
    "orange", "grape", "berry", "lettuce", "tomato", "potato", "onion", "carrot", "avocado", "produce",
    "chicken", "beef", "pork", "turkey", "ham", "bacon", "fish", "salmon", "tuna", "shrimp", "meat",
    "rice", "pasta", "noodle", "cereal", "oat", "flour", "sugar", "salt", "sauce", "soup", "bean",
    "chip", "cracker", "cookie", "candy", "chocolate", "snack", "pizza", "frozen", "ice cream",
    "coffee", "tea", "juice", "soda", "water", "drink", "fruit", "veg", "peanut", "jam", "honey",
    "bagel", "tortilla", "cream", "sandwich", "deli", "bakery", "muffin", "granola", "bar"
  ],
  Toiletries: [
    "shampoo", "shamp", "conditioner", "cond", "soap", "body wash", "toothpaste", "tooth", "floss",
    "mouthwash", "deodorant", "deod", "lotion", "razor", "shave", "tissue", "toilet", "tp ",
    "paper towel", "cotton", "q-tip", "tampon", "pad", "sunscreen", "spf", "makeup", "mascara",
    "lipstick", "lip balm", "chapstick", "hair", "brush", "comb", "bandage", "band-aid", "vitamin",
    "medicine", "tylenol", "advil", "ibuprofen", "contact", "wipes", "sanitizer", "dove", "colgate",
    "crest", "listerine", "cerave"
  ],
  Clothes: [
    "shirt", "tee", "t-shirt", "top", "blouse", "sweater", "hoodie", "sweatshirt", "jacket", "coat",
    "pants", "jeans", "shorts", "skirt", "dress", "legging", "sock", "underwear", "bra", "pajama",
    "shoe", "sneaker", "boot", "sandal", "slipper", "hat", "cap", "beanie", "scarf", "glove",
    "belt", "tank", "jogger", "apparel", "clothing"
  ]
};

// Lines that have a price but are NOT items (totals, tax, payment, etc.)
const SKIP_WORDS = [
  "subtotal", "sub total", "total", "tax", "balance", "change", "cash", "visa", "mastercard",
  "debit", "credit", "amex", "tender", "payment", "savings", "you saved", "discount", "coupon",
  "auth", "approved", "rounding"
];

// ---------- Your own categories ----------
// Categories you add on the page are saved in this browser (localStorage),
// so they are still there the next time you open the scanner.
let customCategories = JSON.parse(localStorage.getItem("customCategories") || "{}");

function saveCustomCategories() {
  localStorage.setItem("customCategories", JSON.stringify(customCategories));
}

// Every category name, in order: built-in ones, your own, then Extras last
function allCategoryNames() {
  return [...Object.keys(CATEGORIES), ...Object.keys(customCategories), "Extras"];
}

function categorize(itemName) {
  const name = itemName.toLowerCase();
  const lists = { ...customCategories, ...CATEGORIES }; // your categories are checked first
  for (const category in lists) {
    for (const word of lists[category]) {
      // \b means the keyword must start a word, so "oat" matches "OATMEAL" but not "COAT"
      const safeWord = word.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (safeWord && new RegExp("\\b" + safeWord).test(name)) return category;
    }
  }
  return "Extras";
}

// ---------- Step 2: turn receipt text into items ----------
// A receipt line usually looks like:  "BANANAS 1.29"  or  "SHAMPOO   $4.99 T"
function parseReceipt(text) {
  const items = [];
  const priceAtEnd = /^(.*?)[\s$]+(-?\d+[.,]\d{2})\s*[A-Z]{0,2}\s*$/;

  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    const match = line.match(priceAtEnd);
    if (!match) continue;

    const name = match[1].replace(/[^A-Za-z0-9 &'\-]/g, " ").replace(/\s+/g, " ").trim();
    const price = parseFloat(match[2].replace(",", "."));
    const lower = name.toLowerCase();

    if (name.length < 2) continue;                              // junk line
    if (SKIP_WORDS.some(w => lower.includes(w))) continue;      // totals, tax, payment
    if (price <= 0) continue;                                   // refunds / discounts

    items.push({ name, price, category: categorize(name) });
  }
  return items;
}

// ---------- Page wiring ----------
let items = [];
const $ = id => document.getElementById(id);

// Step 1: read the photo
$("photo").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  $("preview").src = URL.createObjectURL(file);
  $("preview").hidden = false;
  $("status").textContent = "Reading receipt... (this can take 10-30 seconds)";

  try {
    const result = await Tesseract.recognize(file, "eng", {
      logger: m => {
        if (m.status === "recognizing text") {
          $("status").textContent = `Reading receipt... ${Math.round(m.progress * 100)}%`;
        }
      }
    });
    $("rawText").value = result.data.text;
    useText(result.data.text);
  } catch (err) {
    $("status").textContent = "Could not read that image. Try a clearer, flatter photo, or type the text below.";
    console.error(err);
  }
});

$("parseBtn").addEventListener("click", () => useText($("rawText").value));

$("sampleBtn").addEventListener("click", () => {
  const sample = `CAMPUS MARKET
12/14/2026  3:42 PM
BANANAS          1.29
2% MILK GAL      3.49
WHEAT BREAD      2.99
DOVE BODY WASH   7.99 T
COLGATE TOOTHPASTE 3.79 T
GRAPHIC TEE     12.00 T
ATHLETIC SOCKS 3PK 8.50 T
PHONE CHARGER   15.99 T
BIRTHDAY CARD    4.25 T
SUBTOTAL        60.29
TAX              4.89
TOTAL           65.18
VISA            65.18`;
  $("rawText").value = sample;
  useText(sample);
});

$("addBtn").addEventListener("click", () => {
  items.push({ name: "New item", price: 0, category: "Extras" });
  render();
});

function useText(text) {
  items = parseReceipt(text);
  $("status").textContent = items.length
    ? `Found ${items.length} items. Check the categories, then download.`
    : "No items with prices found. Edit the text below and press \"Sort items\".";
  render();
}

// Show the table + category totals
function render() {
  const tbody = $("itemsBody");
  tbody.innerHTML = "";
  const options = allCategoryNames();

  items.forEach((item, i) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td><input value="${item.name.replace(/"/g, "&quot;")}" data-i="${i}" data-field="name"></td>
      <td><select data-i="${i}" data-field="category">
        ${options.map(c => `<option ${c === item.category ? "selected" : ""}>${c}</option>`).join("")}
      </select></td>
      <td><input type="number" step="0.01" value="${item.price.toFixed(2)}" data-i="${i}" data-field="price"></td>
      <td><button class="remove" data-i="${i}" title="Remove">✕</button></td>`;
    tbody.appendChild(row);
  });

  $("results").hidden = items.length === 0;
  renderTotals();
}

// Keep the items list in sync when the user edits the table
$("itemsBody").addEventListener("input", e => {
  const { i, field } = e.target.dataset;
  if (i === undefined) return;
  items[i][field] = field === "price" ? (parseFloat(e.target.value) || 0) : e.target.value;
  renderTotals();
});
$("itemsBody").addEventListener("click", e => {
  if (e.target.classList.contains("remove")) {
    items.splice(e.target.dataset.i, 1);
    render();
  }
});

function emptyTotals() {
  const totals = {};
  allCategoryNames().forEach(c => { totals[c] = 0; });
  return totals;
}

function totalsByCategory() {
  const totals = emptyTotals();
  items.forEach(item => { totals[item.category] = (totals[item.category] || 0) + item.price; });
  return totals;
}

function renderTotals() {
  const totals = totalsByCategory();
  const grand = Object.values(totals).reduce((a, b) => a + b, 0);
  $("totals").innerHTML = Object.entries(totals)
    .map(([c, t]) => `<div class="total"><span>${c}</span><strong>$${t.toFixed(2)}</strong></div>`)
    .join("") + `<div class="total grand"><span>All items</span><strong>$${grand.toFixed(2)}</strong></div>`;
}

// ---------- Step 4: spreadsheets ----------
// Every spreadsheet uses two sheets:
//   "Items"   - one row per item (Date, Store, Item, Category, Price)
//   "Summary" - total spent in each category

function receiptRows() {
  const store = $("store").value || "Receipt";
  const date = $("date").value || new Date().toISOString().slice(0, 10);
  return items.map(it => ({
    Date: date, Store: store, Item: it.name, Category: it.category, Price: Number(it.price.toFixed(2))
  }));
}

// (Re)write the Summary sheet. Each total is a live Excel SUMIF formula, for example
//   =SUMIF(Items!D:D, A2, Items!E:E)
// which means: add up the Price column (E) on the Items sheet for every row whose
// Category column (D) matches the category name in A2. Excel keeps it up to date.
function updateSummary(book) {
  const itemsSheet = book.Sheets["Items"];
  const allRows = XLSX.utils.sheet_to_json(itemsSheet);

  // Find which columns hold Category and Price (D and E in files made by this page)
  const headers = XLSX.utils.sheet_to_json(itemsSheet, { header: 1 })[0] || [];
  const catCol = XLSX.utils.encode_col(Math.max(headers.indexOf("Category"), 0));
  const priceCol = XLSX.utils.encode_col(Math.max(headers.indexOf("Price"), 0));

  // Every category: the ones on this page plus any already in the file
  const totals = emptyTotals();
  allRows.forEach(row => {
    const category = row.Category || "Extras";
    totals[category] = (totals[category] || 0) + (Number(row.Price) || 0);
  });
  const categories = Object.keys(totals);

  const sheet = XLSX.utils.aoa_to_sheet([["Category", "Total"], ...categories.map(c => [c, 0]), ["All items", 0]]);
  categories.forEach((c, i) => {
    const row = i + 2; // row 1 is the header
    sheet["B" + row] = { t: "n", f: `SUMIF(Items!${catCol}:${catCol},A${row},Items!${priceCol}:${priceCol})`, v: Number(totals[c].toFixed(2)), z: "$#,##0.00" };
  });
  const last = categories.length + 1;
  const grand = Object.values(totals).reduce((a, b) => a + b, 0);
  sheet["B" + (last + 1)] = { t: "n", f: `SUM(B2:B${last})`, v: Number(grand.toFixed(2)), z: "$#,##0.00" };

  if (book.Sheets["Summary"]) book.Sheets["Summary"] = sheet;
  else XLSX.utils.book_append_sheet(book, sheet, "Summary");
}

// Option A: download a brand new spreadsheet for just this receipt
$("downloadBtn").addEventListener("click", () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(receiptRows()), "Items");
  updateSummary(book);
  XLSX.writeFile(book, `receipt-${$("date").value}.xlsx`);
});

// Option B: add this receipt to the bottom of an Excel file you already have
function addToBook(book) {
  const rows = receiptRows();
  if (book.Sheets["Items"]) {
    // origin: -1 means "start on the first empty row at the bottom"
    XLSX.utils.sheet_add_json(book.Sheets["Items"], rows, { skipHeader: true, origin: -1 });
  } else {
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), "Items");
  }
  updateSummary(book);
  return rows.length;
}

let excelFile = null; // the file you picked, remembered until you close the page

$("addToExcelBtn").addEventListener("click", async () => {
  if (!items.length) return;

  // Chrome and Edge on a computer can save straight back into the same file
  if (window.showOpenFilePicker) {
    try {
      if (!excelFile) {
        [excelFile] = await showOpenFilePicker({
          types: [{ description: "Excel file", accept: { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"] } }]
        });
      }
      const book = XLSX.read(await (await excelFile.getFile()).arrayBuffer());
      const added = addToBook(book);
      const writer = await excelFile.createWritable();   // browser asks permission the first time
      await writer.write(XLSX.write(book, { bookType: "xlsx", type: "array" }));
      await writer.close();
      $("excelStatus").textContent = `Added ${added} items to ${excelFile.name}. Next time, just click the button again.`;
    } catch (err) {
      if (err.name === "AbortError") return; // closed the file picker
      $("excelStatus").textContent = "Couldn't save. Make sure the file is closed in Excel, then try again.";
      console.error(err);
    }
  } else {
    // Other browsers (Safari, phones): pick the file, then download an updated copy
    $("excelInput").click();
  }
});

$("excelInput").addEventListener("change", async e => {
  const file = e.target.files[0];
  if (!file) return;
  const book = XLSX.read(await file.arrayBuffer());
  const added = addToBook(book);
  XLSX.writeFile(book, file.name);
  $("excelStatus").textContent = `Added ${added} items. Your browser downloaded the updated ${file.name}; replace your old file with it.`;
  e.target.value = "";
});

// ---------- Adding and removing your own categories ----------
function renderCustomList() {
  const names = Object.keys(customCategories);
  $("customList").innerHTML = names.length
    ? "Your categories: " + names.map(n => {
        const words = customCategories[n].join(", ");
        return `<span class="chip" title="${words ? "Keywords: " + words : "No keywords"}">${n}
          <button class="remove" data-name="${n.replace(/"/g, "&quot;")}" title="Remove">✕</button></span>`;
      }).join(" ")
    : "";
}

$("addCategoryBtn").addEventListener("click", () => {
  const name = $("catName").value.trim();
  const keywords = $("catWords").value.split(",").map(w => w.trim().toLowerCase()).filter(w => w);

  if (!name) { $("catStatus").textContent = "Type a name for the category first."; return; }
  if (allCategoryNames().some(c => c.toLowerCase() === name.toLowerCase())) {
    $("catStatus").textContent = `There is already a category called "${name}".`; return;
  }

  customCategories[name] = keywords;
  saveCustomCategories();

  // Re-sort anything that was in Extras, in case the new keywords match it
  items.forEach(item => { if (item.category === "Extras") item.category = categorize(item.name); });

  $("catName").value = "";
  $("catWords").value = "";
  $("catStatus").textContent = `Added "${name}". It now shows in every category list.`;
  renderCustomList();
  render();
});

$("customList").addEventListener("click", e => {
  const name = e.target.dataset.name;
  if (!name) return;
  delete customCategories[name];
  saveCustomCategories();
  // Items that were in the removed category get sorted again
  items.forEach(item => { if (item.category === name) item.category = categorize(item.name); });
  $("catStatus").textContent = `Removed "${name}".`;
  renderCustomList();
  render();
});

// ---------- Monthly budget breakdown ----------
// Load an Excel file made by the scanner (Items sheet: Date, Store, Item, Category, Price)
// and add up spending for each month, split by category.

const CHART_COLORS = ["#722F37", "#A95C68", "#D9A5A0", "#8C6D46", "#C9A66B", "#5E7C6B", "#4F6D8A", "#9B8BB4", "#7A7A7A"];
let monthlyRows = []; // kept so the breakdown can be downloaded

// Turn whatever is in the Date column into "2026-12" (year-month)
function monthOf(value) {
  if (value instanceof Date) return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}`;
  if (typeof value === "number") {                     // Excel stores dates as numbers
    const d = XLSX.SSF.parse_date_code(value);
    return `${d.y}-${String(d.m).padStart(2, "0")}`;
  }
  const text = String(value || "").trim();
  let m = text.match(/^(\d{4})-(\d{1,2})/);           // 2026-12-14
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}`;
  m = text.match(/^(\d{1,2})\/\d{1,2}\/(\d{2,4})/);    // 12/14/2026
  if (m) return `${m[2].length === 2 ? "20" + m[2] : m[2]}-${m[1].padStart(2, "0")}`;
  return null;
}

function monthName(ym) {
  const [y, m] = ym.split("-");
  return new Date(Number(y), Number(m) - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
}

function buildBreakdown(rows) {
  const months = {};                                   // { "2026-12": { Food: 12.5, ... } }
  const categories = new Set(allCategoryNames());
  let skipped = 0;
  rows.forEach(row => {
    const month = monthOf(row.Date);
    const price = Number(row.Price);
    if (!month || isNaN(price)) { skipped++; return; }
    const category = row.Category || "Extras";
    categories.add(category);
    months[month] = months[month] || {};
    months[month][category] = (months[month][category] || 0) + price;
  });
  // Only show categories that were actually used
  const used = [...categories].filter(c => Object.values(months).some(m => m[c]));
  return { months, categories: used, skipped };
}

function showBreakdown({ months, categories, skipped }) {
  const monthKeys = Object.keys(months).sort();
  if (!monthKeys.length) {
    $("budgetStatus").textContent = "No rows with a Date and Price were found. Use a file made by this scanner.";
    $("budgetResult").innerHTML = "";
    $("budgetDownloadBtn").hidden = true;
    return;
  }
  const color = c => CHART_COLORS[categories.indexOf(c) % CHART_COLORS.length];
  const totalOf = m => categories.reduce((sum, c) => sum + (months[m][c] || 0), 0);
  const biggest = Math.max(...monthKeys.map(totalOf));

  // Legend
  let html = `<div class="legend">${categories.map(c =>
    `<span><i style="background:${color(c)}"></i>${c}</span>`).join("")}</div>`;

  // One bar per month, split into colored pieces for each category
  html += monthKeys.map(m => {
    const total = totalOf(m);
    const pieces = categories.filter(c => months[m][c]).map(c =>
      `<div style="width:${(months[m][c] / total) * 100}%;background:${color(c)}" title="${c}: $${months[m][c].toFixed(2)}"></div>`
    ).join("");
    return `<div class="month-row">
      <div class="month-label">${monthName(m)} <strong>$${total.toFixed(2)}</strong></div>
      <div class="bar" style="width:${(total / biggest) * 100}%">${pieces}</div>
    </div>`;
  }).join("");

  // Table with the exact numbers
  monthlyRows = monthKeys.map(m => {
    const row = { Month: monthName(m) };
    categories.forEach(c => { row[c] = Number((months[m][c] || 0).toFixed(2)); });
    row.Total = Number(totalOf(m).toFixed(2));
    return row;
  });
  html += `<table class="budget-table"><thead><tr><th>Month</th>${categories.map(c => `<th>${c}</th>`).join("")}<th>Total</th></tr></thead><tbody>
    ${monthlyRows.map(r => `<tr><td>${r.Month}</td>${categories.map(c => `<td>$${r[c].toFixed(2)}</td>`).join("")}<td><strong>$${r.Total.toFixed(2)}</strong></td></tr>`).join("")}
  </tbody></table>`;

  $("budgetResult").innerHTML = html;
  $("budgetStatus").textContent = `Showing ${monthKeys.length} month${monthKeys.length > 1 ? "s" : ""}.` +
    (skipped ? ` Left out ${skipped} row${skipped > 1 ? "s" : ""} with no date or price.` : "");
  $("budgetDownloadBtn").hidden = false;
}

$("budgetFile").addEventListener("change", async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const book = XLSX.read(await file.arrayBuffer(), { cellDates: true });
    const sheet = book.Sheets["Items"] || book.Sheets[book.SheetNames[0]];
    showBreakdown(buildBreakdown(XLSX.utils.sheet_to_json(sheet)));
  } catch (err) {
    $("budgetStatus").textContent = "Couldn't read that file. Make sure it's an Excel (.xlsx) file.";
    console.error(err);
  }
  e.target.value = "";
});

// Example data so the breakdown can be shown without a file
$("budgetSampleBtn").addEventListener("click", () => {
  const sample = [
    ["2026-10-04", "Food", 42.10], ["2026-10-12", "Toiletries", 18.45], ["2026-10-20", "Clothes", 35.00], ["2026-10-28", "Extras", 12.99],
    ["2026-11-02", "Food", 55.30], ["2026-11-15", "Toiletries", 9.80], ["2026-11-22", "Extras", 27.50],
    ["2026-12-01", "Food", 38.75], ["2026-12-09", "Clothes", 64.00], ["2026-12-14", "Toiletries", 11.78], ["2026-12-14", "Extras", 20.24]
  ].map(([Date, Category, Price]) => ({ Date, Category, Price }));
  showBreakdown(buildBreakdown(sample));
  $("budgetStatus").textContent += " (example data)";
});

$("budgetDownloadBtn").addEventListener("click", () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(monthlyRows), "Monthly");
  XLSX.writeFile(book, "monthly-budget-breakdown.xlsx");
});

renderCustomList();
$("date").value = new Date().toISOString().slice(0, 10);
