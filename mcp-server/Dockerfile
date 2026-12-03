# FindLand MCP server. One process; Railway (or compose) sets PORT.
FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.7.9 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PYTHONUNBUFFERED=1
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY src ./src
RUN uv sync --locked --no-dev && useradd --system --uid 10001 app && mkdir -p /data && chown app /data
USER app
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s CMD python -c "import os,urllib.request;urllib.request.urlopen('http://127.0.0.1:%s/healthz' % os.environ.get('PORT','8080'),timeout=2)"
CMD ["sh", "-c", "exec /app/.venv/bin/uvicorn --factory findland_mcp.main:app --host 0.0.0.0 --port ${PORT:-8080} --no-proxy-headers"]
