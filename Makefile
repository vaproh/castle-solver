.PHONY: install build dev typecheck lint format format-check test test-integration gate docker

install:
	npm install

build:
	npm run build

dev:
	npm run dev

typecheck:
	npm run typecheck

lint:
	npm run lint

format:
	npm run format

format-check:
	npm run format:check

test:
	npm test

test-integration:
	npm run test:integration

gate: format-check lint typecheck test build
	node dist/cli.js --help > /dev/null

docker:
	docker build -t castle-solver .
