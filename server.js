const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const multer = require('multer');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');

const app = express();
const PORT = process.env.PORT || 8080;
const isVercel = !!process.env.VERCEL;

app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Configure Multer storage (Use /tmp when running on Vercel Serverless)
const uploadDir = isVercel ? '/tmp' : path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
    try { fs.mkdirSync(uploadDir, { recursive: true }); } catch (e) {}
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + '-' + file.originalname);
    }
});
const upload = multer({ storage: storage });

// Helper to save data (/tmp in Vercel, data/ in Local)
function saveRecord(collection, payload) {
    const dirPath = isVercel ? '/tmp' : path.join(__dirname, 'data');
    if (!fs.existsSync(dirPath)) {
        try { fs.mkdirSync(dirPath, { recursive: true }); } catch (e) {}
    }
    
    const filePath = path.join(dirPath, `${collection}.json`);
    let data = [];
    if (fs.existsSync(filePath)) {
        try {
            data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        } catch (e) {
            data = [];
        }
    }
    
    const record = {
        ...payload,
        id: Math.random().toString(36).substr(2, 9),
        created_at: new Date().toISOString()
    };
    
    data.push(record);
    try {
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
    } catch (e) {}
    return record;
}

// Read sample dataset
function getDataset() {
    try {
        const filePath = path.join(__dirname, 'data', 'sample_dataset.json');
        if (fs.existsSync(filePath)) {
            return JSON.parse(fs.readFileSync(filePath, 'utf8'));
        }
    } catch (e) {}
    
    return {
        jobs: [
            { role: "Data Analyst", company: "Deloitte", location: "Bengaluru", salary: "8-13 LPA", type: "Hybrid" },
            { role: "AI Engineer", company: "Microsoft", location: "Hyderabad", salary: "18-28 LPA", type: "On-site" },
            { role: "Python Developer", company: "Razorpay", location: "Remote", salary: "10-18 LPA", type: "Remote" },
            { role: "ML Intern", company: "Zoho", location: "Chennai", salary: "4-7 LPA", type: "On-site" },
            { role: "Business Analyst", company: "Accenture", location: "Pune", salary: "7-12 LPA", type: "Hybrid" },
            { role: "Data Scientist", company: "Amazon", location: "Bengaluru", salary: "20-35 LPA", type: "On-site" },
            { role: "Backend Engineer", company: "Flipkart", location: "Bengaluru", salary: "15-25 LPA", type: "Hybrid" }
        ],
        courses: [
            { name: "AI Engineer Job Bootcamp", institute: "Scaler Academy", price: "₹12,999", mode: "Online", target: "AI Engineer" },
            { name: "Python + Portfolio Projects", institute: "Coursera Professional Certificate", price: "₹3,999", mode: "Online", target: "Python Developer" },
            { name: "Advanced Data Analytics", institute: "Career Ladder Institute", price: "₹8,499", mode: "Hybrid", target: "Data Analyst" },
            { name: "Deep Learning Specialization", institute: "Coursera", price: "₹4,500", mode: "Online", target: "AI Engineer" }
        ]
    };
}

// Extract text from uploaded file
async function extractTextFromFile(filePath, mimeType, originalName) {
    try {
        const buffer = fs.readFileSync(filePath);
        const ext = path.extname(originalName || filePath).toLowerCase();
        
        if (ext === '.pdf' || mimeType === 'application/pdf') {
            const data = await pdfParse(buffer);
            return data.text || '';
        } else if (ext === '.docx' || ext === '.doc' || (mimeType && mimeType.includes('word'))) {
            const result = await mammoth.extractRawText({ buffer: buffer });
            return result.value || '';
        } else {
            return buffer.toString('utf8');
        }
    } catch (err) {
        console.error("Error extracting text from file:", err);
        return "";
    }
}

// Skill extraction dictionary
const KNOWN_SKILLS = [
    "Python", "SQL", "Java", "C++", "JavaScript", "TypeScript", "React", "Node.js", "Express", 
    "HTML", "CSS", "Django", "Flask", "FastAPI", "Machine Learning", "Deep Learning", "NLP", 
    "TensorFlow", "PyTorch", "Scikit-learn", "Pandas", "NumPy", "Data Analysis", "Tableau", 
    "Power BI", "Excel", "Statistics", "AWS", "Azure", "Docker", "Kubernetes", "Git", "MongoDB", 
    "PostgreSQL", "MySQL", "Agile", "Project Management", "Communication", "Problem Solving"
];

function extractSkillsFromText(text, userSkillsInput = "") {
    const combined = (text + " " + userSkillsInput).toLowerCase();
    const found = new Set();
    
    if (userSkillsInput) {
        userSkillsInput.split(',').forEach(s => {
            const trimmed = s.trim();
            if (trimmed) found.add(trimmed);
        });
    }

    KNOWN_SKILLS.forEach(skill => {
        if (combined.includes(skill.toLowerCase())) {
            found.add(skill);
        }
    });

    return Array.from(found);
}

// Question bank for generating MCQ tests
function generateTailoredQuestions(extractedSkills, targetRole = "") {
    const skillBank = {
        "python": [
            { q: "What does the `__init__` method do in Python classes?", options: ["Initializes object attributes", "Destroys the object", "Imports external modules"], answer: "Initializes object attributes" },
            { q: "Which data structure in Python is immutable?", options: ["Tuple", "List", "Dictionary"], answer: "Tuple" },
            { q: "What is list comprehension in Python?", options: ["Concise syntax to construct lists", "A debugger tool", "A file system command"], answer: "Concise syntax to construct lists" }
        ],
        "sql": [
            { q: "Which SQL clause filters aggregated group data?", options: ["HAVING", "WHERE", "GROUP BY"], answer: "HAVING" },
            { q: "What type of JOIN returns matched records from both tables?", options: ["INNER JOIN", "FULL OUTER JOIN", "LEFT JOIN"], answer: "INNER JOIN" },
            { q: "What is the function of a database INDEX?", options: ["Accelerate data retrieval queries", "Encrypt user passwords", "Auto-format output"], answer: "Accelerate data retrieval queries" }
        ],
        "machine learning": [
            { q: "Which technique prevents machine learning model overfitting?", options: ["L1 / L2 Regularization", "Increasing model complexity", "Removing validation sets"], answer: "L1 / L2 Regularization" },
            { q: "Supervised machine learning algorithms require what type of training data?", options: ["Labeled dataset", "Unlabeled dataset", "Compressed binary stream"], answer: "Labeled dataset" },
            { q: "Which metric is best suited for imbalanced classification evaluation?", options: ["F1-Score / ROC-AUC", "Mean Squared Error", "R-Squared"], answer: "F1-Score / ROC-AUC" }
        ],
        "javascript": [
            { q: "What does `typeof NaN` evaluate to in JavaScript?", options: ["'number'", "'nan'", "'undefined'"], answer: "'number'" },
            { q: "Which method converts a JSON string into a JS Object?", options: ["JSON.parse()", "JSON.stringify()", "Object.fromJSON()"], answer: "JSON.parse()" }
        ],
        "data analysis": [
            { q: "Which Python library is primarily used for structured DataFrames?", options: ["Pandas", "Requests", "Flask"], answer: "Pandas" },
            { q: "Which measure quantifies spread relative to the mean of a dataset?", options: ["Standard Deviation", "Median", "Mode"], answer: "Standard Deviation" }
        ],
        "general": [
            { q: "What key elements make a resume project bullet point ATS-friendly?", options: ["Action verbs, measurable impact, and relevant keywords", "Elaborate graphic tables", "Unstructured narrative text"], answer: "Action verbs, measurable impact, and relevant keywords" },
            { q: "Why should skills listed on your profile match target job keywords?", options: ["To pass ATS filters and improve candidate ranking", "To increase file download speed", "To bypass technical interview rounds"], answer: "To pass ATS filters and improve candidate ranking" }
        ]
    };

    let selectedQuestions = [];
    const lowerSkills = extractedSkills.map(s => s.toLowerCase());

    for (const [key, questions] of Object.entries(skillBank)) {
        if (key === 'general') continue;
        if (lowerSkills.some(s => s.includes(key))) {
            selectedQuestions.push(...questions);
        }
    }

    if (selectedQuestions.length < 4) {
        selectedQuestions.push(...skillBank.general);
    }
    if (selectedQuestions.length < 4) {
        selectedQuestions.push(...skillBank.python);
    }

    return selectedQuestions.sort(() => 0.5 - Math.random()).slice(0, 6);
}

// Pure JS Fallback Analyzer (for Vercel Serverless where Python is unavailable)
function jsAnalyzeProfile(payload) {
    const ROLES = [
        {
            role: "Data Analyst",
            keywords: ["sql", "excel", "python", "statistics", "dashboard", "power bi", "tableau", "data cleaning", "reporting"],
            salary: [{level:"Entry",salary_lpa:4},{level:"1-2 yrs",salary_lpa:7},{level:"3-4 yrs",salary_lpa:9},{level:"5-6 yrs",salary_lpa:12},{level:"Senior",salary_lpa:14}],
            companies: { TCS: 28, Accenture: 24, Deloitte: 20, Amazon: 16, Flipkart: 12 }
        },
        {
            role: "AI Engineer",
            keywords: ["python", "machine learning", "deep learning", "nlp", "pytorch", "tensorflow", "mlops", "vector database"],
            salary: [{level:"Entry",salary_lpa:8},{level:"1-2 yrs",salary_lpa:12},{level:"3-4 yrs",salary_lpa:16},{level:"5-6 yrs",salary_lpa:22},{level:"Senior",salary_lpa:28}],
            companies: { Google: 29, Microsoft: 25, NVIDIA: 20, Infosys: 15, Zoho: 11 }
        },
        {
            role: "Python Developer",
            keywords: ["python", "django", "flask", "api", "mongodb", "testing", "backend", "cloud", "docker"],
            salary: [{level:"Entry",salary_lpa:5},{level:"1-2 yrs",salary_lpa:8},{level:"3-4 yrs",salary_lpa:11},{level:"5-6 yrs",salary_lpa:15},{level:"Senior",salary_lpa:18}],
            companies: { Wipro: 25, Freshworks: 23, Razorpay: 22, Paytm: 17, Cognizant: 13 }
        }
    ];

    const profileText = `${payload.education || ''} ${payload.skills || ''} ${payload.interest || ''} ${payload.resumeText || ''}`.toLowerCase();
    
    let bestRole = ROLES[0];
    let maxMatches = -1;
    ROLES.forEach(r => {
        const matches = r.keywords.filter(k => profileText.includes(k)).length;
        if (matches > maxMatches) {
            maxMatches = matches;
            bestRole = r;
        }
    });

    const skillsArr = (payload.skills || '').split(',').map(s => s.trim().toLowerCase());
    const matchedCount = bestRole.keywords.filter(k => skillsArr.some(s => s.includes(k))).length;
    const atsScore = Math.max(40, Math.min(96, 45 + (payload.education ? 10 : 0) + (payload.location ? 8 : 0) + (matchedCount * 6)));
    const roleFit = Math.min(98, Math.round(atsScore * 0.7 + maxMatches * 5));
    const skillGaps = bestRole.keywords.filter(k => !profileText.includes(k)).slice(0, 5);

    return {
        ok: true,
        recommended_role: bestRole.role,
        ats_score: atsScore,
        role_fit: roleFit,
        salary_chart: bestRole.salary,
        company_hiring_share: bestRole.companies,
        tips: [
            "Use a simple one-column resume format for ATS systems.",
            "Add role keywords in skills, projects, and experience sections.",
            "Show measurable project impact wherever possible."
        ],
        skill_gaps: skillGaps,
        model: "Vercel Serverless Engine"
    };
}

function runPythonAnalysis(payload) {
    if (isVercel) {
        return Promise.resolve(jsAnalyzeProfile(payload));
    }

    return new Promise((resolve) => {
        const scriptPath = path.join(__dirname, 'backend', 'python', 'analyze.py');
        const pyProcess = spawn('python3', [scriptPath]);
        
        let output = '';
        let errorOutput = '';
        
        pyProcess.stdout.on('data', (data) => { output += data.toString(); });
        pyProcess.stderr.on('data', (data) => { errorOutput += data.toString(); });
        
        pyProcess.on('close', (code) => {
            if (code !== 0) {
                return resolve(jsAnalyzeProfile(payload));
            }
            try {
                const parsed = JSON.parse(output);
                resolve(parsed);
            } catch (e) {
                resolve(jsAnalyzeProfile(payload));
            }
        });

        pyProcess.on('error', () => {
            resolve(jsAnalyzeProfile(payload));
        });
        
        pyProcess.stdin.write(JSON.stringify(payload));
        pyProcess.stdin.end();
    });
}

// Upload Endpoint for Resume File
app.post('/api/upload-resume', upload.single('resume'), async (req, res) => {
    try {
        let resumeText = "";
        if (req.file) {
            resumeText = await extractTextFromFile(req.file.path, req.file.mimetype, req.file.originalname);
        }

        const profileData = req.body || {};
        profileData.resumeText = resumeText;

        const extractedSkills = extractSkillsFromText(resumeText, profileData.skills || "");
        profileData.extractedSkills = extractedSkills;

        const pyResult = await runPythonAnalysis(profileData);
        const tailoredQuestions = generateTailoredQuestions(extractedSkills, pyResult.recommended_role);

        res.json({
            ok: true,
            resumeText: resumeText.substring(0, 1500),
            extractedSkills,
            questions: tailoredQuestions,
            ...pyResult
        });
    } catch (err) {
        console.error("Upload error:", err);
        res.status(500).json({ ok: false, error: err.message });
    }
});

app.post('/api', async (req, res) => {
    const { action, payload = {} } = req.body;
    
    try {
        if (action === 'signup' || action === 'login') {
            const record = saveRecord('users', payload);
            return res.json({ ok: true, record, token: 'mock_jwt_token_12345' });
        }
        
        if (action === 'profile') {
            const record = saveRecord('profiles', payload);
            return res.json({ ok: true, record });
        }
        
        if (action === 'report') {
            const record = saveRecord('reports', payload);
            return res.json({ ok: true, record });
        }
        
        if (action === 'payment') {
            const record = saveRecord('payments', { ...payload, status: 'captured' });
            return res.json({ ok: true, record });
        }
        
        if (action === 'jobs') {
            const query = (payload.query || '').toLowerCase();
            const dataset = getDataset();
            const jobs = dataset.jobs.filter(j => 
                !query || Object.values(j).join(' ').toLowerCase().includes(query)
            );
            return res.json({ ok: true, jobs });
        }
        
        if (action === 'courses') {
            const query = (payload.query || '').toLowerCase();
            const dataset = getDataset();
            const courses = dataset.courses.filter(c => 
                !query || (c.target || '').toLowerCase().includes(query) || c.name.toLowerCase().includes(query)
            );
            return res.json({ ok: true, courses });
        }
        
        if (action === 'analyze') {
            const extractedSkills = extractSkillsFromText(payload.resumeText || "", payload.skills || "");
            const pyResult = await runPythonAnalysis(payload);
            const questions = generateTailoredQuestions(extractedSkills, pyResult.recommended_role);
            return res.json({
                ...pyResult,
                extractedSkills,
                questions
            });
        }
        
        return res.status(400).json({ ok: false, error: 'Unknown action' });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// Route for root HTML fallback
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Export app for Vercel Serverless Function
module.exports = app;

if (!isVercel) {
    app.listen(PORT, () => {
        console.log(`Server running directly on Node! Visit http://localhost:${PORT}`);
    });
}
