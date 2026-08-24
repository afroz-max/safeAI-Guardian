# 🛡️ SafeAI Guardian — Production Safety & Emergency Defense Platform

[![Docker](https://img.shields.io/badge/Docker-PostgreSQL_16-blue?logo=docker)](https://www.docker.com/)
[![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?logo=prisma)](https://www.prisma.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-3178C6?logo=typescript)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

**SafeAI Guardian** is an offline-first, agentic personal safety and emergency defense platform. Powered by PostgreSQL, Prisma ORM, WebSockets (Socket.IO), and Google Gemini AI, it provides real-time community guardian coordination, live GPS tracking, camera photo evidence hashing, Bluetooth mesh relay fallbacks, and multi-language AI triage.

---

## 🌟 Key Capabilities & Features

### 1. Dual Emergency Modes (Loud SOS vs. Silent SOS)
- **🚨 I FEEL UNSAFE (Loud SOS):** Triggers immediate high-priority emergency mode, starts continuous real GPS streaming, notifies authorized responders, and activates a high-decibel local audio siren where browser permissions permit.
- **🆘 SILENT SOS:** Activates discreet safety assistance without audio alerts or disruptive red visuals. Locks real GPS, creates an `EmergencyIncident`, alerts trusted contacts over WebSockets/SMS, and displays a subtle status: `"Safety assistance activated."`

### 2. Camera Evidence Capture & Web3 Vault
- **📷 CAPTURE EVIDENCE:** Native mobile camera integration (`<input type="file" accept="image/*" capture="environment">`) and WebRTC camera capture.
- **SHA-256 Hashing:** Automatically computes mathematical fingerprints of captured media and anchors proof on the local Web3 evidence vault without exposing raw personal media on public blockchains.

### 3. Real-Time Phone-to-Phone Notification (Phone A → Phone B)
- **Phone A (Distress Sender):** Presses SOS -> Backend creates PostgreSQL record & dispatches Socket.IO packet.
- **Phone B (Guardian Receiver):** Receives instant sound alert & modal showing sender's real coordinates, timestamp, accuracy, and direct `📍 VIEW LIVE LOCATION` map button.

### 4. Bluetooth Mesh & Offline Queue
- **Web Bluetooth (BLE) Relay:** Transmits minimal zero-PII emergency packets hop-by-hop over Bluetooth when internet connectivity fails.
- **Hardware Capability Guard:** If Web Bluetooth is unsupported on the browser, displays: `"Bluetooth relay is not supported on this device."` and seamlessly defaults to IndexedDB local offline queue sync upon network restoration.

### 5. Multilingual AI Safety Assistant
- **Languages Supported:** English, Hindi (हिंदी), Telugu (తెలుగు), and mixed code-switched queries (e.g. *"Someone nannu follow chestunnaru"*).
- **Gemini API Integration:** Backend routes queries to Gemini AI with strict safety guardrails and graceful local fallback when offline or unconfigured.

---

## 🚀 Quick Start Guide

### Prerequisites
- [Node.js](https://nodejs.org/) v18+
- [Docker Desktop](https://www.docker.com/products/docker-desktop) or Docker Engine

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/your-username/safeai-guardian.git
cd safeai-guardian
npm install
```

### 2. Environment Setup
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

### 3. Start PostgreSQL Database via Docker
Start the PostgreSQL container:
```bash
npm run docker:up
```

### 4. Initialize Database Schema & Seed Data
Push the Prisma schema to PostgreSQL and seed initial verified guardians, safe places, and contacts:
```bash
npx prisma db push
npm run db:seed
```

### 5. Start Full-Stack Server
Run the full-stack server (Node.js backend + Vite SPA):
```bash
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** on your computer, or test on physical phones using your local LAN IP (e.g., `http://192.168.x.x:3000`).

---

## 🛠️ Environment Variables Configuration (.env.example)

| Variable | Description | Default |
| :--- | :--- | :--- |
| `PORT` | Node.js backend port | `3000` |
| `NODE_ENV` | Environment mode | `development` |
| `APP_MODE` | Application data mode (`REAL` or `DEMO`) | `REAL` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://postgres:postgres@localhost:5432/safeai_guardian` |
| `GEMINI_API_KEY` | Optional Google Gemini AI Studio key | `""` |
| `JWT_SECRET` | Secret key for JWT token authorization | `safeai_secret` |

---

## 📊 End-to-End System Architecture

```
                       ┌─────────────────────────┐
                       │  SafeAI Guardian Client │
                       │    (Phone A Sender)     │
                       └────────────┬────────────┘
                                    │
                    (HTTP REST / WebSocket Socket.IO)
                                    │
                                    ▼
                       ┌─────────────────────────┐
                       │   Node.js API Server    │
                       │     (server.ts)         │
                       └─────┬─────────────┬─────┘
                             │             │
              ┌──────────────┴──┐       ┌──┴───────────────┐
              │  Prisma ORM     │       │  Google Gemini   │
              │  (PostgreSQL)   │       │  AI Triage Engine│
              └─────────────────┘       └──────────────────┘
                                    │
                         (Socket.IO Emergency Event)
                                    │
                                    ▼
                       ┌─────────────────────────┐
                       │  Guardian Receiver App  │
                       │   (Phone B Guardian)    │
                       └─────────────────────────┘
```

---

## 💡 Testing & Verification Suite

To verify code stability before pushing to GitHub:

```bash
# 1. Check TypeScript compilation
npx tsc --noEmit

# 2. Build production assets
npm run build

# 3. Test API Health Endpoint
curl http://localhost:3000/api/health
```

---

## 🛡️ License & Privacy Principles

- **Zero Unnecessary PII:** Private location tracks and photos are restricted to authorized responders and trusted contacts.
- **Web3 Integrity:** Media fingerprints use standard SHA-256 hashing.
- Released under the **MIT License**.
# safeAI-Guardian
