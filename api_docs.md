# Career Ladder - API Documentation

## PHP Backend (`/api.php`)

All requests to the PHP backend must be sent as `POST` requests with a JSON body:
```json
{
  "action": "<action_name>",
  "payload": { ... }
}
```

### Endpoints

#### 1. `signup`
- **Description:** Registers a new user.
- **Payload:** `{ "name": "...", "phone": "...", "dob": "..." }`
- **Returns:** `{ "ok": true, "record": { ... } }`

#### 2. `profile`
- **Description:** Saves the user's educational and professional profile.
- **Payload:** `{ "education": "...", "skills": "...", "interest": "...", "location": "...", "salary": "..." }`
- **Returns:** `{ "ok": true, "record": { ... } }`

#### 3. `report`
- **Description:** Saves the results of the user's skill test.
- **Payload:** `{ "fit": 85, "correct": 3, "role": { ... } }`
- **Returns:** `{ "ok": true, "record": { ... } }`

#### 4. `payment`
- **Description:** Records a successful course enrollment payment.
- **Payload:** `{ "user": "...", "course": "...", "provider": "..." }`
- **Returns:** `{ "ok": true, "record": { ..., "status": "captured" } }`

#### 5. `jobs`
- **Description:** Fetches real-time job openings matching a query.
- **Payload:** `{ "query": "AI Engineer" }`
- **Returns:** `{ "ok": true, "jobs": [ { "role": "...", "company": "...", "location": "...", "salary": "..." } ] }`

#### 6. `analyze` (Proxies to Python API)
- **Description:** Sends profile text to the Python ML service for ATS scoring and role matching.
- **Payload:** Complete profile object.
- **Returns:** JSON output from the Python analyzer.

---

## Python ML Service (FastAPI)

The Python service runs internally on port `8000`.

#### `POST /analyze`
- **Description:** Uses scikit-learn TF-IDF to find the best matching job role, calculates an ATS score, and generates salary trend data.
- **Body:** `{ "education": "...", "skills": "...", "interest": "..." }`
- **Returns:**
```json
{
  "ok": true,
  "recommended_role": "AI Engineer",
  "ats_score": 88,
  "role_fit": 92,
  "salary_chart": [ { "level": "Entry", "salary_lpa": 8 }, ... ],
  "company_hiring_share": { "Google": 29, "Microsoft": 25 },
  "tips": [ "..." ],
  "skill_gaps": [ "pytorch", "mlops" ],
  "model": "scikit-learn tf-idf"
}
```
