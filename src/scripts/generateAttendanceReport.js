import { collection, getDocs } from 'firebase/firestore';
import fs from 'fs';
import path from 'path';
import { db } from '../firebase/config.js';

async function generateAttendanceReport() {
  try {
    console.log('Fetching data from Firebase...');

    // Fetch students
    const studentsSnapshot = await getDocs(collection(db, 'students'));
    const students = studentsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    // Fetch attendances
    const attendancesSnapshot = await getDocs(collection(db, 'attendances'));
    const attendances = attendancesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    // Fetch sanctions from department collections
    const sanctionCollections = ['cmat_sanctions', 'ceas_sanctions', 'coc_sanctions'];
    const sanctions = [];
    for (const coll of sanctionCollections) {
      const snapshot = await getDocs(collection(db, coll));
      sanctions.push(...snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }

    // Fetch events
    const eventsSnapshot = await getDocs(collection(db, 'events'));
    const events = eventsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    console.log('Processing data...');

    // Create event map for quick lookup
    const eventMap = new Map(events.map(event => [event.id, event]));

    // Group attendances by studentId
    const attendanceMap = new Map();
    attendances.forEach(att => {
      if (!attendanceMap.has(att.studentId)) {
        attendanceMap.set(att.studentId, []);
      }
      attendanceMap.get(att.studentId).push(att);
    });

    // Group sanctions by studentId
    const sanctionMap = new Map();
    sanctions.forEach(sanction => {
      if (!sanctionMap.has(sanction.studentId)) {
        sanctionMap.set(sanction.studentId, []);
      }
      sanctionMap.get(sanction.studentId).push(sanction);
    });

    // Process students
    const studentReports = [];
    let totalStudents = students.length;
    let totalAttendanceRecords = 0;
    let totalPresent = 0;
    let totalSanctions = sanctions.length;

    students.forEach(student => {
      const studentAttendances = attendanceMap.get(student.studentId) || [];
      const studentSanctions = sanctionMap.get(student.studentId) || [];

      totalAttendanceRecords += studentAttendances.length;

      const presentCount = studentAttendances.filter(att => att.status === 'present').length;
      totalPresent += presentCount;

      const attendancePercentage = studentAttendances.length > 0 ? ((presentCount / studentAttendances.length) * 100).toFixed(2) : '0.00';

      studentReports.push({
        student,
        attendances: studentAttendances,
        sanctions: studentSanctions,
        presentCount,
        totalAttendances: studentAttendances.length,
        attendancePercentage
      });
    });

    const averageAttendanceRate = totalAttendanceRecords > 0 ? ((totalPresent / totalAttendanceRecords) * 100).toFixed(2) : '0.00';

    console.log('Generating HTML report...');

    // Generate HTML
    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Comprehensive Attendance Report</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 20px; }
    h1, h2 { color: #333; }
    .summary { background-color: #f0f0f0; padding: 10px; margin-bottom: 20px; }
    .student { border: 1px solid #ccc; margin-bottom: 20px; padding: 10px; }
    .attendance { margin-left: 20px; }
    .sanction { color: red; margin-left: 20px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
    th { background-color: #f2f2f2; }
  </style>
</head>
<body>
  <h1>Comprehensive Attendance Report</h1>
  <div class="summary">
    <h2>Summary Statistics</h2>
    <p>Total Students: ${totalStudents}</p>
    <p>Total Attendance Records: ${totalAttendanceRecords}</p>
    <p>Overall Present Count: ${totalPresent}</p>
    <p>Average Attendance Rate: ${averageAttendanceRate}%</p>
    <p>Total Sanctions: ${totalSanctions}</p>
  </div>
  <h2>Student Reports</h2>
  ${studentReports.map(report => `
    <div class="student">
      <h3>${report.student.firstName} ${report.student.middleName || ''} ${report.student.lastName} (${report.student.studentId})</h3>
      <p>Department: ${report.student.department}, Course: ${report.student.course}, Year: ${report.student.year}, Section: ${report.student.section}</p>
      <p>Attendance Percentage: ${report.attendancePercentage}% (${report.presentCount}/${report.totalAttendances} present)</p>
      ${report.attendances.length > 0 ? `
        <div class="attendance">
          <h4>Attendance Records:</h4>
          <table>
            <tr><th>Event</th><th>Date</th><th>Status</th></tr>
            ${report.attendances.map(att => {
              const event = eventMap.get(att.eventId);
              return `<tr><td>${event ? event.title : 'Unknown'}</td><td>${att.date || 'N/A'}</td><td>${att.status}</td></tr>`;
            }).join('')}
          </table>
        </div>
      ` : '<p>No attendance records.</p>'}
      ${report.sanctions.length > 0 ? `
        <div class="sanction">
          <h4>Sanctions:</h4>
          <ul>
            ${report.sanctions.map(san => `<li>${san.penaltyType} - ${san.penaltyDetails} (Remarks: ${san.remarks})</li>`).join('')}
          </ul>
        </div>
      ` : ''}
    </div>
  `).join('')}
</body>
</html>
    `;

    // Write to file
    const outputPath = path.join(process.cwd(), 'attendanceReport.html');
    fs.writeFileSync(outputPath, html);
    console.log(`Report generated successfully: ${outputPath}`);

  } catch (error) {
    console.error('Error generating report:', error);
  }
}

// Run the script
generateAttendanceReport();
