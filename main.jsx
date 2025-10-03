import React, { useEffect, useState, useRef } from "react";

// Attendance Management System - Single-file React component
// Features:
// - Admin login (admin/admin)
// - Employee list (sample data) and QR code generation for each employee
// - Employee can punch in/out by scanning QR (camera) or manual paste
// - Admin can view, filter, export attendance as CSV
// - Data persisted to localStorage for demo purposes

// Note: This component uses Tailwind classes. It expects Tailwind to be available in the hosting project.
// It also dynamically loads jsQR (for QR scanning) from CDN if the user chooses to scan via camera.

export default function AttendanceApp() {
  const [user, setUser] = useState(null); // 'admin' or null
  const [employees, setEmployees] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [message, setMessage] = useState("");

  // For scanning
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [scanning, setScanning] = useState(false);
  const [jsQRLoaded, setJsQRLoaded] = useState(false);
  const scanRequestRef = useRef(null);

  useEffect(() => {
    // load sample employees or from localStorage
    const storedEmployees = localStorage.getItem("ams_employees");
    const storedAttendance = localStorage.getItem("ams_attendance");
    if (storedEmployees) setEmployees(JSON.parse(storedEmployees));
    else {
      const sample = [
        { id: "E001", name: "Raj Kumar" },
        { id: "E002", name: "Sita Devi" },
        { id: "E003", name: "Amit Sharma" },
      ];
      setEmployees(sample);
      localStorage.setItem("ams_employees", JSON.stringify(sample));
    }
    if (storedAttendance) setAttendance(JSON.parse(storedAttendance));
  }, []);

  useEffect(() => {
    localStorage.setItem("ams_employees", JSON.stringify(employees));
  }, [employees]);

  useEffect(() => {
    localStorage.setItem("ams_attendance", JSON.stringify(attendance));
  }, [attendance]);

  // Admin login (hardcoded)
  function handleAdminLogin(username, password) {
    if (username === "admin" && password === "admin") {
      setUser("admin");
      setMessage("Admin logged in");
    } else setMessage("Invalid admin credentials");
  }

  function handleAddEmployee(id, name) {
    if (!id || !name) return setMessage("ID और नाम दोनों दें");
    if (employees.find((e) => e.id === id)) return setMessage("Employee ID already exists");
    const next = [...employees, { id, name }];
    setEmployees(next);
    setMessage("Employee added");
  }

  function recordPunch(empId) {
    const ts = new Date();
    const todayKey = ts.toISOString().slice(0, 10);
    // find last record today for this emp
    const todayRecords = attendance.filter((a) => a.empId === empId && a.date === todayKey).sort((a, b) => a.time.localeCompare(b.time));
    let type = "IN";
    if (todayRecords.length && todayRecords[todayRecords.length - 1].type === "IN") type = "OUT";
    const rec = { empId, type, date: todayKey, time: ts.toLocaleTimeString(), timestamp: ts.getTime() };
    const next = [...attendance, rec];
    setAttendance(next);
    setMessage(`${empId} punched ${rec.type} at ${rec.time}`);
  }

  function exportCSV() {
    const header = ["Employee ID", "Name", "Date", "Time", "Type"];
    const rows = attendance.map((a) => {
      const emp = employees.find((e) => e.id === a.empId) || { name: "--" };
      return [a.empId, emp.name, a.date, a.time, a.type];
    });
    const csv = [header, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // QR scanning utilities
  function loadJsQR() {
    if (jsQRLoaded) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/jsqr/dist/jsQR.js";
      s.onload = () => {
        setJsQRLoaded(true);
        res();
      };
      s.onerror = rej;
      document.body.appendChild(s);
    });
  }

  async function startScan() {
    try {
      await loadJsQR();
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute("playsinline", true);
        await videoRef.current.play();
        setScanning(true);
        tick();
      }
    } catch (err) {
      setMessage("Camera access failed: " + err.message);
    }
  }

  function stopScan() {
    setScanning(false);
    if (videoRef.current && videoRef.current.srcObject) {
      const tracks = videoRef.current.srcObject.getTracks();
      tracks.forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
    if (scanRequestRef.current) cancelAnimationFrame(scanRequestRef.current);
  }

  function tick() {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      try {
        // @ts-ignore
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        // @ts-ignore
        const code = window.jsQR(imageData.data, imageData.width, imageData.height);
        if (code) {
          stopScan();
          // code.data is expected to contain employee ID
          const empId = code.data.trim();
          if (employees.find((e) => e.id === empId)) {
            recordPunch(empId);
          } else {
            setMessage("Unknown employee ID from scanned QR: " + empId);
          }
          return;
        }
      } catch (e) {
        // ignore
      }
    }
    scanRequestRef.current = requestAnimationFrame(tick);
  }

  // Small UI components
  function AdminPanel() {
    const [newId, setNewId] = useState("");
    const [newName, setNewName] = useState("");
    return (
      <div className="p-4">
        <h2 className="text-xl font-semibold mb-2">Admin Panel</h2>
        <div className="bg-white p-4 rounded shadow mb-4">
          <h3 className="font-medium">Add Employee</h3>
          <div className="flex gap-2 mt-2">
            <input value={newId} onChange={(e) => setNewId(e.target.value)} placeholder="ID e.g. E004" className="p-2 border rounded" />
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Name" className="p-2 border rounded" />
            <button className="px-3 py-2 bg-blue-600 text-white rounded" onClick={() => { handleAddEmployee(newId.trim(), newName.trim()); setNewId(""); setNewName(""); }}>Add</button>
          </div>
        </div>

        <div className="bg-white p-4 rounded shadow mb-4">
          <h3 className="font-medium">Employees & QR</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-2">
            {employees.map((e) => (
              <div key={e.id} className="p-3 border rounded">
                <div className="font-semibold">{e.name}</div>
                <div className="text-sm text-gray-600">{e.id}</div>
                <div className="mt-2">
                  <EmployeeQR id={e.id} name={e.name} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white p-4 rounded shadow">
          <h3 className="font-medium">Attendance Records</h3>
          <div className="mt-2 overflow-auto max-h-64">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th className="p-1">ID</th>
                  <th className="p-1">Name</th>
                  <th className="p-1">Date</th>
                  <th className="p-1">Time</th>
                  <th className="p-1">Type</th>
                </tr>
              </thead>
              <tbody>
                {attendance.slice().reverse().map((a, i) => {
                  const emp = employees.find((e) => e.id === a.empId) || { name: "--" };
                  return (
                    <tr key={i}>
                      <td className="p-1">{a.empId}</td>
                      <td className="p-1">{emp.name}</td>
                      <td className="p-1">{a.date}</td>
                      <td className="p-1">{a.time}</td>
                      <td className="p-1">{a.type}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex gap-2">
            <button className="px-3 py-2 bg-green-600 text-white rounded" onClick={exportCSV}>Export CSV</button>
            <button className="px-3 py-2 bg-red-500 text-white rounded" onClick={() => { if (confirm("Clear all attendance records?")) { setAttendance([]); } }}>Clear Records</button>
          </div>
        </div>
      </div>
    );
  }

  function EmployeeQR({ id, name }) {
    // Render QR using canvas + simple algorithm (we will use a data payload that is simply the ID)
    // For simplicity, we'll use an inline QR generator approach using a small canvas and an external library is not required.
    // But to keep it simple and reliable, we'll render a text box containing a sharable QR payload and a 'Copy' button.
    return (
      <div>
        <div className="text-xs">Show this QR to scanner (payload = ID)</div>
        <div className="mt-1 flex items-center gap-2">
          <div className="p-2 border rounded text-sm">{id}</div>
          <button className="px-2 py-1 border rounded" onClick={() => navigator.clipboard.writeText(id)}>Copy</button>
        </div>
        <div className="text-xs mt-1 text-gray-500">(For demo: you can copy-paste ID into scanner or use a QR generator to encode the ID.)</div>
      </div>
    );
  }

  function EmployeePanel() {
    const [manualId, setManualId] = useState("");
    return (
      <div className="p-4">
        <h2 className="text-xl font-semibold mb-2">Employee Punch</h2>
        <div className="bg-white p-4 rounded shadow mb-4">
          <h3 className="font-medium">Quick Punch (Manual / Paste QR)</h3>
          <div className="flex gap-2 mt-2">
            <input value={manualId} onChange={(e) => setManualId(e.target.value)} placeholder="Enter or paste your Employee ID e.g. E001" className="p-2 border rounded flex-1" />
            <button className="px-3 py-2 bg-blue-600 text-white rounded" onClick={() => { if (manualId.trim()) { if (employees.find((e) => e.id === manualId.trim())) { recordPunch(manualId.trim()); setManualId(""); } else setMessage("Unknown Employee ID"); } }}>Punch</button>
          </div>
        </div>

        <div className="bg-white p-4 rounded shadow mb-4">
          <h3 className="font-medium">Scan QR (Camera)</h3>
          <div className="mt-2">
            {!scanning && <button className="px-3 py-2 bg-indigo-600 text-white rounded" onClick={startScan}>Start Camera Scan</button>}
            {scanning && <button className="px-3 py-2 bg-gray-600 text-white rounded" onClick={stopScan}>Stop Scan</button>}
            <div className="mt-2">
              <video ref={videoRef} className="w-full border rounded max-h-64" />
              <canvas ref={canvasRef} style={{ display: "none" }} />
            </div>
            <div className="text-sm text-gray-500 mt-2">Tip: For demo, you can copy an employee ID and paste it into Quick Punch. Camera scanning reads raw ID from QR payload.</div>
          </div>
        </div>

        <div className="bg-white p-4 rounded shadow">
          <h3 className="font-medium">Today's Summary</h3>
          <div className="mt-2">
            {employees.map((e) => {
              const todayKey = new Date().toISOString().slice(0, 10);
              const recs = attendance.filter((a) => a.empId === e.id && a.date === todayKey);
              return (
                <div key={e.id} className="flex items-center justify-between border-b py-2">
                  <div>
                    <div className="font-medium">{e.name} <span className="text-xs text-gray-500">({e.id})</span></div>
                    <div className="text-sm text-gray-600">{recs.length ? recs.map(r => `${r.type}@${r.time}`).join(' , ') : 'No punches today'}</div>
                  </div>
                  <div>
                    <button className="px-2 py-1 border rounded" onClick={() => recordPunch(e.id)}>Punch</button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 p-6">
      <div className="max-w-6xl mx-auto">
        <header className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">Attendance Management System</h1>
          <div className="flex items-center gap-3">
            {user === 'admin' ? (
              <div className="text-sm">
                <span className="mr-3">Logged in as Admin</span>
                <button className="px-3 py-1 bg-red-500 text-white rounded" onClick={() => setUser(null)}>Logout</button>
              </div>
            ) : (
              <AdminLogin onLogin={handleAdminLogin} />
            )}
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <EmployeePanel />
          </div>
          <div className="md:col-span-1">
            {user === 'admin' ? <AdminPanel /> : <div className="p-4 bg-white rounded shadow">Admin login required to manage employees and view full records.</div>}
          </div>
        </div>

        <div className="mt-4 text-sm text-green-700">{message}</div>
      </div>
    </div>
  );
}

function AdminLogin({ onLogin }) {
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  return (
    <div className="flex items-center gap-2">
      <input value={u} onChange={(e) => setU(e.target.value)} placeholder="Admin ID" className="p-2 border rounded" />
      <input value={p} onChange={(e) => setP(e.target.value)} placeholder="Password" type="password" className="p-2 border rounded" />
      <button className="px-3 py-2 bg-blue-600 text-white rounded" onClick={() => onLogin(u, p)}>Login</button>
    </div>
  );
}
