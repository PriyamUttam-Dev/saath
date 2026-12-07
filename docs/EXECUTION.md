# How we're building Saath

Each stage is finished when the user has tried it and approved the commit.

| Days | Stage | Done when | Status |
|---|---|---|---|
| 1 | Project setup and design options | A design is picked | Ready to commit |
| 2 | Email login, profile, work status | You can sign up with your email | Ready to try. Needs a Gmail app password to send codes. |
| 3 to 5 | Offer, search and book rides; rider and driver dashboards | Two accounts complete a booking | Ready to try |
| Added | Share an auto or cab, booked on Uber or Rapido | Two accounts share a cab and split the fare | Ready to try |
| Added | Notifications, with alerts while Saath is closed | An alert arrives on your phone | Ready to try |
| Added | New look, a saved commute and richer profiles | Every page uses it | Ready to try |
| 6 | First version online | It opens on your phone | Live at https://saath-kc8n.onrender.com. Needs a real sign-up on your phone. |
| 7 | UPI payments and refunds | ₹1 is sent and refunded | Built. Needs a real ₹1 test. |
| 8 to 9 | Nearby and other workplaces, job role priority, connections, chat | Two accounts can message | Ready to try |
| 10 | Referral profiles, resumes; job seeker and referrer dashboards | A request arrives with a resume | Ready to try |
| 11 to 12 | Admin dashboard, metrics, reports, demo login | DAU is correct and a dispute can be settled | Ready to try. Public demo login not built. |
| 13 | Phone layout, accessibility, speed, load test | The full run-through passes | |
| 14 | Final docs and release | The link is ready to share | |
| Added | Group chat for people going together, in-app voice calls, profiles from any name | Three people on one ride chat, and two phones call each other | Ready to try. Calls need two phones to test. |
| Added | Edit offered rides and cabs, see who's coming, easier times, shared cabs planned together, matching on the route within 1 km | A cab fills, the group sets a pickup, compares prices and books | Ready to try |
| Added | Simpler app: Home, Rides, Network, Profile; full profiles with 8 named links and shared resumes; intents; notification popups; calls fixed | A new person finds a ride or a person to meet in their first visit | Ready to try |
| Added | iPhone app (then Android) | It opens on an iPhone and passes App Store review | iPhone app builds and runs in the Simulator. Android builds a signed APK (2.2 MB) and Play Store bundle (2.6 MB). Android alerts while closed are built (Firebase), and need a Firebase project to switch on. Shipping needs an Apple Developer account and a Play Console account. |
| Added | React Native phone app (Expo): native screens for rides, cabs, network, chats and alerts | It installs over the first app and a ride can be booked from it | Signed APK built (32.6 MB, Android 7 or newer), published on GitHub Releases and linked from the home page. 2.0.1 fixes three crashes found on an Android emulator: the seat options, opening from a link or alert, and the tab bar. Voice calls, resume upload and links stay on the website for now. |
| Week 3 | Security: SOS alerts, trip tracking, work email badge, location check | An SOS works on your phone | Trip tracking ready to try. The rest isn't built. |

**Don't invite strangers to ride together before the security stage is finished.**

## Before publishing

`render.yaml` holds the hosting setup. The site and API run as one service.

1. Move the database to MongoDB Atlas. Done: laptops use the `saath-dev` database, the live site uses `saath`.
2. Set up Brevo for login emails, because Render's free plan blocks Gmail's normal sending. Done: a real code reached the inbox.
3. Create the Render service and fill in the values it asks for. Don't set `MONGODB_DB` there.
4. Add the domain in Render, then authenticate it in Brevo and send from an address on it
5. Replace the free map services with Ola Maps before promoting it widely

## Accounts needed

| Account | For | Needed by |
|---|---|---|
| Gmail | Login codes on your laptop | Now |
| Brevo | Login codes on the live site | Done |
| MongoDB Atlas | Database | Done |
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
| A Brevo key that can only send email, with IP blocking off | Render has no fixed address to allow. A narrow key limits the harm if it leaks. |
| People search for any workplace instead of picking from a list | Nobody is left out, and the map position shows who is nearby |
| Local database, test mode and free map services for now | Everything can be tried before any accounts are set up |
| Features are stops on a road after login | New people can see what to do next, and every stop stays open |
| Cabs are booked in Uber or Rapido, not inside Saath | Uber has to approve apps that book rides. We found no public Rapido API. |
| Browser alerts instead of texts or emails | Free, with no daily limit of ours to manage |
| Firebase for Android app alerts, sent with Node's own crypto instead of firebase-admin | Firebase is the only way to wake a closed Android app. Signing Google's token request takes 20 lines, so no 10 MB package |
| Ride reminders come from the server, not the phone | One minute-by-minute check covers the website, the Android app and anyone whose phone was off when they booked |
| Green and rani pink, with a route line joining people | Replaced truck art. Easier to use every day, and its own look rather than a copy of Uber or Rapido. |
| Search for places, no map while booking; the map shows once a trip starts | Typing a place is quicker than tapping a map, and the map matters most on the way. Search (Photon) and routes (OSRM) stay free. |
| Up to 3 stops in between | A ride only matches if it passes every stop in order. Cabs skip this, because each person already adds their own pickup. |
| The saved commute is stored on the server | It works on your phone and laptop. Only you can see your home stop. |
| The server visits itself every 10 minutes on Render | The free plan sleeps after 15 quiet minutes and takes about a minute to wake. 750 free hours a month cover one site all month. The Starter plan ($7 a month) is the dependable fix. |
| Map calls retry once, name the app, and fall back to a second route service | After waking, map calls could fail. The free services ask apps to identify themselves. |
| Place search runs in the browser | Render's logs showed Photon refusing every call from our server within about 175 ms. It accepts calls from people's own browsers. |
| From an hour before an accepted ride, the driver sees the rider | So the driver can find them at the pickup. The driver's place stays private until the trip starts. |
| Test mode refuses to start on the live database | A `.env` missing one line once put sample people and test trips on the live site. Laptops now default to `saath-dev` in `dev.env`. |
| Live location only during a started trip, passed on and never stored | The driver and rider can find each other, with no record of where anyone went. A website can only share while the page is open; the phone app can do it in the background. |
| A group chat opens for a ride or cab with 3 or more people | Two people already have their own chat. The group closes a week after the day, so old trips don't fill the list. |
| Voice calls run browser to browser (WebRTC), not by phone number | Numbers stay private and calls cost nothing. The server only passes the setup messages, between people who are connected or going somewhere together. Without a relay (TURN) server, some mobile networks may not connect. |
| A call to someone who is offline becomes a missed-call alert | A website can't ring a closed page. The phone app could. |
| Riders and cabs match within 1 km of the route, in order | Someone whose office is on your way can share, even if you go further. |
| An offered ride's places can't be edited | Riders asked for a seat on that route. Time, days, seats and price can change; riders are told when the time moves. |
| A shared cab's chat opens at two people | It's where the group agrees on the pickup and compares prices, so it's needed as soon as someone joins. |
| People type in the fares they see, for now | Price estimates from Uber and Ola need their approval, and we found no public Rapido API. Once approved, estimates go in the same list. |
| Our own time picker instead of the phone's | The phone's time wheel was slow to set. Common times are one tap, and minus or plus moves 15 minutes. |
| The phone app opens the live site in a native shell (Capacitor) | One codebase. Logins, chat and calls work unchanged because the app runs on the same address as the API, and a site update reaches the app without a new release. Apple may ask for more than a website, so push alerts come before the store release. |
| Four sections: Home, Rides, Network, Profile | Commuting comes first and networking second, so nobody has to learn everything at once. Chats and notifications are icons, not tabs. |
| No day tabs, and the commute is one trip | Home shows the next day you make your trip. A commute is any place to any place at one time, not home to office and back. Other trips are in Rides. Commute days default to weekdays. |
| Resumes stay private unless shared | Only people you ask can open it, unless you turn on showing it on your profile. |
| Call setup messages are handled in order | Connection details arrived before the call itself and were dropped, so calls never connected on the live site. |
| The phone app is React Native (Expo), not the site in a shell | Native maps, navigation and alerts, and a better chance with Apple. The server and API stay the same; the app logs in with tokens in secure storage instead of cookies. The website stays as the landing page and the app for iPhones and laptops. |
| The Android app is downloaded from GitHub Releases | A 32.6 MB file committed for every version would grow the repository each time. The site's link redirects to the newest release, so links never change. |
| Initials for real people, drawings only for samples | We don't ask for photos yet, and shouldn't guess what someone looks like |

## After launch

1. Security stage
2. Legal advice on carpooling rules, insurance and privacy
3. Android app on the Play Store, after a 14-day test with 12 people
4. Company registration, only if people use it
