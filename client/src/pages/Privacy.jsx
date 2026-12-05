import { Link } from 'react-router'
import s from '../app.module.css'

export default function Privacy() {
  return (
    <div className={s.app}>
      <main className={`${s.narrow} ${s.prose}`}>
        <Link to="/" className={s.brand} lang="hi" aria-label="Back to Saath">साथ</Link>
        <h1>Privacy</h1>
        <h2>Your email and mobile number</h2>
        <p>We use your email to log you in, and an email service delivers the codes. We ask for your mobile number so admins can contact you about a problem. Other people can’t see either one. Admins can.</p>
        <h2>Your profile</h2>
        <p>People who are logged in can see your name, workplace or where you want to work, company, role, skills, interests, years of experience, jobs you want, what you’re here for, your links and the apps they’re for, what you wrote about yourself and whether you’re looking for work. We don’t check company names yet.</p>
        <h2>Your location</h2>
        <p>We only follow where you are around a trip, while the trip page is open. From an hour before an accepted ride, your driver sees where you’re waiting. Once the trip starts, you and your driver or rider see each other until it ends. It passes through our server and isn’t stored. We store the pickup and drop for rides you offer or ask for. Place searches go straight from your browser to Photon, run by komoot, which sees your internet address and what you type. Routes go through our server to OSRM, an outside route service. People sharing a cab with you see your pickup, and it’s sent to Uber if the person booking opens the Uber link. Map images load straight from OpenFreeMap, which can see your internet address.</p>
        <h2>Chats and calls</h2>
        <p>Messages are stored so you can read them later, and are removed when you delete your account. A group chat for a ride or cab shows everyone on it your name and what you write. Calls go straight between the two browsers and aren’t recorded. Our server only passes the messages that set a call up, and Google’s STUN service helps the browsers find each other, which lets it see your internet address. If a network blocks a direct path, the call’s audio may pass through Cloudflare’s relay (TURN), still encrypted, so Cloudflare can see both internet addresses but not hear the call. You can call people you’re connected with or going somewhere with, and nobody sees your number.</p>
        <h2>Your UPI ID</h2>
        <p>A rider sees it after you accept their request. People sharing a cab you booked see it so they can pay you. A driver sees it if you ask for a refund. Payments happen in your UPI app, so we never handle the money.</p>
        <h2>Your resume</h2>
        <p>Only you and people you ask for a referral can open it, unless you choose to show it on your profile. Then anyone logged in can open it. An admin can open it while handling a report about you.</p>
        <h2>Alerts</h2>
        <p>If you turn them on, your browser’s maker (such as Google or Apple) delivers them, encrypted. They never include what a message says. We delete notifications after 30 days.</p>
        <h2>Deleting your account</h2>
        <p>You can do this from your profile. It removes your profile, resume, messages, connections, referral requests and rides you offer. We keep past bookings and reports to settle disputes, without your name, email or number.</p>
      </main>
    </div>
  )
}
