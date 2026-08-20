const state = {
  user: {},
  profile: {},
  analysis: {},
  report: {},
  questions: [],
  token: localStorage.getItem("career_ladder_token") || null,
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

function showView(name) {
  $$(".view").forEach((view) => view.classList.toggle("active", view.dataset.view === name));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function formToObject(form) {
  return Object.fromEntries(new FormData(form).entries());
}

async function apiCall(action, payload = {}) {
  const headers = { "Content-Type": "application/json" };
  if (state.token) headers["Authorization"] = `Bearer ${state.token}`;

  try {
    const res = await fetch(window.CAREER_LADDER_API, {
      method: "POST",
      headers,
      body: JSON.stringify({ action, payload }),
    });
    return await res.json();
  } catch (err) {
    console.error("API Error:", err);
    return { ok: false, error: err.message };
  }
}

async function processProfileAndResume(form) {
  $("#atsVerdict").textContent = "Parsing resume & running AI analysis...";
  
  const formData = new FormData(form);
  const fileInput = form.querySelector('input[type="file"]');
  const hasFile = fileInput && fileInput.files && fileInput.files.length > 0;

  let result;
  if (hasFile) {
    // Send via multipart form data to handle file upload
    try {
      const res = await fetch('/api/upload-resume', {
        method: 'POST',
        headers: state.token ? { "Authorization": `Bearer ${state.token}` } : {},
        body: formData,
      });
      result = await res.json();
    } catch (err) {
      console.error("Upload error:", err);
      result = { ok: false, error: err.message };
    }
  } else {
    // Fallback to text payload analysis
    state.profile = Object.fromEntries(formData.entries());
    result = await apiCall("analyze", state.profile);
  }

  if (result && result.ok) {
    state.analysis = result;
    if (result.questions) {
      state.questions = result.questions;
    }

    $("#atsScore").textContent = result.ats_score || 75;
    $("#atsVerdict").textContent = (result.ats_score >= 75)
      ? "Your resume is ATS friendly. Good keyword matching."
      : "Your resume needs stronger ATS alignment. Add target role keywords.";
    
    // Extracted skill badges
    const extractedSkills = result.extractedSkills || (state.profile.skills ? state.profile.skills.split(',') : []);
    const skillsHtml = extractedSkills.length 
      ? `<strong>Extracted Skills:</strong><br/>` + extractedSkills.map(s => `<span class="skill-tag">${s.trim()}</span>`).join('')
      : '';
    $("#extractedSkillsContainer").innerHTML = skillsHtml;

    $("#atsTips").innerHTML = (result.tips || []).map((tip) => `<li>${tip}</li>`).join("");
    
    // Display parsed or generated resume
    if (result.resumeText && result.resumeText.trim()) {
      $("#sampleResume").textContent = `--- PARSED RESUME TEXT ---\n\n` + result.resumeText.trim();
    } else {
      $("#sampleResume").textContent = `${state.user.name || "Your Name"}
${state.profile.location || "Location"} | ${state.user.phone || "Phone"}

CAREER OBJECTIVE
Motivated ${result.recommended_role} candidate with ${state.profile.education || "education"} and skills in ${state.profile.skills}.

SKILLS
${state.profile.skills}

PROJECTS
AI Career Recommendation System
- Built workflows and improved metrics using relevant tech.

TARGET ROLE
${result.recommended_role} | Expected salary: ${state.profile.salary}`;
    }
  } else {
    $("#atsVerdict").textContent = "Failed to analyze profile/resume. Please check connection.";
  }
}

function renderQuestions() {
  const roleTitle = state.analysis.recommended_role || "Data Analyst";
  
  // Use questions returned by AI / backend if available
  let questions = state.questions;
  if (!questions || questions.length === 0) {
    const gaps = state.analysis.skill_gaps || ["Python", "SQL"];
    questions = [
      {
        q: `Which skill is most critical for a ${roleTitle}?`,
        options: [gaps[0] || "Python", "Poster design", "Video editing"],
        answer: gaps[0] || "Python",
      },
      {
        q: "What makes a resume more ATS friendly?",
        options: ["Relevant keywords and simple formatting", "Heavy graphics", "No project details"],
        answer: "Relevant keywords and simple formatting",
      },
      {
        q: "What should a strong project bullet include?",
        options: ["Action, tool, and measurable result", "Only the project title", "A long paragraph"],
        answer: "Action, tool, and measurable result",
      },
    ];
    state.questions = questions;
  }
  
  $("#questionList").innerHTML = questions.map((item, index) => `
    <div class="question" data-answer="${item.answer}">
      <p>${index + 1}. ${item.q}</p>
      ${item.options.map((option) => `
        <label><input type="radio" name="q${index}" value="${option}" required> ${option}</label>
      `).join("")}
    </div>
  `).join("");
}

async function createReport(form) {
  const questionDivs = $$(".question");
  const total = questionDivs.length || 1;
  
  let correctCount = 0;
  questionDivs.forEach((question, index) => {
    const chosen = form.querySelector(`[name=q${index}]:checked`);
    if (chosen && chosen.value === question.dataset.answer) {
      correctCount++;
    }
  });

  const percentage = Math.round((correctCount / total) * 100);
  const roleTitle = state.analysis.recommended_role || "Tech Professional";
  const passed = percentage >= 50;
  
  state.report = { 
    fit: percentage, 
    correct: correctCount, 
    total, 
    percentage,
    passed, 
    role: roleTitle 
  };

  $("#roleFit").textContent = `${percentage}%`;
  
  const chartData = state.analysis.salary_chart || [];
  if (chartData.length > 0) {
    $("#incomeRange").textContent = `${chartData[0].salary_lpa}-${chartData[chartData.length-1].salary_lpa} LPA`;
  }
  
  const companies = state.analysis.company_hiring_share || {};
  const topCompany = Object.keys(companies)[0] || "Top Tech";
  $("#topCompany").textContent = topCompany;
  
  drawSalaryChart(chartData);
  drawCompanyPie(companies);

  const jobsBanner = $("#jobsAlertBanner");
  const coursesBanner = $("#coursesAlertBanner");

  if (passed) {
    // PASS SCORE >= 50% -> JOB RECOMMENDATION
    $("#fitSummary").textContent = `🎉 Score: ${percentage}% (PASSED). You are qualified for ${roleTitle} job openings!`;
    
    if (jobsBanner) {
      jobsBanner.className = "alert-banner alert-pass";
      jobsBanner.innerHTML = `
        <div><strong>🎉 TEST RESULT: PASSED (${percentage}%)</strong></div>
        <div>Congratulations! You scored ${percentage}% (>= 50% threshold) on your skill evaluation. You meet the eligibility criteria for <strong>${roleTitle}</strong> openings.</div>
      `;
      jobsBanner.classList.remove("hidden");
    }

    await renderJobs(roleTitle);
    showView("jobs");
  } else {
    // FAIL SCORE < 50% -> COURSE RECOMMENDATION
    if (coursesBanner) {
      coursesBanner.className = "alert-banner alert-fail";
      coursesBanner.innerHTML = `
        <div><strong>⚠️ TEST RESULT: NOT ELIGIBLE YET (${percentage}%)</strong></div>
        <div>You scored ${percentage}%, which is below the 50% passing threshold for direct job placement. We strongly recommend enrolling in the courses below to strengthen your skills before applying.</div>
      `;
      coursesBanner.classList.remove("hidden");
    }

    await renderCourses();
    showView("courses");
  }
}

function drawSalaryChart(chartData) {
  const canvas = $("#salaryChart");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!chartData || chartData.length === 0) return;
  
  const values = chartData.map(d => d.salary_lpa);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#d9e1dc";
  ctx.lineWidth = 1;
  for (let y = 40; y <= 220; y += 45) {
    ctx.beginPath();
    ctx.moveTo(48, y);
    ctx.lineTo(530, y);
    ctx.stroke();
  }
  ctx.strokeStyle = "#217957";
  ctx.lineWidth = 4;
  ctx.beginPath();
  values.forEach((value, index) => {
    const x = 58 + index * 116;
    const y = 230 - value * 6.4;
    index ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.stroke();
  ctx.fillStyle = "#17201d";
  ctx.font = "14px sans-serif";
  values.forEach((value, index) => {
    const x = 58 + index * 116;
    const y = 230 - value * 6.4;
    ctx.beginPath();
    ctx.fillStyle = "#f5c451";
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#17201d";
    ctx.fillText(`${value} LPA`, x - 18, y - 14);
  });
}

function drawCompanyPie(companiesMap) {
  const canvas = $("#companyPie");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  
  const companies = Object.keys(companiesMap);
  const values = Object.values(companiesMap);
  const colors = ["#217957", "#3f6fb5", "#f5c451", "#c15f6f", "#7e6a55"];
  let start = -Math.PI / 2;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  const total = values.reduce((a, b) => a + b, 0);
  
  values.forEach((value, index) => {
    const pct = value / total;
    const angle = pct * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(125, 130);
    ctx.fillStyle = colors[index % colors.length];
    ctx.arc(125, 130, 90, start, start + angle);
    ctx.closePath();
    ctx.fill();
    start += angle;
  });
  
  ctx.font = "14px sans-serif";
  companies.forEach((company, index) => {
    ctx.fillStyle = colors[index % colors.length];
    ctx.fillRect(235, 54 + index * 34, 14, 14);
    ctx.fillStyle = "#17201d";
    ctx.fillText(`${company} ${values[index]}%`, 258, 66 + index * 34);
  });
}

async function renderJobs(term = "") {
  const res = await apiCall("jobs", { query: term });
  const matches = res.jobs || [];
  
  $("#jobResults").innerHTML = matches.length ? matches.map((job) => `
    <article class="job-card">
      <header>
        <div><strong>${job.role}</strong><p>${job.company} · ${job.location}</p></div>
        <span class="tag">${job.type || "Full-time"}</span>
      </header>
      <p>Expected income: ${job.salary}</p>
      <button class="primary" type="button" onclick="alert('Redirecting to external job application...')">Apply</button>
    </article>
  `).join("") : "<p>No jobs found for this query right now.</p>";
}

async function renderCourses() {
  const roleTitle = state.analysis.recommended_role || state.profile.interest || "";
  const location = state.profile.location || "your location";
  
  const res = await apiCall("courses", { query: roleTitle });
  const courses = res.courses || [];
  
  $("#courseContext").textContent = `${state.profile.education || "Your education"} · ${roleTitle} · ${location}`;
  $("#courseCards").innerHTML = courses.length ? courses.map((course) => `
    <article class="course-card">
      <header><strong>${course.name}</strong><span class="tag">${course.mode}</span></header>
      <p>${course.institute}</p>
      <b>${course.price}</b>
      <button class="primary enroll" type="button" data-course="${course.name}">Enroll</button>
    </article>
  `).join("") : "<p>No courses found for your profile.</p>";
  
  $("#careerPath").innerHTML = [
    ["Current course", state.profile.education || "Complete your current education"],
    ["Skill enhancement course", courses[0]?.name || "Select a course"],
    ["Target Job Role", roleTitle],
    ["Expected Salary Outcome", state.analysis.salary_chart ? `${state.analysis.salary_chart[0]?.salary_lpa} LPA+` : "Market Standard"],
  ].map(([title, body]) => `<div class="path-step"><b>${title}</b><span>${body}</span></div>`).join("");
}

// Event Listeners
$("#signupForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  state.user = formToObject(event.currentTarget);
  const res = await apiCall("signup", state.user);
  if (res.ok && res.token) {
    state.token = res.token;
    localStorage.setItem("career_ladder_token", res.token);
  }
  showView("profile");
});

$("#loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  state.user.phone = new FormData(event.currentTarget).get("loginPhone");
  const res = await apiCall("login", { phone: state.user.phone });
  if (res.ok && res.token) {
    state.token = res.token;
    localStorage.setItem("career_ladder_token", res.token);
  }
  showView("profile");
});

$("#googleSignup").addEventListener("click", async () => {
  state.user = { name: "Google User", phone: "Google account", dob: "" };
  const res = await apiCall("signup", state.user);
  if (res.ok && res.token) {
    state.token = res.token;
    localStorage.setItem("career_ladder_token", res.token);
  }
  showView("profile");
});

$("#loginShortcut").addEventListener("click", () => {
  $("#signupForm").classList.add("hidden");
  $("#loginForm").classList.remove("hidden");
});

$("#signupShortcut").addEventListener("click", () => {
  $("#loginForm").classList.add("hidden");
  $("#signupForm").classList.remove("hidden");
});

$("#profileForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  state.profile = formToObject(event.currentTarget);
  await processProfileAndResume(event.currentTarget);
  await renderCourses();
  showView("resume");
});

$("#startTest").addEventListener("click", () => {
  renderQuestions();
  showView("test");
});

$("#skillTest").addEventListener("submit", async (event) => {
  event.preventDefault();
  await createReport(event.currentTarget);
  await apiCall("report", state.report);
});

$("#searchJobs").addEventListener("click", () => renderJobs($("#jobSearch").value));

$("#paymentDialog").addEventListener("close", async () => {
  if ($("#paymentDialog").returnValue === "paid") {
    await apiCall("payment", {
      user: state.user.phone || state.user.name || "guest",
      course: $("#paymentCourse").textContent,
      provider: "Razorpay (Mock)",
    });
    alert("Payment successful! You are now enrolled.");
  }
});

document.addEventListener("click", async (event) => {
  const nav = event.target.closest("[data-nav]");
  if (nav) {
    if (nav.dataset.nav === "courses") await renderCourses();
    if (nav.dataset.nav === "jobs") await renderJobs($("#jobSearch")?.value || "");
    showView(nav.dataset.nav);
  }

  const enroll = event.target.closest(".enroll");
  if (enroll) {
    $("#paymentCourse").textContent = enroll.dataset.course;
    $("#paymentDialog").showModal();
  }
});
