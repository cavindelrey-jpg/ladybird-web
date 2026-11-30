# Ladybird Web — Dedicated Web Portal & Application

The official web application and desktop-optimized school portal for **Ladybird Group of Schools**.

> **Motto:** *High Moral Standards, Academic Excellence*

## 🎯 Target Overview
- **Target Type:** Web Application (Desktop-first & Responsive SPA)
- **Primary Domain:** Ladybird Web Portal
- **Corresponding Mobile Target:** [Ladybird App (`ladybird_app`)](https://github.com/cavindelrey-jpg/ladybird_app)
- **Institution Identifier:** `ladybird` (Voucher Prefix: `LB`)
- **Tech Stack:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Supabase JS, Vitest

## 🏛️ Ecosystem Relationship & Architecture
This repository represents the **WEB** development target for Ladybird Group of Schools, paired with the **APP** target (`ladybird_app`).

```
+--------------------------------------------------------------------------+
|                       LADYBIRD GROUP OF SCHOOLS ECOSYSTEM                |
+------------------------------------+-------------------------------------+
|   MOBILE TARGET (Flutter)          |   WEB TARGET (React + Vite)         |
|   Repo: ladybird_app               |   Repo: ladybird-web                |
|   - Mobile-first student app       |   - Desktop-first responsive portal |
|   - Native touch UI & offline sync |   - Administrative dashboards       |
|   - Android APK & iOS build targets|   - Fast browser curriculum reader  |
+------------------------------------+-------------------------------------+
                                     |
               +---------------------+---------------------+
               | SHARED BACKEND INFRASTRUCTURE             |
               | - Database: Supabase PostgreSQL (Shared)  |
               | - Auth: Unified User & Staff Accounts     |
               | - School Code: ladybird (LB)              |
               +-------------------------------------------+
```

## 🎨 Visual Identity & Theming
- **Primary Brand Color:** `#1E6FEB` (Cobalt Blue)
- **Secondary Brand Color:** `#0B1F4D` (Midnight Navy)
- **Accent Color:** `#F4B400` (Warm Amber)
- **Emblem / Logo:** Ladybird Group of Schools Official Insignia

## 🛠️ Getting Started

### Prerequisites
- Node.js >= 20.0.0
- npm >= 9.0.0

### Installation
```bash
git clone https://github.com/cavindelrey-jpg/ladybird-web.git
cd ladybird-web
npm install
```

### Environment Configuration
```bash
cp .env.example .env.local
```

### Development Server
```bash
npm run dev
```

### Running Tests
```bash
npm test
```

### Production Build
```bash
npm run build
```
Generates production assets in `dist/`, ready for CDN or static hosting deployment.
