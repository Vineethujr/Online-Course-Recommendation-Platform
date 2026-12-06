# SkillPulse LMS — Online Learning & Course Recommendation Platform

Full-stack Learning Management System (LMS) powered by a hybrid AI recommender microservice (collaborative co-occurrence + TF-IDF content similarity + skill-gap matching), typo-tolerant search, interaction tracking, quizzes, certificates, and funnel analytics.

---

## Screenshots

### 1. Home Feed & Hybrid Recommendations
![Home Overview & Recommendations](./Screenshot/01_Overview.png)

### 2. Course Catalog (Search & Filters)
![Course Catalog](./Screenshot/02_Catalog.png)

### 3. Sign In & Quick Demo Accounts
![Sign In](./Screenshot/03_Sign_in.png)

### 4. Course Overview, Syllabus & Similar Courses
![Course Overview](./Screenshot/04_Course_Overview.png)

### 5. Student Learning, Progress & Certificates
![Student Learning](./Screenshot/05_Student_Learning.png)

### 6. Instructor & Admin Analytics Studio
![Instructor & Admin Analytics](./Screenshot/06_Instructor&Admin_Analysis_Page.png)

---

## Architecture

- **`apps/web`** — Next.js (App Router) + Tailwind CSS frontend (`http://localhost:3000`).
- **`apps/api`** — NestJS + Prisma (PostgreSQL) + Meilisearch + Redis + `@nestjs/schedule` nightly batch jobs (`http://localhost:3001`). Includes `USE_LOCAL_DB=true` local JSON fallback mode so it runs without Docker/PostgreSQL.
- **`apps/reco`** — Python FastAPI hybrid recommender (`http://localhost:8000`) using `scikit-learn` TF-IDF cosine similarity, weighted item-item co-occurrence, cold-start popularity fallback, and skill-gap coverage ranking (`/recommend/user`, `/recommend/similar`, `/recommend/skillgap`, `/_load`).
- **`infra`** — `docker-compose.yml` (`postgres:16`, `redis:7`, `meilisearch`, `api`, `reco`, `web`) and `seed/seed-data.json`.

---

## How to Start the Project

### Option 1: One-Command Local Startup (Recommended on Windows)

#### Step 1 — First-time setup (only needed once)
From the project root:
```powershell
cd "c:\Users\Lenovo\Desktop\Online  Course Recommendation Platform"
npm install
npm --workspace=apps/api run prisma:generate
```
*(If `apps\reco\.venv` is not created yet, set up the Python environment once:)*
```powershell
cd apps\reco
uv venv .venv
uv pip install --python .venv\Scripts\python.exe -r requirements.txt
cd ..\..
```

#### Step 2 — Start all 3 services in one command
From the project root:
```powershell
npm run dev
```
This launches:
- **FastAPI Recommender** on `http://localhost:8000` (`[RECO]`)
- **NestJS LMS API** on `http://localhost:3001` (`[API ]`, with `USE_LOCAL_DB=true`)
- **Next.js Web UI** on `http://localhost:3000` (`[WEB ]`)

Open **http://localhost:3000** in your browser. Press **`Ctrl+C`** in the terminal to stop all services.

*(Alternative: open 3 separate PowerShell windows with `powershell -ExecutionPolicy Bypass -File .\scripts\start-local.ps1`.)*

---

### Option 2: Docker Compose (Full PostgreSQL + Redis + Meilisearch)

If you have Docker Desktop running:

```powershell
docker compose -f infra/docker-compose.yml up --build
```

- **Web UI:** `http://localhost:3000`
- **LMS API:** `http://localhost:3001`
- **Recommender API:** `http://localhost:8000`
- **Meilisearch:** `http://localhost:7700`

*(To seed PostgreSQL manually: `npm --workspace=apps/api run seed`)*

---

## Demo Accounts

- **Student:** `student@lms.dev` / `Student123!` *(or click **Demo Student Sign-In** on the home page)*
- **Instructor:** `instructor@lms.dev` / `Instructor123!`
- **Admin:** `admin@lms.dev` / `Admin123!`

---

## Running Tests

- **API Unit Tests (Jest):**
  ```powershell
  npm --workspace=apps/api test
  ```
- **Recommender Tests (Pytest):**
  ```powershell
  .\apps\reco\.venv\Scripts\python.exe -m pytest apps\reco\test_reco.py
  ```
- **E2E Tests (Playwright):** with all 3 services running:
  ```powershell
  cd apps\web
  npx playwright test
  ```
