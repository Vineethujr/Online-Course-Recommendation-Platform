# SkillPulse LMS

SkillPulse is a full-stack learning management system with personalized course recommendations, typo-tolerant search, quizzes, learning progress, certificates, and analytics.

## Features

- Course discovery, search, filters, and course details
- Student, instructor, and admin experiences
- Hybrid recommendations combining collaborative co-occurrence, TF-IDF content similarity, skill-gap matching, and popularity fallback
- Enrollment, learning progress, quizzes, ratings, wishlists, and interaction tracking
- Analytics dashboards and funnel insights
- Local JSON storage for development without infrastructure, or PostgreSQL with Redis and Meilisearch
- Docker Compose configuration for running the services together

## Screenshots

| Home and recommendations | Course catalog |
| --- | --- |
| ![Home overview](./Screenshot/01_Overview.png) | ![Course catalog](./Screenshot/02_Catalog.png) |

| Sign in | Course overview |
| --- | --- |
| ![Sign in](./Screenshot/03_Sign_in.png) | ![Course overview](./Screenshot/04_Course_Overview.png) |

| Student learning | Instructor and admin analytics |
| --- | --- |
| ![Student learning](./Screenshot/05_Student_Learning.png) | ![Analytics dashboard](./Screenshot/06_Instructor&Admin_Analysis_Page.png) |

## Technology

- **Web:** Next.js 14, React 18, TypeScript, Tailwind CSS
- **API:** NestJS 10, TypeScript, Prisma
- **Database and infrastructure:** PostgreSQL 16, Redis 7, Meilisearch
- **Recommender:** Python, FastAPI, pandas, NumPy, scikit-learn
- **Testing:** Jest, pytest, Playwright
- **Containers:** Docker and Docker Compose

## Project structure

```text
.
├── apps/
│   ├── api/                 # NestJS API, Prisma schema and seed, API tests
│   │   ├── prisma/
│   │   └── src/             # Auth, courses, search, progress, analytics, and more
│   ├── reco/                # FastAPI recommendation service and pytest tests
│   └── web/                 # Next.js app, UI components, and browser tests
│       ├── app/
│       ├── components/
│       ├── lib/
│       └── tests/
├── infra/
│   ├── docker-compose.yml   # Local multi-service stack
│   └── seed/                # Sample seed data
├── scripts/                 # Local development startup scripts
├── Screenshot/              # README product screenshots
├── .env.example             # Example local environment configuration
├── package.json             # npm workspaces and root scripts
└── package-lock.json        # Reproducible npm dependency lockfile
```

## Prerequisites

For local development, install:

- Node.js 20 or newer and npm
- Python 3.10 or newer
- `uv` (recommended for creating the Python environment)

Docker Desktop is optional and is only needed for the full infrastructure setup.

## Quick start: local development

The local startup script runs the recommender, API, and web app. The API defaults to local JSON storage in this mode, so PostgreSQL, Redis, and Meilisearch are not required.

1. Clone the repository and install JavaScript dependencies:

   ```powershell
   git clone https://github.com/Vineethujr/Online-Course-Recommendation-Platform.git
   cd Online-Course-Recommendation-Platform
   npm install
   npm --workspace=apps/api run prisma:generate
   ```

2. Create and install the recommender's Python environment:

   ```powershell
   uv venv apps/reco/.venv
   uv pip install --python apps/reco/.venv/Scripts/python.exe -r apps/reco/requirements.txt
   ```

   If `uv` is unavailable, create a Python virtual environment with `python -m venv apps/reco/.venv`, then install the requirements using `apps/reco/.venv/Scripts/python.exe -m pip install -r apps/reco/requirements.txt`.

3. Start all three development services:

   ```powershell
   npm run dev
   ```

4. Open the web app at [http://localhost:3000](http://localhost:3000).

The API is available at `http://localhost:3001` and the recommender at `http://localhost:8000`. Press **Ctrl+C** to stop the services. On Windows, an alternative startup script is available at `scripts/start-local.ps1`.

### Environment configuration

The local development launcher enables `USE_LOCAL_DB=true` by default. To configure database-backed or customized runs, copy `.env.example` to `.env` in the repository root and adjust the values for your environment. Do not commit `.env` or put real credentials in source control. The example file contains development placeholders only.

Important settings include:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `USE_LOCAL_DB` | Use local JSON storage instead of PostgreSQL |
| `JWT_SECRET` | Secret used to sign authentication tokens; replace the example value outside local development |
| `REDIS_URL` | Redis connection string |
| `MEILI_HOST`, `MEILI_API_KEY` | Meilisearch connection settings |
| `API_PORT` | API listening port |
| `RECO_URL` | Recommender service URL used by the API |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_RECO_URL` | Service URLs used by the browser app |

## Docker Compose

With Docker Desktop running, start the full stack from the repository root:

```powershell
docker compose -f infra/docker-compose.yml up --build
```

Services are exposed at:

| Service | URL |
| --- | --- |
| Web app | [http://localhost:3000](http://localhost:3000) |
| LMS API | [http://localhost:3001](http://localhost:3001) |
| Recommender | [http://localhost:8000](http://localhost:8000) |
| Meilisearch | [http://localhost:7700](http://localhost:7700) |

Stop the stack with `Ctrl+C`, or run `docker compose -f infra/docker-compose.yml down`. Use `docker compose ... down -v` only if you also intend to remove the persisted database and search data.

To seed the PostgreSQL database when the stack is running:

```powershell
npm --workspace=apps/api run seed
```

## Demo accounts

These sample accounts are for local demonstration only:

| Role | Email | Password |
| --- | --- | --- |
| Student | `student@lms.dev` | `Student123!` |
| Instructor | `instructor@lms.dev` | `Instructor123!` |
| Admin | `admin@lms.dev` | `Admin123!` |

The sign-in screen also provides a demo student sign-in option. Do not reuse these credentials in a deployed environment.

## Tests

Run API unit tests:

```powershell
npm --workspace=apps/api test
```

Run recommender tests after installing its Python dependencies:

```powershell
apps\reco\.venv\Scripts\python.exe -m pytest apps\reco\test_reco.py
```

Run browser tests after starting the required services and installing the Playwright browser if needed:

```powershell
cd apps\web
npx playwright install
npx playwright test
```

## Contributing

1. Create a branch for your change.
2. Keep credentials, `.env` files, local databases, dependency folders, and build/test output out of commits.
3. Run the tests relevant to your change.
4. Open a pull request with a concise description and test results.

## License

No license is currently specified. Unless a license is added, standard copyright applies and reuse or redistribution is not automatically granted.
