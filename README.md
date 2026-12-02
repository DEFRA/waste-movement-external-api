# Waste Movement External API

External-facing REST API service for recording and managing waste movement receipts. This service allows carriers, receivers, and other authorised parties to create and update waste movement records as part of DEFRA's waste tracking system.

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
- [Authentication](#authentication)
- [API Endpoints](#api-endpoints)
- [Development](#development)
  - [Running Tests](#running-tests)
  - [Code Quality](#code-quality)
  - [MongoDB Locks](#mongodb-locks)
  - [Proxy Configuration](#proxy-configuration)
- [Environments](#environments)
- [Docker](#docker)
- [CI/CD](#cicd)
- [Additional Resources](#additional-resources)
- [Updating Dependencies](#updating-dependencies)
- [Licence](#licence)

## Overview

The Waste Movement External API provides endpoints for:

- **Creating waste movement receipts** when waste is received by a facility
- **Updating existing movements** with waste tracking IDs
- **Accessing reference data** (EWC codes, disposal/recovery codes, hazardous property codes, container types, POP names)

This service integrates with DEFRA's waste tracking infrastructure to generate unique tracking IDs and persist movement data.

## Key Features

- JWT-based authentication via AWS Cognito
- Comprehensive request validation using Joi schemas
- Swagger 2.0 spec of the receipt movement routes in [`src/schemas/openapi.json`](src/schemas/openapi.json)
- MongoDB-backed persistence with distributed locking
- Full test coverage with Jest

## Technology Stack

- **Runtime**: Node.js
- **Framework**: Hapi.js
- **Database**: MongoDB
- **Authentication**: JWT with AWS Cognito
- **Validation**: Joi
- **Testing**: Jest
- **Logging**: Pino with ECS format
- **API Docs**: Swagger 2.0 (hand-maintained `openapi.json`)

## Prerequisites

- Node.js (see .nvmrc for required version, use [nvm](https://github.com/creationix/nvm) for version management)
- npm
- Docker and Docker Compose (for local development)

## Getting Started

### 1. Clone and Install

```bash
cd waste-movement-external-api
nvm use
npm install
```

### 2. Local Development with Docker Compose

Start the full local environment (includes LocalStack and MongoDB):

```bash
docker compose up --build -d
```

The stack is defined once in digital-waste-tracking-uat ([shared-compose/](https://github.com/DEFRA/digital-waste-tracking-uat/tree/main/shared-compose)) and shared with the other service repos. `compose.yml` includes it and `compose.override-shared.yml` builds this API from your checkout. Its credentials are made-up local-only values, so no `.env` is needed; see `.env.example` for the optional overrides.

The API will be available at `http://localhost:3001`

### 3. Development Without Docker

Run the service directly with watch mode:

```bash
npm run dev
```

Note: You'll need to configure MongoDB and other dependencies manually.

### 4. Verify Setup

Check the health endpoint:

```bash
curl http://localhost:3001/health
```

## Authentication

### JWT Authentication (Production)

The API uses JWT tokens issued by AWS Cognito. To access authenticated endpoints:

1. **Obtain a token** from AWS Cognito (see [JWT_AUTHENTICATION_TESTING.md](./JWT_AUTHENTICATION_TESTING.md) for details)
2. **Include the token** in the Authorization header:

```bash
curl -X POST http://localhost:3001/movements/receive \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ ... }'
```

### Local Development

JWT authentication is **now required** in local environments as the JWT contains the `client_id`, which necessary for the service to function.

The Docker Compose stack doesn't use the real Cognito user pool. A local Cognito user pool, emulated by [Floci](https://floci.io) and created by [shared-compose/floci/start.d/create-cognito-user-pool.sh](https://github.com/DEFRA/digital-waste-tracking-uat/blob/main/shared-compose/floci/start.d/create-cognito-user-pool.sh) in digital-waste-tracking-uat, issues tokens for the seeded test clients, and the API container trusts only those tokens:

```bash
TOKEN=$(curl -s -X POST http://localhost:3006/cognito-idp/oauth2/token \
  -u '1234567890abcdef1234567890:local' \
  -d grant_type=client_credentials | jq -r .access_token)

curl http://localhost:3001/auth/test -H "Authorization: Bearer $TOKEN"
```

To run the UAT pack against the stack, set `COGNITO_OAUTH_BASE_URL=http://localhost:3006/cognito-idp`, with `COGNITO_CLIENT_ID` set to one of the client ids in that script and `COGNITO_CLIENT_SECRET=local`.

For detailed JWT authentication testing instructions, see [JWT_AUTHENTICATION_TESTING.md](./JWT_AUTHENTICATION_TESTING.md).

### Calls to dwt-client-sync

The API looks up each client's name in dwt-client-sync. It calls with basic auth, or with a CDP STS token when `DWT_CLIENT_SYNC_STS_AUDIENCE` is set (to `dwt-client-sync`). Each environment sets it in cdp-app-config, once dwt-client-sync there accepts STS tokens from `waste-movement-external-api`. Locally, the shared compose's STS stub (`aws-sts-stub`) issues the tokens.

## API Endpoints

The API provides endpoints for:

- **Movement Operations**: Create and update waste movement receipts (requires authentication)
- **Reference Data**: Retrieve EWC codes, disposal/recovery codes, hazardous property codes, container types, and POP names
- **Utilities**: Health checks and authentication testing

The receipt movement and production approval test routes are described by
[`src/schemas/openapi.json`](src/schemas/openapi.json): a Swagger 2.0 snapshot of what
`hapi-swagger` served before it was removed. Nothing generates it any more, so a change to one
of those routes' Joi schemas or responses needs a matching hand edit there.
`src/schemas/openapi.test.js` catches the request side drifting: it compares the spec with each
route's Joi `describe()` (routes, parameters, property names, types, unconditional `required`,
enums and array limits) and names every field path that differs. The request bodies come from
`@defra/waste-movement-utils`, so bumping it can fail this test with no local schema change.
Patterns, descriptions, examples and responses aren't checked. The reference data routes were
never in the spec.

The public developer documentation for integrators is maintained separately, in
[`DEFRA/waste-tracking-service`](https://github.com/DEFRA/waste-tracking-service).

## Development

### Running Tests

Run unit tests:

```bash
npm test
```

Run integration tests (requires Docker Compose):

```bash
docker compose up -d
npm run test:integration
```

### Code Quality

This project follows DEFRA code standards. Before committing:

- Code is automatically formatted with Prettier
- ESLint checks are run via Husky pre-commit hooks
- PRs must pass all tests and linting checks

To manually run code quality checks:

```bash
npm run lint           # Run ESLint
npm run format:check   # Check code formatting
```

To fix issues automatically:

```bash
npm run lint:fix       # Auto-fix linting issues
npm run format         # Format code with Prettier
```

### MongoDB Locks

For distributed write operations, use MongoDB locks via `server.locker`:

```javascript
async function doStuff(server) {
  await using lock = await server.locker.lock('unique-resource-name')

  if (!lock) {
    // Lock unavailable
    return
  }

  // do stuff
  // lock automatically released
}
```

Helper methods available in `src/common/helpers/mongo-lock.js`.

### Proxy Configuration

The service uses a forward proxy (configured via `GLOBAL_AGENT`). HTTP clients using `undici`, `@hapi/wreck`, or `axios` automatically use the proxy.

For custom HTTP clients:

```javascript
import { ProxyAgent } from 'undici'

await fetch(url, {
  dispatcher: new ProxyAgent({
    uri: proxyUrl,
    keepAliveTimeout: 10,
    keepAliveMaxTimeout: 10
  })
})
```

## Environments

The service supports multiple environments:

- `local` - Local development (auth disabled)
- `dev` - Development environment
- `test` - Testing environment
- `perf-test` - Performance testing
- `ext-test` - External testing
- `prod` - Production

Configuration is managed via Convict in `src/config.js`.

## Docker

### Build Development Image

```bash
docker build --target development --tag waste-movement-external-api:dev .
```

### Build Production Image

```bash
docker build --tag waste-movement-external-api:latest .
```

### Docker Compose

Local environment includes LocalStack (AWS services) and MongoDB:

```bash
docker compose up --build -d
docker compose down
```

## CI/CD

GitHub Actions workflows automate:

- **Pull Request Checks**: Formatting, linting, tests, Docker build, SonarCloud scan
- **Publishing**: Automatic builds and deployments to AWS ECR on merge to main
- **Hotfix Deployments**: Expedited deployment workflow for urgent fixes

SonarCloud integration provides code quality and test coverage analysis.

## Additional Resources

- [JWT Authentication Testing Guide](./JWT_AUTHENTICATION_TESTING.md)
- [API spec (Swagger 2.0)](src/schemas/openapi.json)
- [SonarCloud Project](https://sonarcloud.io/project/overview?id=DEFRA_waste-movement-external-api)

## Updating Dependencies

Use [npm-check-updates](https://github.com/raineorshine/npm-check-updates):

```bash
ncu --interactive --format group
```

## Licence

THIS INFORMATION IS LICENSED UNDER THE CONDITIONS OF THE OPEN GOVERNMENT LICENCE found at:

<http://www.nationalarchives.gov.uk/doc/open-government-licence/version/3>

The following attribution statement MUST be cited in your products and applications when using this information.

> Contains public sector information licensed under the Open Government licence v3

### About the licence

The Open Government Licence (OGL) was developed by the Controller of Her Majesty's Stationery Office (HMSO) to enable information providers in the public sector to license the use and re-use of their information under a common open licence.

It is designed to encourage use and re-use of information freely and flexibly, with only a few conditions.
