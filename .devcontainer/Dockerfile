FROM mcr.microsoft.com/devcontainers/javascript-node:22-bookworm

# Install uv for fast, reproducible Python virtual environments
COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /usr/local/bin/

# Install Python 3, SQLite CLI (for inspecting surayt.db), and OpenJDK 17 (keytool/Gradle)
RUN apt-get update && export DEBIAN_FRONTEND=noninteractive \
    && apt-get install -y --no-install-recommends \
        python3 \
        python3-venv \
        sqlite3 \
        openjdk-17-jre-headless \
    && rm -rf /var/lib/apt/lists/*
