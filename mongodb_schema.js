/**
 * Career Ladder - MongoDB Schema Design
 * 
 * This file documents the structure of the MongoDB collections used in the project.
 * If you were to use Mongoose (Node.js), these would be your models.
 * Since we are using PHP, we follow this schema structure when inserting documents.
 */

// 1. Users Collection
const userSchema = {
  _id: "ObjectId", // Auto-generated
  id: "String", // Unique reference ID (hex string)
  name: "String",
  phone: "String",
  dob: "Date",
  email: "String", // Optional, used if Google Auth is integrated
  password_hash: "String", // Optional, if manual auth
  created_at: "Date"
};

// 2. Profiles Collection (Stores user input for resume/skills)
const profileSchema = {
  _id: "ObjectId",
  id: "String",
  user_phone: "String", // Reference to user
  education: "String",
  skills: "String", // Comma-separated or array
  interest: "String",
  location: "String",
  salary: "String",
  resume_url: "String", // Path to uploaded file (optional)
  created_at: "Date"
};

// 3. Reports Collection (ATS scores and Eligibility)
const reportSchema = {
  _id: "ObjectId",
  id: "String",
  user_phone: "String",
  fit_score: "Number", // 0-100
  correct_answers: "Number",
  recommended_role: {
    title: "String",
    salary: "String",
    companies: ["String"],
    skills: ["String"]
  },
  created_at: "Date"
};

// 4. Payments Collection
const paymentSchema = {
  _id: "ObjectId",
  id: "String",
  user: "String", // Phone or Name
  course: "String",
  provider: "String", // 'stripe', 'razorpay', 'demo gateway'
  status: "String", // 'captured', 'failed', 'pending'
  paidAt: "Date",
  created_at: "Date"
};

// Note: Resumes, Skills, Job Recommendations, and Courses can also be dynamic collections.
// For this application, Jobs and Courses are fetched dynamically (mocked API).
