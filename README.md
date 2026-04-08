# The Handoff — Token Exchange (RFC 8693) Demo

An interactive, educational demo showing how OAuth 2.0 Token Exchange works with Gravitee Access Management.

## Prerequisites

- **Node.js** 18+
- **Gravitee Access Management** with Token Exchange enabled
- Two OAuth clients configured in Gravitee AM:
  1. **User Client** — Authorization Code grant enabled, with redirect URI `http://localhost:3000/callback`
  2. **Agent Client** — Token Exchange grant type enabled (`urn:ietf:params:oauth:grant-type:token-exchange`)

## Quick Start

```bash
node server.js
```

Open `http://localhost:3000` and click the ⚙ gear icon to configure your AM URL and client credentials.

## The Story (3 Acts)

| Act | What happens |
|-----|-------------|
| **1 — "Who are you?"** | You log in via Authorization Code flow. Your access token appears as a visual badge. |
| **2 — "The Naive Handoff"** | You hand your raw token to the Agent. Red flags! The agent is _impersonating_ you — no `act` claim. |
| **3 — "The Proper Handoff"** | The Agent calls the Token Exchange endpoint. The token flies up to AM and a new token with an `act` claim flies back. |

## Gravitee AM Setup

1. Create a **User Application** (type: Web) with Authorization Code grant, redirect URI `http://localhost:3000/callback`
2. Create an **Agent Application** (type: Service/Backend) with Token Exchange grant type enabled
3. Both applications should use the same security domain
