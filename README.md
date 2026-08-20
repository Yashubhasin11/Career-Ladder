# Career Ladder

Career Ladder is a PHP + Python prototype for AI job recommendations. It includes signup/login, user profile collection, ATS resume feedback, sample resume generation, skill testing, eligibility reporting, charts, job search, course recommendations, career path planning, course enrollment payment UI, and MongoDB-ready persistence.

## Tech Stack

- Frontend: HTML, CSS, JavaScript in `public/index.php`
- PHP backend: `public/api.php` and `server.php`
- Python analytics: `backend/python/analyze.py`
- Database: MongoDB when the PHP MongoDB extension is installed, JSON fallback in `data/`
- ML/data analysis: scikit-learn and pandas when installed, keyword fallback otherwise

## Run Locally

Install PHP first if it is not available on your machine.

```bash
php -S localhost:8000 -t public
```

Then open:

```text
http://localhost:8000
```

Optional Python dependencies:

```bash
python3 -m pip install -r backend/python/requirements.txt
```

Optional MongoDB environment:

```bash
export MONGODB_URI="mongodb://127.0.0.1:27017"
export MONGODB_DATABASE="career_ladder"
```

## Backend API

POST `public/api.php` with:

```json
{
  "action": "analyze",
  "payload": {
    "education": "B.Tech Computer Science",
    "skills": "Python, SQL, Machine Learning",
    "interest": "AI Engineer",
    "location": "Bengaluru",
    "salary": "12 LPA"
  }
}
```

Supported actions: `signup`, `profile`, `report`, `payment`, `jobs`, `analyze`.

## Notes

The Google sign-up and payment gateway are prototype UI flows. For production, connect OAuth with Google Identity Services and connect Stripe, Razorpay, or another payment provider on the server side.
