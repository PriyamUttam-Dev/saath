# How we're building Saath

Each stage is finished when the user has tried it and approved the commit.

| Days | Stage | Done when | Status |
|---|---|---|---|
| 1 | Project setup and design options | A design is picked | Ready to commit |
| 2 | Email login, profile, work status | You can sign up with your email | Ready to try. Needs a Gmail app password to send codes. |
| 3 to 5 | Offer, search and book rides; rider and driver dashboards | Two accounts complete a booking | Ready to try |
| Added | Share an auto or cab, booked on Uber or Rapido | Two accounts share a cab and split the fare | Ready to try |
| 6 | First version online | It opens on your phone | |
| 7 | UPI payments and refunds | ₹1 is sent and refunded | Built. Needs a real ₹1 test. |
| 8 to 9 | Nearby and other workplaces, job role priority, connections, chat | Two accounts can message | Ready to try |
| 10 | Referral profiles, resumes; job seeker and referrer dashboards | A request arrives with a resume | Ready to try |
| 11 to 12 | Admin dashboard, metrics, reports, demo login | DAU is correct and a dispute can be settled | Ready to try. Public demo login not built. |
| 13 | Phone layout, accessibility, speed, load test | The full run-through passes | |
| 14 | Final docs and release | The link is ready to share | |
| Week 3 | Security: SOS alerts, trip tracking, work email badge, location check | An SOS works on your phone | |

**Don't invite strangers to ride together before the security stage is finished.**

## Before publishing

1. Send a real login email. Move from Gmail to an email service once there are hundreds of logins a day.
2. Move the database to MongoDB Atlas
3. Replace the free map services, which aren't meant for a live product, with Ola Maps
4. Serve the website from Express and allow the map in its security headers
5. Set a new `JWT_SECRET`, the real `ADMIN_EMAILS` and `NODE_ENV=production`
6. Set Express's `trust proxy`, so the limit on login tries counts each visitor separately

## Accounts needed

| Account | For | Needed by |
|---|---|---|
| Gmail | Login codes | Now |
| MongoDB Atlas | Database | Before publishing |
| Ola Maps | Maps and routes | Before publishing |
| Render | Hosting | Before publishing |

## Decisions

| Decision | Reason |
|---|---|
| Launch without a company | Keeps costs low until people use it |
| Riders pay drivers directly by UPI | Works with real money and needs no payment gateway |
| Mobile number is asked for but not checked | Checking it needs paid texts. Stronger checks come in the security stage. |
| One repo for the site and API | One place to run, test and deploy |
| Login and profile before anything else | People should know who they're riding with |
| Our own login codes, emailed from Gmail | Free, and the codes stay in our database. Text messages cost money. |
| People search for any workplace instead of picking from a list | Nobody is left out, and the map position shows who is nearby |
| Local database, test mode and free map services for now | Everything can be tried before any accounts are set up |
| Features are stops on a road after login | New people can see what to do next, and every stop stays open |
| Cabs are booked in Uber or Rapido, not inside Saath | Uber has to approve apps that book rides. We found no public Rapido API. |
| Truck art design | The most memorable of three options, and familiar to people in India |

## After launch

1. Security stage
2. Legal advice on carpooling rules, insurance and privacy
3. Android app on the Play Store, after a 14-day test with 12 people
4. Company registration, only if people use it
