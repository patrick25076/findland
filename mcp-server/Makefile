.PHONY: check lint fmt types test evals smoke dev dev-fixture preview up down logs tunnel

check: lint types test  ## ruff, ruff format --check, mypy, pytest

lint:
	uv run ruff check src tests
	uv run ruff format --check src tests

fmt:
	uv run ruff check --fix src tests
	uv run ruff format src tests

types:
	uv run mypy

test:
	uv run pytest -q

evals:  ## the offline ranking cases
	uv run python -m findland_mcp.evals evals/ranking_cases.json

smoke:  ## reads only, against a running server: make smoke URL=https://<host>
	uv run python -m findland_mcp.smoke $(or $(URL),http://localhost:8080)

dev:  ## local server against the FindLand app's live MCP, reloads on change
	uv run uvicorn --factory findland_mcp.main:app --port 8080 --reload

dev-fixture:  ## local server on the built-in sample businesses, no network
	FINDLAND_FIXTURE=1 uv run uvicorn --factory findland_mcp.main:app --port 8080 --reload

preview:  ## write the card preview to cards-preview.html
	uv run python -m findland_mcp.preview cards-preview.html

up:  ## docker compose: /mcp, /preview, /healthz on http://localhost:8080
	docker compose up -d --build
	@echo "http://localhost:8080/preview"

down:
	docker compose down

logs:
	docker compose logs -f mcp

tunnel:  ## a cloudflared quick tunnel to the compose server (prints the /mcp URL)
	./scripts/tunnel.sh
