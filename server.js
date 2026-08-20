const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const multer = require('multer');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');

const app = express();
const PORT = 8080;

app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Configure Multer storage
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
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

// Helper to save data
function saveRecord(collection, payload) {
    const dirPath = path.join(__dirname, 'data');
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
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
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
    return record;
}

// Read sample dataset
function getDataset() {
    try {
        const filePath = path.join(__dirname, 'data', 'sample_dataset.json');
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (e) {
        return { jobs: [], courses: [] };
    }
}

// Extract text from uploaded file buffer/file
async function extractTextFromFile(filePath, mimeType, originalName) {
    try {
        const buffer = fs.readFileSync(filePath);
        const ext = path.extname(originalName || filePath).toLowerCase();
        
        if (ext === '.pdf' || mimeType === 'application/pdf') {
            const data = await pdfParse(buffer);
            return data.text || '';
        } else if (ext === '.docx' || ext === '.doc' || mimeType.includes('word')) {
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
    
    // Also include user input skills explicitly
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

    // Shuffle and pick 6 questions
    return selectedQuestions.sort(() => 0.5 - Math.random()).slice(0, 6);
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

        // Run Python analysis
        const pyResult = await runPythonAnalysis(profileData);

        // Generate dynamic questions based on extracted skills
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

function runPythonAnalysis(payload) {
    return new Promise((resolve, reject) => {
        const scriptPath = path.join(__dirname, 'backend', 'python', 'analyze.py');
        const pyProcess = spawn('python3', [scriptPath]);
        
        let output = '';
        let errorOutput = '';
        
        pyProcess.stdout.on('data', (data) => {
            output += data.toString();
        });
        
        pyProcess.stderr.on('data', (data) => {
            errorOutput += data.toString();
        });
        
        pyProcess.on('close', (code) => {
            if (code !== 0) {
                return resolve({ ok: false, error: errorOutput || 'Python script failed' });
            }
            try {
                const parsed = JSON.parse(output);
                resolve(parsed);
            } catch (e) {
                resolve({ ok: false, error: 'Invalid JSON output from Python' });
            }
        });
        
        pyProcess.stdin.write(JSON.stringify(payload));
        pyProcess.stdin.end();
    });
}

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

app.listen(PORT, () => {
    console.log(`Server running directly on Node! Visit http://localhost:${PORT}`);
});
