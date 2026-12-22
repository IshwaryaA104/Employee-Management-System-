# TeamDesk - Employee Management System
SpireX Foundation Internship, Task 15. HTML5, CSS3 and JavaScript only; data is stored in localStorage.

## Features
- Dashboard: total, active and inactive employees, departments, today's attendance
- Employees: add, view profile, edit, delete, search, filter by department
- Departments: add, view, edit, delete (blocked while employees are assigned)
- Attendance: mark Present or Absent, view and remove records
- Salary: monthly calculation, salary slips, printing

## Folder structure
    Employee_Management_System/
    ├── index.html        page layout
    ├── style.css         design and responsive rules
    ├── script.js         data, CRUD and calculations
    ├── assets/images/    logo and avatars
    ├── screenshots/      output screenshots
    └── README.md

## Run with VS Code Live Server
1. Extract the ZIP.
2. VS Code: File > Open Folder > Employee_Management_System.
3. Extensions (Ctrl+Shift+X): install "Live Server" by Ritwick Dey.
4. Right-click index.html > Open with Live Server.

## Salary formula
Net = salary for working days since joining - (salary / working days x absent days) + bonus - deduction.
Working days are Monday to Saturday. Holidays are not handled.
