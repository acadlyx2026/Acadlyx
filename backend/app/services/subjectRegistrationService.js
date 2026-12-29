import axios from "axios";

const API_URL = "http://127.0.0.1:5000/subject-registration";

// Get authentication token
const getToken = () => {
  return localStorage.getItem("token");
};

// Axios configuration
const getConfig = () => ({
  headers: {
    Authorization: `Bearer ${getToken()}`,
    "Content-Type": "application/json",
  },
});

// =====================================================
// ADMIN / SUPER ADMIN
// =====================================================

// Get all registration configurations
export const getRegistrationConfigs = async () => {
  const response = await axios.get(`${API_URL}/config`, getConfig());
  return response.data;
};

// Get a specific configuration
export const getRegistrationConfig = async (configId) => {
  const response = await axios.get(
    `${API_URL}/config/${configId}`,
    getConfig()
  );
  return response.data;
};

// Create configuration
export const createRegistrationConfig = async (data) => {
  const response = await axios.post(
    `${API_URL}/config`,
    data,
    getConfig()
  );
  return response.data;
};

// Update configuration
export const updateRegistrationConfig = async (configId, data) => {
  const response = await axios.put(
    `${API_URL}/config/${configId}`,
    data,
    getConfig()
  );
  return response.data;
};

// Open or close registration
export const updateRegistrationStatus = async (configId, status) => {
  const response = await axios.put(
    `${API_URL}/config/${configId}/status`,
    { status },
    getConfig()
  );
  return response.data;
};

// Lock or unlock registration
export const updateRegistrationLock = async (configId, locked) => {
  const response = await axios.put(
    `${API_URL}/config/${configId}/lock`,
    { locked },
    getConfig()
  );
  return response.data;
};

// Get students registered under a configuration
export const getRegisteredStudents = async (configId) => {
  const response = await axios.get(
    `${API_URL}/config/${configId}/students`,
    getConfig()
  );
  return response.data;
};

// =====================================================
// STUDENT
// =====================================================

// Get student registration configuration
export const getStudentRegistrationConfig = async () => {
  const response = await axios.get(
    `${API_URL}/student/config`,
    getConfig()
  );
  return response.data;
};

// Submit student registration
export const submitStudentRegistration = async (data) => {
  const response = await axios.post(
    `${API_URL}/student/submit`,
    data,
    getConfig()
  );
  return response.data;
};

// Get my registered subjects
export const getMyRegisteredSubjects = async () => {
  const response = await axios.get(
    `${API_URL}/my-subjects`,
    getConfig()
  );
  return response.data;
};

// =====================================================
// EXISTING APIs
// =====================================================

// Get all registrations (Admin)
export const getAllRegistrations = async (params = {}) => {
  const response = await axios.get(`${API_URL}/`, {
    ...getConfig(),
    params,
  });
  return response.data;
};

// Assign compulsory subject to one student
export const assignCompulsorySubject = async (data) => {
  const response = await axios.post(
    `${API_URL}/compulsory`,
    data,
    getConfig()
  );
  return response.data;
};

// Bulk assign compulsory subjects
export const assignCompulsorySubjectsBulk = async (data) => {
  const response = await axios.post(
    `${API_URL}/compulsory/bulk`,
    data,
    getConfig()
  );
  return response.data;
};

// Register one elective (legacy endpoint)
export const registerElective = async (data) => {
  const response = await axios.post(
    `${API_URL}/elective`,
    data,
    getConfig()
  );
  return response.data;
};

// Cancel registration
export const cancelRegistration = async (registrationId) => {
  const response = await axios.put(
    `${API_URL}/${registrationId}/cancel`,
    {},
    getConfig()
  );
  return response.data;
};