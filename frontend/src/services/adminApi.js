import api from "./api";

export const getDashboard = () =>
  api.get("/admin/dashboard");

export const getStudents = () =>
  api.get("/superadmin/students");

export const getTeachers = () =>
  api.get("/superadmin/teachers");

export const getDepartments = () =>
  api.get("/superadmin/departments");

export const getCourses = () =>
  api.get("/superadmin/courses");

export const getSubjects = () =>
  api.get("/superadmin/subjects");

export const getSections = () =>
  api.get("/superadmin/sections");

export const getClassrooms = () =>
  api.get("/superadmin/classrooms");

export const getAssignments = () =>
  api.get("/superadmin/assignments");

export const getTimetable = () =>
  api.get("/superadmin/timetable");

export const getShortage = () =>
  api.get("/admin/shortage");

export const getNotifications = () =>
  api.get("/notifications");

export const getActivityLogs = () =>
  api.get("/superadmin/activity-logs");