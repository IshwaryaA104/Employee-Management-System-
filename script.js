"use strict";

/* ========== Setup and helpers ========== */
const KEY = "teamDeskData";
const $ = s => document.querySelector(s);
const esc = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => "₹" + Math.round(n).toLocaleString("en-IN");
const pad = n => String(n).padStart(2, "0");
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; // local date
const TODAY = isoDate(new Date());
const MONTH = TODAY.slice(0, 7);
const niceDate = s => new Date(s + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const tag = t => `<span class="tag ${t}">${t}</span>`;
const options = (list, selected) => list.map(([value, label]) => `<option value="${esc(value)}" ${String(value) === String(selected) ? "selected" : ""}>${esc(label)}</option>`).join("");
const same = list => list.map(x => [x, x]);
const btn = (label, action, id = "", style = "") => `<button type="button" class="btn small ${style}" data-action="${action}" data-id="${id}">${label}</button>`;
const photo = e => `assets/images/avatar${e.avatar}.svg`;

/* ========== Data and localStorage ========== */
function sampleData() {
  const departments = [
    [1, "Engineering", "Ananya Rao", "Product development and maintenance"],
    [2, "Human Resources", "Vikram Das", "Hiring, training and employee welfare"],
    [3, "Finance", "Meera Joshi", "Accounts, payroll and budgeting"],
    [4, "Marketing", "Kabir Sen", "Brand, campaigns and outreach"]
  ].map(([id, name, head, description]) => ({ id, name, head, description }));
  const employees = [
    ["Arjun Verma", "Male", 1, "Frontend Developer", "2024-03-11", 52000, "Active"],
    ["Ananya Rao", "Female", 1, "Engineering Lead", "2022-07-04", 95000, "Active"],
    ["Vikram Das", "Male", 2, "HR Manager", "2023-01-16", 68000, "Active"],
    ["Meera Joshi", "Female", 3, "Accountant", "2023-09-01", 58000, "Active"],
    ["Kabir Sen", "Male", 4, "Marketing Executive", "2025-02-10", 45000, "Active"],
    ["Divya Menon", "Female", 1, "QA Engineer", "2024-11-18", 48000, "Inactive"]
  ].map(([name, gender, departmentId, designation, joined, salary, status], i) => ({
    id: i + 1, code: "EMP" + String(i + 1).padStart(3, "0"), name, gender, departmentId, designation, joined, salary, status,
    email: name.toLowerCase().replace(" ", ".") + "@example.com", phone: "98765000" + pad(i + 11), avatar: i + 1
  }));
  // attendance[date][employeeId] = "Present" or "Absent"
  const attendance = {};
  const now = new Date();
  for (let day = 1; day <= now.getDate(); day++) {
    const date = new Date(now.getFullYear(), now.getMonth(), day);
    if (date.getDay() === 0) continue;
    const marks = attendance[isoDate(date)] = {};
    employees.filter(e => e.status === "Active").forEach(e => {
      if (day === now.getDate() && e.id > 3) return; // today is only partly marked
      marks[e.id] = (day + e.id * 3) % 11 === 0 ? "Absent" : "Present";
    });
  }
  return { departments, employees, attendance, payslips: {}, nextEmployee: 7, nextDepartment: 5 };
}
let storageFailed = false;
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && saved.employees && saved.departments && saved.attendance && saved.payslips) return saved;
  } catch (error) { console.warn("Saved data could not be read", error); }
  return sampleData();
}
let db = load();

function toast(message, failed = false) {
  const box = $("#toast");
  box.textContent = message;
  box.className = "toast show" + (failed ? " fail" : "");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => box.className = "toast", 2800);
}
function commit(message) {
  try { localStorage.setItem(KEY, JSON.stringify(db)); storageFailed = false; }
  catch (error) { storageFailed = true; }
  render();
  if (storageFailed) toast("Could not save. Browser storage is blocked or full.", true);
  else if (message) toast(message);
}

const employee = id => db.employees.find(e => e.id === id);
const deptName = id => db.departments.find(d => d.id === id)?.name || "Unassigned";
const who = e => `<div class="who"><img src="${photo(e)}" alt=""><div><strong>${esc(e.name)}</strong><small>${esc(e.code)}</small></div></div>`;
function table(headers, rows, empty) {
  if (!rows.length) return `<p class="empty">${empty}</p>`;
  return `<table><thead><tr>${headers.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td data-label="${headers[i]}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
const stats = list => list.map(([label, value, color]) => `<div class="stat" style="--c:${color}"><span>${label}</span><b>${value}</b></div>`).join("");

/* ========== Salary calculation ========== */
function workingDays(month, from = "") {
  const [y, m] = month.split("-").map(Number);
  let count = 0;
  for (let d = new Date(y, m - 1, 1); d.getMonth() === m - 1; d.setDate(d.getDate() + 1))
    if (d.getDay() !== 0 && isoDate(d) >= from) count++;
  return count;
}
function calculate(e, month, bonus = 0, deduction = 0) {
  const total = workingDays(month);
  const eligible = workingDays(month, e.joined); // pro-rata for new joiners
  const marks = Object.entries(db.attendance).filter(([date]) => date.startsWith(month) && date >= e.joined).map(([, m]) => m[e.id]);
  const present = marks.filter(m => m === "Present").length;
  const absent = marks.filter(m => m === "Absent").length;
  const earned = Math.round(e.salary * eligible / total);
  const lossOfPay = Math.round(e.salary / total * absent);
  const net = Math.max(0, earned - lossOfPay + bonus - deduction);
  return { total, eligible, present, absent, basic: e.salary, earned, lossOfPay, bonus, deduction, net };
}

/* ========== Rendering ========== */
function renderDashboard() {
  const active = db.employees.filter(e => e.status === "Active");
  $("#stats").innerHTML = stats([["Total employees", db.employees.length, "#3349c4"], ["Active employees", active.length, "#177245"],
    ["Inactive employees", db.employees.length - active.length, "#c02f3c"], ["Total departments", db.departments.length, "#2dd4bf"]]);
  const most = Math.max(1, ...db.departments.map(d => db.employees.filter(e => e.departmentId === d.id).length));
  $("#deptBars").innerHTML = db.departments.map(d => {
    const count = db.employees.filter(e => e.departmentId === d.id).length;
    return `<div class="bar"><span>${esc(d.name)}</span><i style="--w:${count / most * 100}%"></i><b>${count}</b></div>`;
  }).join("") || '<p class="empty">Add a department to begin.</p>';
  const marks = db.attendance[TODAY] || {};
  const count = status => active.filter(e => marks[e.id] === status).length;
  $("#todaySummary").innerHTML = `<p>${tag("Present")} <b>${count("Present")}</b></p><p>${tag("Absent")} <b>${count("Absent")}</b></p>
    <p><span class="tag">Not marked</span> <b>${active.filter(e => !marks[e.id] && e.joined <= TODAY).length}</b></p><br><button class="btn" data-action="go" data-id="attendance">Mark attendance</button>`;
  $("#recent").innerHTML = [...db.employees].sort((a, b) => b.joined.localeCompare(a.joined)).slice(0, 4).map(e => `<button class="badge-card" data-action="view-employee" data-id="${e.id}">
    <img src="${photo(e)}" alt=""><strong>${esc(e.name)}</strong><small>${esc(e.designation)}</small><small class="muted">Joined ${niceDate(e.joined)}</small></button>`).join("") || '<p class="empty">No employees yet.</p>';
}

function renderEmployees() {
  const text = $("#search").value.trim().toLowerCase();
  const dept = $("#deptFilter").value;
  const list = db.employees.filter(e => (!dept || String(e.departmentId) === dept) &&
    [e.name, e.code, e.email, e.phone, e.designation].some(v => v.toLowerCase().includes(text)));
  $("#employeeTable").innerHTML = table(["Employee", "Department", "Designation", "Salary", "Status", "Actions"], list.map(e => [
    who(e), esc(deptName(e.departmentId)), esc(e.designation), money(e.salary), tag(e.status),
    `<div class="actions">${btn("View", "view-employee", e.id)}${btn("Edit", "edit-employee", e.id)}${btn("Delete", "delete-employee", e.id, "danger")}</div>`
  ]), "No employees match your search.");
}

function renderDepartments() {
  $("#deptCards").innerHTML = db.departments.map(d => `<article class="dept"><h3>${esc(d.name)}</h3><p class="muted">${esc(d.description || "No description")}</p>
    <p>Head: <strong>${esc(d.head || "Not assigned")}</strong><br>Employees: <strong>${db.employees.filter(e => e.departmentId === d.id).length}</strong></p>
    <div class="actions">${btn("View", "view-department", d.id)}${btn("Edit", "edit-department", d.id)}${btn("Delete", "delete-department", d.id, "danger")}</div></article>`).join("")
    || '<p class="empty">No departments. Add one to begin.</p>';
}

function renderAttendance() {
  const date = $("#attDate").value;
  const marks = db.attendance[date] || {};
  const list = db.employees.filter(e => e.status === "Active" && e.joined <= date);
  $("#markTable").innerHTML = table(["Employee", "Department", "Status", "Mark"], list.map(e => [
    who(e), esc(deptName(e.departmentId)), marks[e.id] ? tag(marks[e.id]) : '<span class="tag">Not marked</span>',
    `<div class="actions">${btn("Present", "present", e.id, marks[e.id] === "Present" ? "on-present" : "")}${btn("Absent", "absent", e.id, marks[e.id] === "Absent" ? "on-absent" : "")}</div>`
  ]), "No active employees had joined on this date.");

  const month = $("#recMonth").value;
  const person = $("#recEmployee").value;
  const rows = [];
  Object.keys(db.attendance).filter(d => d.startsWith(month)).sort().reverse().forEach(d => {
    Object.entries(db.attendance[d]).forEach(([id, status]) => {
      const e = employee(Number(id));
      if (e && (!person || id === person)) rows.push([niceDate(d), who(e), tag(status), btn("Remove", "remove-mark", `${d}|${id}`, "danger")]);
    });
  });
  $("#records").innerHTML = table(["Date", "Employee", "Status", "Action"], rows, "No attendance records for this selection.");
}

function renderSalary() {
  const month = $("#salMonth").value;
  const list = db.employees.filter(e => e.joined.slice(0, 7) <= month &&
    (e.status === "Active" || db.payslips[`${month}|${e.id}`] || calculate(e, month).present));
  let payroll = 0, generated = 0;
  const rows = list.map(e => {
    const slip = db.payslips[`${month}|${e.id}`];
    const live = calculate(e, month, slip?.bonus, slip?.deduction);
    const outdated = slip && slip.net !== live.net;
    if (slip) generated++;
    payroll += slip ? slip.net : live.net;
    return [who(e), money(e.salary), `${live.present} / ${live.absent}`, money(live.lossOfPay), money(slip ? slip.net : live.net),
      slip ? tag(outdated ? "Outdated" : "Generated") : '<span class="tag">Pending</span>',
      `<div class="actions">${btn(slip ? "Regenerate" : "Generate", "generate", e.id)}${slip ? btn("View slip", "view-slip", e.id) : ""}</div>`];
  });
  $("#salaryStats").innerHTML = stats([["Employees on payroll", list.length, "#3349c4"], ["Net payroll", money(payroll), "#177245"], ["Salary slips generated", `${generated} of ${list.length}`, "#2dd4bf"]]);
  $("#salaryTable").innerHTML = table(["Employee", "Monthly salary", "Present / Absent", "Loss of pay", "Net salary", "Slip", "Actions"], rows, "No employees on payroll for this month.");
}

function renderFilters() {
  const dept = $("#deptFilter").value, person = $("#recEmployee").value;
  $("#deptFilter").innerHTML = options([["", "All departments"], ...db.departments.map(d => [d.id, d.name])], dept);
  $("#recEmployee").innerHTML = options([["", "All employees"], ...db.employees.map(e => [e.id, e.name])], person);
}
function render() {
  renderFilters(); renderDashboard(); renderEmployees(); renderDepartments(); renderAttendance(); renderSalary();
}

/* ========== Modal and forms ========== */
const modal = $("#modal");
function openModal(html) { $("#modalBody").innerHTML = html; if (!modal.open) modal.showModal(); }
const closeRow = (extra = "") => `<div class="form-actions"><button type="button" class="btn" data-action="close">Close</button>${extra}</div>`;
const saveRow = label => `<p class="error" id="error" role="alert"></p><div class="form-actions"><button type="button" class="btn" data-action="close">Cancel</button><button class="btn primary">${label}</button></div>`;
const list = pairs => `<dl class="details">${pairs.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`;
let onConfirm = null;
function confirmBox(title, message, label, action) {
  onConfirm = action;
  openModal(`<h2>${title}</h2><p>${esc(message)}</p><div class="form-actions"><button class="btn" data-action="close">Cancel</button><button class="btn primary" data-action="confirm">${label}</button></div>`);
}
function onSubmit(handler) {
  $("#modalBody form").addEventListener("input", () => $("#error").textContent = "");
  $("#modalBody form").addEventListener("submit", event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target));
    for (const key in data) data[key] = data[key].trim();
    const error = handler(data);
    if (error) { $("#error").textContent = error; toast(error, true); }
  });
}
const field = (label, name, value = "", attrs = "") => `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const select = (label, name, pairs, selected) => `<label>${label}<select name="${name}" required>${options(pairs, selected)}</select></label>`;

function employeeForm(e) {
  if (!db.departments.length) return toast("Add a department first.", true);
  openModal(`<h2>${e ? "Edit employee" : "Add employee"}</h2><form class="form" novalidate>
    ${field("Employee ID", "code", e?.code ?? "EMP" + String(db.nextEmployee).padStart(3, "0"), 'required maxlength="12"')}
    ${field("Full name", "name", e?.name, 'required maxlength="50"')}
    ${field("Email", "email", e?.email, 'type="email" required')}
    ${field("Phone number (10 digits)", "phone", e?.phone, 'required inputmode="numeric" maxlength="10"')}
    ${select("Gender", "gender", same(["Male", "Female", "Other"]), e?.gender)}
    ${select("Department", "departmentId", db.departments.map(d => [d.id, d.name]), e?.departmentId)}
    ${field("Designation", "designation", e?.designation, 'required maxlength="50"')}
    ${field("Joining date", "joined", e?.joined ?? TODAY, 'type="date" required')}
    ${field("Monthly salary (₹)", "salary", e?.salary, 'type="number" min="1" required')}
    ${select("Employee status", "status", same(["Active", "Inactive"]), e?.status)}
    <div class="wide">${select("Profile picture", "avatar", [1, 2, 3, 4, 5, 6].map(n => [n, "Avatar " + n]), e?.avatar)}</div>
    ${saveRow(e ? "Save changes" : "Add employee")}</form>`);
  onSubmit(data => {
    if (Object.values(data).some(v => !v)) return "Fill in all fields.";
    if (!/^\S+@\S+\.\S+$/.test(data.email)) return "Enter a valid email address.";
    if (!/^\d{10}$/.test(data.phone)) return "Phone number must be exactly 10 digits.";
    if (!(Number(data.salary) > 0)) return "Salary must be more than zero.";
    const others = db.employees.filter(x => x.id !== e?.id);
    if (others.some(x => x.code.toLowerCase() === data.code.toLowerCase())) return "This Employee ID is already in use.";
    if (others.some(x => x.email.toLowerCase() === data.email.toLowerCase())) return "This email is already in use.";
    const record = { ...data, departmentId: Number(data.departmentId), salary: Number(data.salary), avatar: Number(data.avatar) };
    if (e) Object.assign(e, record); else db.employees.push({ id: db.nextEmployee++, ...record });
    modal.close();
    commit(e ? "Employee updated" : "Employee added");
  });
}

function departmentForm(d) {
  openModal(`<h2>${d ? "Edit department" : "Add department"}</h2><form class="form">
    ${field("Department name", "name", d?.name, 'required maxlength="40"')}
    ${field("Department head", "head", d?.head, 'maxlength="50"')}
    <div class="wide">${field("Description", "description", d?.description, 'maxlength="100"')}</div>
    ${saveRow(d ? "Save changes" : "Add department")}</form>`);
  onSubmit(data => {
    if (!data.name) return "Enter a department name.";
    if (db.departments.some(x => x.id !== d?.id && x.name.toLowerCase() === data.name.toLowerCase())) return "This department already exists.";
    if (d) Object.assign(d, data); else db.departments.push({ id: db.nextDepartment++, ...data });
    modal.close();
    commit(d ? "Department updated" : "Department added");
  });
}

function salaryForm(e) {
  const month = $("#salMonth").value, key = `${month}|${e.id}`, old = db.payslips[key];
  openModal(`<h2>Generate salary: ${esc(e.name)}</h2><form class="form">
    ${field("Bonus or allowance (₹)", "bonus", old?.bonus ?? 0, 'type="number" min="0" required')}
    ${field("Other deduction (₹)", "deduction", old?.deduction ?? 0, 'type="number" min="0" required')}
    <p class="wide">Net salary: <strong id="preview"></strong></p>${saveRow("Generate slip")}</form>`);
  const form = $("#modalBody form");
  const preview = () => $("#preview").textContent = money(calculate(e, month, Number(form.bonus.value), Number(form.deduction.value)).net);
  form.addEventListener("input", preview);
  preview();
  onSubmit(data => {
    const bonus = Number(data.bonus), deduction = Number(data.deduction);
    if (!(bonus >= 0 && deduction >= 0)) return "Amounts cannot be negative.";
    db.payslips[key] = { ...calculate(e, month, bonus, deduction), month, name: e.name, code: e.code, department: deptName(e.departmentId), designation: e.designation, avatar: e.avatar };
    commit("Salary slip generated");
    showSlip(e.id);
  });
}
function showSlip(id) {
  const s = db.payslips[`${$("#salMonth").value}|${id}`];
  const title = new Date(s.month + "-01T00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  openModal(`<h2>TeamDesk salary slip for ${title}</h2><div class="profile"><img src="${photo(s)}" alt=""><div><strong>${esc(s.name)}</strong><br>${esc(s.code)}, ${esc(s.designation)}<br>${esc(s.department)}</div></div>
    ${list([["Monthly salary", money(s.basic)], ["Working days", `${s.eligible} of ${s.total}`], ["Present / Absent", `${s.present} / ${s.absent}`], ["Salary for period", money(s.earned)],
      ["Loss of pay", "- " + money(s.lossOfPay)], ["Bonus or allowance", money(s.bonus)], ["Other deduction", "- " + money(s.deduction)]])}
    <div class="slip-total"><span>Net salary</span><span>${money(s.net)}</span></div>${closeRow('<button type="button" class="btn primary" data-action="print">Print slip</button>')}`);
}

/* ========== Button actions ========== */
function mark(date, id, status) { (db.attendance[date] ||= {})[id] = status; }
const actions = {
  close: () => modal.close(),
  confirm: () => { modal.close(); onConfirm(); },
  print: () => window.print(),
  go: page => showPage(page),
  "add-employee": () => employeeForm(),
  "edit-employee": id => employeeForm(employee(+id)),
  "view-employee": id => {
    const e = employee(+id);
    const s = calculate(e, MONTH);
    openModal(`<div class="profile"><img src="${photo(e)}" alt=""><div><h2>${esc(e.name)}</h2>${esc(e.designation)}<br>${tag(e.status)}</div></div>
      ${list([["Employee ID", esc(e.code)], ["Email", esc(e.email)], ["Phone", esc(e.phone)], ["Gender", esc(e.gender)], ["Department", esc(deptName(e.departmentId))],
        ["Joining date", niceDate(e.joined)], ["Monthly salary", money(e.salary)], ["This month", `${s.present} present, ${s.absent} absent`]])}${closeRow()}`);
  },
  "delete-employee": id => confirmBox("Delete employee", `Delete ${employee(+id).name}? Their attendance and salary slips are also removed.`, "Delete", () => {
    db.employees = db.employees.filter(e => e.id !== +id);
    Object.values(db.attendance).forEach(m => delete m[id]);
    Object.keys(db.payslips).filter(k => k.split("|")[1] === id).forEach(k => delete db.payslips[k]);
    commit("Employee deleted");
  }),
  "add-department": () => departmentForm(),
  "edit-department": id => departmentForm(db.departments.find(d => d.id === +id)),
  "view-department": id => {
    const d = db.departments.find(x => x.id === +id);
    const staff = db.employees.filter(e => e.departmentId === d.id).map(e => `${esc(e.name)} (${esc(e.designation)})`);
    openModal(`<h2>${esc(d.name)}</h2>${list([["Head", esc(d.head || "Not assigned")], ["Description", esc(d.description || "-")], ["Employees", staff.join("<br>") || "None"]])}${closeRow()}`);
  },
  "delete-department": id => {
    if (db.employees.some(e => e.departmentId === +id)) return toast("Move or delete this department's employees first.", true);
    confirmBox("Delete department", `Delete ${deptName(+id)}?`, "Delete", () => {
      db.departments = db.departments.filter(d => d.id !== +id);
      commit("Department deleted");
    });
  },
  present: id => { mark($("#attDate").value, id, "Present"); commit("Marked present"); },
  absent: id => { mark($("#attDate").value, id, "Absent"); commit("Marked absent"); },
  "all-present": () => {
    const date = $("#attDate").value;
    const staff = db.employees.filter(e => e.status === "Active" && e.joined <= date);
    if (!staff.length) return toast("No employees to mark on this date.", true);
    staff.forEach(e => mark(date, e.id, "Present"));
    commit("Everyone marked present");
  },
  "remove-mark": key => {
    const [date, id] = key.split("|");
    confirmBox("Remove record", `Remove the attendance record for ${employee(+id).name} on ${niceDate(date)}?`, "Remove", () => {
      delete db.attendance[date][id];
      commit("Attendance record removed");
    });
  },
  generate: id => salaryForm(employee(+id)),
  "view-slip": id => showSlip(id),
  reset: () => confirmBox("Restore sample data", "This replaces all your data with the sample data.", "Restore", () => { db = sampleData(); commit("Sample data restored"); })
};

/* ========== Navigation and events ========== */
const TITLES = { dashboard: "Dashboard", employees: "Employee management", departments: "Department management", attendance: "Attendance management", salary: "Salary management" };
function showPage(page) {
  if (!TITLES[page]) page = "dashboard";
  document.querySelectorAll(".page").forEach(p => p.classList.toggle("active", p.id === page));
  document.querySelectorAll("#nav button").forEach(b => b.classList.toggle("active", b.dataset.page === page));
  $("#pageTitle").textContent = TITLES[page];
  document.body.classList.remove("nav-open");
  location.hash = page;
  window.scrollTo(0, 0);
}
document.addEventListener("click", event => {
  const target = event.target.closest("[data-action]");
  if (target) actions[target.dataset.action]?.(target.dataset.id);
});
$("#nav").addEventListener("click", event => { const b = event.target.closest("button"); if (b) showPage(b.dataset.page); });
window.addEventListener("hashchange", () => showPage(location.hash.slice(1)));
$("#menuToggle").onclick = () => document.body.classList.toggle("nav-open");
$("#scrim").onclick = () => document.body.classList.remove("nav-open");
$("#search").oninput = renderEmployees;
$("#deptFilter").onchange = renderEmployees;
$("#recEmployee").onchange = renderAttendance;

/* Date pickers: no future dates, and an emptied field falls back to now */
[["#attDate", TODAY, renderAttendance], ["#recMonth", MONTH, renderAttendance], ["#salMonth", MONTH, renderSalary]].forEach(([id, now, redraw]) => {
  const input = $(id);
  input.value = input.max = now;
  input.onchange = () => {
    if (!input.value || input.value > now) { input.value = now; toast("Future dates are not allowed.", true); }
    redraw();
  };
});
$("#todayText").textContent = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
commit();
showPage(location.hash.slice(1));
