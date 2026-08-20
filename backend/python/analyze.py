import os
import json
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

try:
    import pandas as pd
    HAS_PANDAS = True
except ImportError:
    HAS_PANDAS = False

try:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity
    HAS_SKLEARN = True
except ImportError:
    HAS_SKLEARN = False

app = FastAPI(title="Career Ladder AI Service")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ROLES = [
    {
        "role": "Data Analyst",
        "keywords": "sql excel python statistics dashboard power bi tableau data cleaning reporting",
        "salary": [4, 7, 9, 12, 14],
        "companies": {"TCS": 28, "Accenture": 24, "Deloitte": 20, "Amazon": 16, "Flipkart": 12},
    },
    {
        "role": "AI Engineer",
        "keywords": "python machine learning deep learning nlp pytorch tensorflow mlops vector database",
        "salary": [8, 12, 16, 22, 28],
        "companies": {"Google": 29, "Microsoft": 25, "NVIDIA": 20, "Infosys": 15, "Zoho": 11},
    },
    {
        "role": "Python Developer",
        "keywords": "python django flask api mongodb testing backend cloud docker",
        "salary": [5, 8, 11, 15, 18],
        "companies": {"Wipro": 25, "Freshworks": 23, "Razorpay": 22, "Paytm": 17, "Cognizant": 13},
    },
]

def fallback_similarity(profile_text, role_keywords):
    profile_words = set(profile_text.lower().replace(",", " ").split())
    role_words = set(role_keywords.lower().split())
    if not role_words:
        return 0
    return len(profile_words & role_words) / len(role_words)

def choose_role(profile):
    profile_text = " ".join(str(profile.get(key, "")) for key in ["education", "skills", "interest"])
    if HAS_SKLEARN and os.getenv("CAREER_LADDER_USE_SKLEARN", "1") == "1":
        try:
            documents = [profile_text] + [role["keywords"] for role in ROLES]
            vectors = TfidfVectorizer().fit_transform(documents)
            scores = cosine_similarity(vectors[0:1], vectors[1:]).flatten()
            index = int(scores.argmax())
            return ROLES[index], float(scores[index]), "scikit-learn tf-idf"
        except Exception:
            pass

    scored = [(role, fallback_similarity(profile_text, role["keywords"])) for role in ROLES]
    role, score = max(scored, key=lambda item: item[1])
    return role, score, "keyword fallback"

def ats_score(profile, role):
    skills = [skill.strip().lower() for skill in str(profile.get("skills", "")).split(",") if skill.strip()]
    role_words = role["keywords"].split()
    matches = sum(1 for word in role_words if word in " ".join(skills))
    base = 45
    if profile.get("education"):
        base += 10
    if profile.get("location"):
        base += 8
    if profile.get("salary"):
        base += 6
    base += min(28, matches * 5)
    return max(35, min(97, base))

def make_salary_chart(role):
    years = ["Entry", "1-2 yrs", "3-4 yrs", "5-6 yrs", "Senior"]
    if HAS_PANDAS and os.getenv("CAREER_LADDER_USE_PANDAS", "1") == "1":
        try:
            frame = pd.DataFrame({"level": years, "salary_lpa": role["salary"]})
            return frame.to_dict(orient="records")
        except Exception:
            pass
    return [{"level": level, "salary_lpa": salary} for level, salary in zip(years, role["salary"])]

@app.post("/analyze")
async def analyze_profile(request: Request):
    try:
        profile = await request.json()
    except Exception:
        profile = {}
        
    role, similarity, model_name = choose_role(profile)
    score = ats_score(profile, role)
    role_fit = min(98, round(score * 0.65 + similarity * 35))
    gaps = [
        word for word in role["keywords"].split()
        if word not in str(profile.get("skills", "")).lower()
    ][:5]

    return {
        "ok": True,
        "recommended_role": role["role"],
        "ats_score": score,
        "role_fit": role_fit,
        "salary_chart": make_salary_chart(role),
        "company_hiring_share": role["companies"],
        "tips": [
            "Use a simple one-column resume format for ATS systems.",
            "Add role keywords in skills, projects, and experience sections.",
            "Show measurable project impact wherever possible.",
        ],
        "skill_gaps": gaps,
        "model": model_name,
    }

if __name__ == "__main__":
    import sys
    if len(sys.argv) > 1 and sys.argv[1] == "serve":
        uvicorn.run("analyze:app", host="0.0.0.0", port=8000, reload=True)
    else:
        try:
            raw = sys.stdin.read()
            profile = json.loads(raw or "{}")
            role, similarity, model_name = choose_role(profile)
            score = ats_score(profile, role)
            role_fit = min(98, round(score * 0.65 + similarity * 35))
            gaps = [word for word in role["keywords"].split() if word not in str(profile.get("skills", "")).lower()][:5]
            response = {
                "ok": True,
                "recommended_role": role["role"],
                "ats_score": score,
                "role_fit": role_fit,
                "salary_chart": make_salary_chart(role),
                "company_hiring_share": role["companies"],
                "tips": ["Use a simple one-column resume format for ATS systems.", "Add role keywords in skills, projects, and experience sections.", "Show measurable project impact wherever possible."],
                "skill_gaps": gaps,
                "model": model_name,
            }
            print(json.dumps(response))
        except Exception as e:
            print(json.dumps({"ok": False, "error": str(e)}))
