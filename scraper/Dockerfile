# syntax=docker/dockerfile:1

FROM python:3.11-slim-bookworm AS base
COPY --from=ghcr.io/astral-sh/uv:0.6.14 /uv /uvx /usr/local/bin/
RUN useradd --create-home --shell /bin/bash appuser
WORKDIR /app

COPY requirements.txt pyproject.toml ./
RUN uv venv .venv && uv pip install --python .venv/bin/python -r requirements.txt

FROM base AS test
COPY --chown=appuser:appuser . .
RUN chown -R appuser:appuser /app/.venv
USER appuser
CMD [".venv/bin/python", "-m", "pytest", "-v"]

FROM base AS scraper
RUN .venv/bin/playwright install --with-deps chromium
COPY --chown=appuser:appuser . .
RUN chown -R appuser:appuser /app/.venv
USER appuser
CMD [".venv/bin/python", "processors/db_builder.py"]
