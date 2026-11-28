# syntax=docker/dockerfile:1

FROM python:3.11-slim-bookworm AS base
COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /usr/local/bin/
WORKDIR /app

COPY requirements.txt pyproject.toml ./
RUN uv venv .venv && uv pip install --python .venv/bin/python -r requirements.txt

FROM base AS test
COPY . .
CMD [".venv/bin/python", "-m", "pytest", "-v"]

FROM base AS scraper
RUN .venv/bin/playwright install --with-deps chromium
COPY . .
CMD [".venv/bin/python", "processors/db_builder.py"]
