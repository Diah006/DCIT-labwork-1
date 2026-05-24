import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const filepath = path.join(__dirname, "data.json");

function readData() {
  try {
    const raw = fs.readFileSync(filepath, "utf-8");
    return JSON.parse(raw);
  } catch (error) {
    console.error("Error reading data.json:", error);
    return {
      students: [],
      instructors: [],
      courses: [],
      enrollments: [],
      assignments: [],
      grades: []
    };
  }
}

function writeData(data) {
  try {
    fs.writeFileSync(filepath, JSON.stringify(data, null, 2), "utf-8");
    return true;
  } catch (error) {
    console.error("Error writing to data.json:", error);
    return false;
  }
}

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;

function setupCRUDRoutes(entityName) {
  // GET all
  app.get(`/api/${entityName}`, (req, res) => {
    const data = readData();
    res.json(data[entityName] || []);
  });

  app.get(`/api/${entityName}/:id`, (req, res) => {
    const data = readData();
    const id = parseInt(req.params.id, 10);
    const item = (data[entityName] || []).find(x => x.id === id);
    if (!item) {
      return res.status(404).json({ error: `${entityName.slice(0, -1)} not found` });
    }
    res.json(item);
  });

  app.post(`/api/${entityName}`, (req, res) => {
    const data = readData();
    const items = data[entityName] || [];

    const maxId = items.reduce((max, x) => (x.id > max ? x.id : max), 0);
    const newId = maxId + 1;

    const newItem = { id: newId, ...req.body };
    items.push(newItem);
    data[entityName] = items;

    if (writeData(data)) {
      res.status(201).json(newItem);
    } else {
      res.status(500).json({ error: "Failed to save data" });
    }
  });

  app.put(`/api/${entityName}/:id`, (req, res) => {
    const data = readData();
    const items = data[entityName] || [];
    const id = parseInt(req.params.id, 10);
    const idx = items.findIndex(x => x.id === id);

    if (idx === -1) {
      return res.status(404).json({ error: `${entityName.slice(0, -1)} not found` });
    }

    items[idx] = { ...items[idx], ...req.body, id };
    data[entityName] = items;

    if (writeData(data)) {
      res.json(items[idx]);
    } else {
      res.status(500).json({ error: "Failed to save data" });
    }
  });

  app.delete(`/api/${entityName}/:id`, (req, res) => {
    const data = readData();
    const items = data[entityName] || [];
    const id = parseInt(req.params.id, 10);
    const idx = items.findIndex(x => x.id === id);

    if (idx === -1) {
      return res.status(404).json({ error: `${entityName.slice(0, -1)} not found` });
    }

    const deletedItem = items.splice(idx, 1)[0];
    data[entityName] = items;

    if (writeData(data)) {
      res.json({ message: `${entityName.slice(0, -1)} deleted successfully`, deletedItem });
    } else {
      res.status(500).json({ error: "Failed to save data" });
    }
  });
}



app.get("/api/students/:id/gpa", (req, res) => {
  const data = readData();
  const studentId = parseInt(req.params.id, 10);
  const student = data.students.find(s => s.id === studentId);
  if (!student) {
    return res.status(404).json({ error: "Student not found" });
  }

  const GRADE_POINTS = {
    'A': 4.0, 'A-': 3.7, 'B+': 3.3, 'B': 3.0, 'B-': 2.7,
    'C+': 2.3, 'C': 2.0, 'C-': 1.7, 'D+': 1.3, 'D': 1.0, 'F': 0.0
  };

  // Filter completed enrollments with a grade
  const completedEnrollments = data.enrollments.filter(e =>
    e.studentId === studentId &&
    e.status === "completed" &&
    e.grade !== null &&
    e.grade !== undefined
  );

  if (completedEnrollments.length === 0) {
    return res.json({
      studentId,
      studentName: `${student.firstName} ${student.lastName}`,
      gpa: 0.0,
      unweightedGpa: 0.0,
      coursesCount: 0,
      totalCredits: 0,
      message: "No graded completed courses found"
    });
  }

  let totalPoints = 0;
  let totalCredits = 0;
  let unweightedSum = 0;

  completedEnrollments.forEach(e => {
    const gradeVal = GRADE_POINTS[e.grade.toUpperCase()];
    const course = data.courses.find(c => c.id === e.courseId);
    const credits = course ? course.credits : 0;

    if (gradeVal !== undefined) {
      totalPoints += gradeVal * credits;
      totalCredits += credits;
      unweightedSum += gradeVal;
    }
  });

  const gpa = totalCredits > 0 ? parseFloat((totalPoints / totalCredits).toFixed(2)) : 0.0;
  const unweightedGpa = parseFloat((unweightedSum / completedEnrollments.length).toFixed(2));

  res.json({
    studentId,
    studentName: `${student.firstName} ${student.lastName}`,
    gpa,
    unweightedGpa,
    coursesCount: completedEnrollments.length,
    totalCredits
  });
});

// Calculate Course Average Grade
app.get("/api/courses/:id/average", (req, res) => {
  const data = readData();
  const courseId = parseInt(req.params.id, 10);
  const course = data.courses.find(c => c.id === courseId);
  if (!course) {
    return res.status(404).json({ error: "Course not found" });
  }

  const GRADE_POINTS = {
    'A': 4.0, 'A-': 3.7, 'B+': 3.3, 'B': 3.0, 'B-': 2.7,
    'C+': 2.3, 'C': 2.0, 'C-': 1.7, 'D+': 1.3, 'D': 1.0, 'F': 0.0
  };

  const enrollments = data.enrollments.filter(e =>
    e.courseId === courseId &&
    e.status === "completed" &&
    e.grade !== null &&
    e.grade !== undefined
  );

  let finalGradeSum = 0;
  let finalGradeCount = 0;
  enrollments.forEach(e => {
    const gradeVal = GRADE_POINTS[e.grade.toUpperCase()];
    if (gradeVal !== undefined) {
      finalGradeSum += gradeVal;
      finalGradeCount++;
    }
  });
  const averageFinalGrade = finalGradeCount > 0 ? parseFloat((finalGradeSum / finalGradeCount).toFixed(2)) : null;

  const courseAssignments = data.assignments.filter(a => a.courseId === courseId);
  const assignmentIds = courseAssignments.map(a => a.id);
  const assignmentGrades = data.grades.filter(g => assignmentIds.includes(g.assignmentId));

  let scorePercentageSum = 0;
  let scoreGradesCount = 0;

  assignmentGrades.forEach(g => {
    const assignment = courseAssignments.find(a => a.id === g.assignmentId);
    if (assignment && assignment.maxPoints > 0) {
      scorePercentageSum += (g.score / assignment.maxPoints) * 100;
      scoreGradesCount++;
    }
  });

  const averageAssignmentPercentage = scoreGradesCount > 0 ? parseFloat((scorePercentageSum / scoreGradesCount).toFixed(2)) : null;

  res.json({
    courseId,
    courseCode: course.code,
    courseName: course.name,
    averageFinalGradeScale4: averageFinalGrade,
    averageAssignmentPercentage,
    enrollmentCount: enrollments.length,
    gradedAssignmentsCount: scoreGradesCount
  });
});

// Get Instructor's Students
app.get("/api/instructors/:id/students", (req, res) => {
  const data = readData();
  const instructorId = parseInt(req.params.id, 10);
  const instructor = data.instructors.find(i => i.id === instructorId);
  if (!instructor) {
    return res.status(404).json({ error: "Instructor not found" });
  }

  const courseIds = data.courses.filter(c => c.instructorId === instructorId).map(c => c.id);
  const studentIds = data.enrollments.filter(e => courseIds.includes(e.courseId)).map(e => e.studentId);
  const uniqueStudentIds = [...new Set(studentIds)];
  const students = data.students.filter(s => uniqueStudentIds.includes(s.id));

  res.json(students);
});

// Get Student's Schedule
app.get("/api/students/:id/schedule", (req, res) => {
  const data = readData();
  const studentId = parseInt(req.params.id, 10);
  const student = data.students.find(s => s.id === studentId);
  if (!student) {
    return res.status(404).json({ error: "Student not found" });
  }

  const currentEnrollments = data.enrollments.filter(e => e.studentId === studentId && e.status === "enrolled");
  const currentSchedule = currentEnrollments.map(e => {
    const course = data.courses.find(c => c.id === e.courseId);
    return {
      enrollmentId: e.id,
      semester: e.semester,
      status: e.status,
      course: course || null
    };
  });

  res.json({
    studentId,
    studentName: `${student.firstName} ${student.lastName}`,
    schedule: currentSchedule
  });
});


// Get student's enrollments
app.get("/api/students/:id/enrollments", (req, res) => {
  const data = readData();
  const studentId = parseInt(req.params.id, 10);
  const student = data.students.find(s => s.id === studentId);
  if (!student) {
    return res.status(404).json({ error: "Student not found" });
  }
  const enrollments = data.enrollments.filter(e => e.studentId === studentId);
  res.json(enrollments);
});

// Get student's courses
app.get("/api/students/:id/courses", (req, res) => {
  const data = readData();
  const studentId = parseInt(req.params.id, 10);
  const student = data.students.find(s => s.id === studentId);
  if (!student) {
    return res.status(404).json({ error: "Student not found" });
  }
  const studentEnrollments = data.enrollments.filter(e => e.studentId === studentId);
  const courseIds = studentEnrollments.map(e => e.courseId);
  const courses = data.courses.filter(c => courseIds.includes(c.id));
  res.json(courses);
});

// Get students in a course
app.get("/api/courses/:id/students", (req, res) => {
  const data = readData();
  const courseId = parseInt(req.params.id, 10);
  const course = data.courses.find(c => c.id === courseId);
  if (!course) {
    return res.status(404).json({ error: "Course not found" });
  }
  const courseEnrollments = data.enrollments.filter(e => e.courseId === courseId);
  const studentIds = courseEnrollments.map(e => e.studentId);
  const students = data.students.filter(s => studentIds.includes(s.id));
  res.json(students);
});

// Get instructor's courses
app.get("/api/instructors/:id/courses", (req, res) => {
  const data = readData();
  const instructorId = parseInt(req.params.id, 10);
  const instructor = data.instructors.find(i => i.id === instructorId);
  if (!instructor) {
    return res.status(404).json({ error: "Instructor not found" });
  }
  const courses = data.courses.filter(c => c.instructorId === instructorId);
  res.json(courses);
});

// Get course assignments
app.get("/api/courses/:id/assignments", (req, res) => {
  const data = readData();
  const courseId = parseInt(req.params.id, 10);
  const course = data.courses.find(c => c.id === courseId);
  if (!course) {
    return res.status(404).json({ error: "Course not found" });
  }
  const assignments = data.assignments.filter(a => a.courseId === courseId);
  res.json(assignments);
});

// Get grades for enrollment
app.get("/api/enrollments/:id/grades", (req, res) => {
  const data = readData();
  const enrollmentId = parseInt(req.params.id, 10);
  const enrollment = data.enrollments.find(e => e.id === enrollmentId);
  if (!enrollment) {
    return res.status(404).json({ error: "Enrollment not found" });
  }
  const grades = data.grades.filter(g => g.enrollmentId === enrollmentId);
  res.json(grades);
});


const entities = ["students", "instructors", "courses", "enrollments", "assignments", "grades"];
entities.forEach(setupCRUDRoutes);


// Start the server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
