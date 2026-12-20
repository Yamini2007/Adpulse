# Windows Setup Guide

## Prerequisites

- **Docker Desktop** (with WSL 2 backend)
- **Java 21** and **Maven 3.9+** (for local backend runs/tests)
- **Python 3.12+** (for local analytics tests and dbt)
- **Node.js 22+** and **npm** (for local frontend builds/tests)

## Option 1: Run Everything with Docker Compose

1. Open PowerShell in the project root:
   ```powershell
   copy .env.example .env
   ```
2. Edit `.env` and set:
   - `POSTGRES_PASSWORD`: letters and digits only (e.g. `adpulsepass2026`)
   - `JWT_SECRET`: any random string with at least 32 characters
   - `ANALYTICS_INTERNAL_SECRET`: any random string shared between Java and Python
3. Start all containers:
   ```powershell
   docker compose up --build
   ```
4. Open `http://localhost:4200` in your browser, register a new user, log in, and click **Load sample data**.
5. Swagger UI is at `http://localhost:8080/swagger-ui.html`.

## Option 2: Run Services Locally (Without Docker)

1. **Python analytics service**:
   ```powershell
   cd analytics-service
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   .\.venv\Scripts\uvicorn.exe app:app --reload --port 8000
   ```
2. **Java backend**:
   ```powershell
   cd backend
   $env:DB_PASSWORD="adpulsepass2026"
   $env:JWT_SECRET="AdPulse_Dev_Secret_2026_Secure_Key_123456789"
   mvn spring-boot:run
   ```
3. **Angular frontend**:
   ```powershell
   cd frontend
   npm ci
   npm start
   ```
