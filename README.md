# Saath

Share the ride to work, and meet people from other companies near your workplace. Starting in Delhi NCR.

**Status:** early development. See [how we're building it](docs/EXECUTION.md).

## Features

- Email login with one-time codes, and profiles
- Home page that shows each feature as a stop on a road, and how far you've come
- Pick stops by search or on a map
- Offer a ride once or every week, free or up to ₹3 per km
- Find rides that pass both your stops, then ask for a seat
- Share an auto or cab with people going to the same place, book it on Uber or Rapido, and split the fare
- Pay the driver by UPI, with refunds and disputes
- Connect and chat with people near your office, with the job role you choose shown first
- Ask for referrals and share a resume privately
- Admin dashboard with active users, payments, disputes and reports

## Tech stack

React, Vite, TanStack Query and MapLibre. Node.js, Express, Socket.IO and MongoDB.

## Run it locally

You need Node.js 24 or newer. The first run downloads MongoDB.

```bash
npm install
npm run dev
```

Open http://localhost:5173 and sign up with an email. Until Gmail is set up, the code appears on the page. Any search without a ride gets a sample one.

| Email | Account |
|---|---|
| `ananya@example.com` | Sample person. The others in `server/src/samples.js` work the same way. |
| `admin@example.com` | Admin (sign up first) |

To use two accounts side by side, open the second one at http://[::1]:5173.

## Send real login codes

Copy `.env.example` to `.env`, add a Gmail address and its [app password](https://support.google.com/accounts/answer/185833), and restart. Sample accounts still show their code on the page.

## Use MongoDB Atlas

By default the app uses a local database. To use [Atlas](https://www.mongodb.com/cloud/atlas/register) instead, allow your IP address there and add its connection string to `.env` as `MONGODB_URI`. When the app starts, it prints the database it's using.

## Test

```bash
npm test
```
