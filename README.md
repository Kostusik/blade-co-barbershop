# Blade & Co. Barbershop

Online booking for a (fictional) barbershop. Clients pick a service, a barber and a free time in about a minute. The admin runs services, staff schedules and the whole calendar from a phone or a laptop.

**Live demo:** _add link_ · **API:** _add link_

![Home page on desktop](docs/screenshots/home-desktop.jpg)

| Home | Booking | Admin |
| --- | --- | --- |
| ![Home page on a phone](docs/screenshots/home-mobile.jpg) | ![Choosing a time on a phone](docs/screenshots/booking-mobile.jpg) | ![Admin dashboard on a phone](docs/screenshots/admin-mobile.jpg) |

![Admin calendar with a column per barber](docs/screenshots/calendar-desktop.jpg)

## Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Client | `client@demo.com` | `Client123!` |
| Admin | `admin@demo.com` | `Admin123!` |

The login page has one-click buttons for both.

## Stack

- **Client:** Angular 21 (standalone components, signals, lazy routes), Tailwind CSS 4
- **Server:** Node.js, Express 5, TypeScript, Zod, Nodemailer
- **Database:** MySQL 8.4, plain SQL migrations
- **Auth:** JWT access token + rotating refresh token, bcrypt
- **Tests:** Vitest, Supertest

## Features

**Guests** see services, prices, barbers and the next free chair. They can go through the whole booking flow and only need to log in to confirm; the selection survives the login.

**Clients** register, book step by step (service → barber or "any free barber" → day → time → confirm), see upcoming and past visits, and cancel up to 2 hours before a visit. Booking and cancellation emails are sent automatically.

**Admins** get a dashboard for today and the week, a calendar with a barber filter and visit statuses (confirmed, completed, cancelled, no-show), and full control of services and barbers: photo, services, weekly hours, days off.

## How it works

**Free slots.** [`server/src/lib/slots.ts`](server/src/lib/slots.ts) is a pure function: shift, existing bookings, service duration and the current time go in, start times come out. The public API and the booking transaction run the same code, so the server never trusts a time just because the client sent it.

**No double bookings.** Two layers protect a slot:

1. The booking transaction locks the barber row (`SELECT … FOR UPDATE`), recalculates free slots under the lock, then inserts.
2. A unique key on `(barber_id, active_start)` backs it up. `active_start` is a generated column that becomes `NULL` when a booking is cancelled, so the time opens up again.

An integration test fires ten simultaneous requests at one slot and expects exactly one to succeed.

**Time zones.** Appointments are stored in UTC, schedules in shop time (`Europe/Kyiv`). Clients always see shop time, and daylight saving changes are handled.

**Sessions.** The access token lives 15 minutes in memory. The refresh token is an `httpOnly`, `SameSite=Strict` cookie, stored hashed and replaced on every use. Replaying an old one ends all sessions of that user.

## Database

```mermaid
erDiagram
  users ||--o{ appointments : books
  users ||--o{ refresh_tokens : has
  barbers ||--o{ appointments : takes
  services ||--o{ appointments : "is booked as"
  barbers ||--o{ barber_services : offers
  services ||--o{ barber_services : "is offered by"
  barbers ||--o{ working_hours : works
  barbers ||--o{ time_off : rests
  barbers ||--o| barber_photos : has

  users {
    int id PK
    varchar name
    varchar email UK
    varchar phone
    char password_hash
    enum role "client, admin"
  }
  refresh_tokens {
    int id PK
    int user_id FK
    char token_hash UK
    datetime expires_at
    datetime rotated_at
  }
  services {
    int id PK
    varchar name
    varchar description
    decimal price
    smallint duration_min
    bool is_active
  }
  barbers {
    int id PK
    varchar name
    varchar title
    varchar bio
    varchar photo_url
    bool is_active
  }
  barber_photos {
    int barber_id PK
    varchar mime
    mediumblob data
  }
  barber_services {
    int barber_id PK
    int service_id PK
  }
  working_hours {
    int barber_id PK
    tinyint weekday PK "1 = Monday"
    time start_time
    time end_time
  }
  time_off {
    int barber_id PK
    date day PK
  }
  appointments {
    int id PK
    int client_id FK
    int barber_id FK
    int service_id FK
    datetime starts_at "UTC"
    datetime ends_at "UTC"
    decimal price "snapshot"
    enum status
    datetime active_start "generated, unique per barber"
  }
```

## Run it locally

You need Node.js 22.12 or newer and MySQL 8.

```bash
# 1. Install dependencies
npm install
npm run install:all

# 2. Create the config (the defaults work for local development)
cp server/.env.example server/.env

# 3. Start MySQL on port 3317
docker compose up -d

# 4. Create tables and demo data
npm run db:migrate
npm run db:seed

# 5. Start the API (port 3100) and the client (port 4500)
npm run dev
```

Open <http://localhost:4500>.

No Docker? Point `DB_*` in `server/.env` at any MySQL 8 server. Or unpack the [MySQL 8.4 ZIP archive](https://dev.mysql.com/downloads/mysql/8.4.html) into `.local/mysql/server` and run `npm run db` in a separate terminal.

Emails are printed to the API console by default. Set `MAIL_MODE=ethereal` to get preview links, or `smtp` to send real ones.

| Command | What it does |
| --- | --- |
| `npm run dev` | API and client with live reload |
| `npm run build` | Production build of both |
| `npm test` | Unit tests: slot calculation, time zones, guards, form components |
| `npm run test:integration` | API tests against a separate `blade_co_test` database |
| `npm run db:reset` | Wipes the database and loads fresh demo data |

## Environment variables

All of them live in [`server/.env.example`](server/.env.example) with comments. The important ones:

| Variable | Purpose |
| --- | --- |
| `CLIENT_URL` | Address of the client, used for CORS and email links |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection |
| `DB_SSL`, `DB_SSL_CA` | TLS for a managed database |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Two different random strings, 32 characters or longer |
| `SHOP_TIMEZONE`, `SLOT_STEP_MIN`, `BOOKING_HORIZON_DAYS`, `CANCEL_WINDOW_HOURS` | Shop rules |
| `MAIL_MODE`, `MAIL_FROM`, `SMTP_*` | Email delivery |

The client shows the time zone, booking horizon and cancellation window too. If you change them, update [`client/src/app/core/shop.ts`](client/src/app/core/shop.ts).

## Deploy for free

**1. Database: TiDB Cloud.** Create a free Starter instance (MySQL-compatible, no card needed). In **Connect**, copy the host, port (4000) and user, and generate a password. TiDB does not enforce `CHECK` constraints by default; the API validates the same rules.

**2. API: Render.** Choose **New → Blueprint** and select this repository; [`render.yaml`](render.yaml) describes the service. Fill in the `DB_*` values and `CLIENT_URL`. The database, tables and demo data are created on the first start. Emails go to the Render log until you set `MAIL_MODE=smtp`; Render's free plan blocks common SMTP ports, so check that your provider offers another one (for example, 2525).

**3. Client: Vercel.** Put your Render address into [`client/vercel.json`](client/vercel.json) instead of `YOUR-API`, then import the repository with **Root Directory** set to `client`. Vercel forwards `/api` to Render, so the browser sees one origin and the session cookie works in every browser.

**4.** Set `CLIENT_URL` on Render to the final Vercel address and redeploy.

Render's free plan puts the API to sleep when idle, so the first request after a break can take up to a minute. The public admin account can change anything; run `npm run db:reset` against the production database to restore the demo.

## Project structure

```
client/src/app
  core/        API client, auth, guards, dates
  ui/          shared components
  features/    home, auth, booking, account, admin
server
  migrations/  SQL files, applied in order
  src/lib/     slots, time zones, mailer
  src/modules/ auth, catalog, booking, admin
  tests/       unit and integration
```
