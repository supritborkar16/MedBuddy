# Hosted API: docker build -t medbuddy-api backend ; run with DATABASE_URL and MEDBUDDY_API_TOKEN set.
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}
