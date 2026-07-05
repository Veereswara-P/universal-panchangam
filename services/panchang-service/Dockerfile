# Build context MUST be the project root (not this directory), e.g.:
#   docker build -f services/panchang-service/Dockerfile -t panchang-service .
#
# This is required because core/pata_engine.py reads files from
# <project-root>/Docs/Data at runtime (three directories above this file).

FROM python:3.11-slim

WORKDIR /app

# System deps for psycopg (binary wheel normally covers this, kept minimal on purpose)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libpq5 \
    && rm -rf /var/lib/apt/lists/*

COPY services/panchang-service/requirements.txt services/panchang-service/requirements.txt
RUN pip install --no-cache-dir -r services/panchang-service/requirements.txt

COPY services/panchang-service services/panchang-service
COPY Docs/Data Docs/Data

WORKDIR /app/services/panchang-service

ENV PYTHONUNBUFFERED=1
EXPOSE 8080

# Cloud Run injects $PORT; default to 8080 for local docker run.
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8080}"]
