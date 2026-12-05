import { timeNow, today } from './dates.js'
import { Cab, Ride, User } from './models.js'
import { getRoute } from './routes/places.js'

const PLACES = {
  'Aerocity, Delhi': [77.121, 28.5494], 'Connaught Place, Delhi': [77.2167, 28.6315],
  'Nehru Place, Delhi': [77.2533, 28.5491], 'Okhla, Delhi': [77.268, 28.545],
  'Cyber City, Gurugram': [77.089, 28.495], 'Golf Course Road, Gurugram': [77.096, 28.458],
  'Sohna Road, Gurugram': [77.042, 28.416], 'Udyog Vihar, Gurugram': [77.084, 28.502],
  'Noida Expressway, Noida': [77.403, 28.496], 'Sector 16, Noida': [77.317, 28.5785],
  'Sector 62, Noida': [77.3649, 28.627], 'Sector 63, Noida': [77.38, 28.627],
}

const PEOPLE = [
  ['Ananya', 'Cyber City, Gurugram', 'Product designer', 'a fintech company', 'Figma, Research, Prototyping', 'Badminton, Podcasts, Coffee', 'turning research into a first design'],
  ['Kabir', 'Cyber City, Gurugram', 'Backend engineer', 'a travel company', 'Node.js, SQL, System design', 'Cricket, Trekking, Podcasts', 'preparing for backend interviews'],
  ['Meher', 'Cyber City, Gurugram', 'Data analyst', 'a retail company', 'SQL, Python, Excel', 'Books, Food, Badminton', 'moving into data from another field'],
  ['Rohit', 'Sector 62, Noida', 'Recruiter', 'a logistics company', 'Hiring, Sourcing', 'Cricket, Food', 'what makes a resume easy to read'],
  ['Farah', 'Connaught Place, Delhi', 'QA engineer', 'a healthcare company', 'Testing, SQL, Automation', 'Badminton, Podcasts', 'moving from manual testing to automation'],
  ['Ishaan', 'Aerocity, Delhi', 'Operations manager', 'an airline', 'Planning, Excel', 'Football, Travel', 'working shifts at an airport'],
  ['Tara', 'Nehru Place, Delhi', 'Support engineer', 'a hardware company', 'Linux, Networking', 'Music, Gaming', 'getting a first job in support'],
  ['Zoya', 'Okhla, Delhi', 'Video editor', 'a media company', 'Premiere Pro, Storytelling', 'Films, Photography', 'building a showreel'],
  ['Arjun', 'Golf Course Road, Gurugram', 'Consultant', 'an advisory firm', 'Strategy, Slides', 'Running, Books', 'case interviews'],
  ['Nisha', 'Sohna Road, Gurugram', 'HR manager', 'a hotel company', 'Hiring, Training', 'Yoga, Food', 'negotiating an offer'],
  ['Dev', 'Udyog Vihar, Gurugram', 'Frontend engineer', 'an education company', 'React, CSS, Testing', 'Gaming, Music, Badminton', 'building a portfolio that gets read'],
  ['Sana', 'Noida Expressway, Noida', 'Cloud engineer', 'a software company', 'AWS, Docker, Linux', 'Trekking, Coffee', 'cloud certificates that help'],
  ['Vikram', 'Sector 16, Noida', 'Reporter', 'a news company', 'Writing, Interviewing', 'Books, Films', 'pitching a story'],
  ['Pooja', 'Sector 63, Noida', 'Accountant', 'an electronics company', 'Tally, Excel, Tax', 'Cooking, Music', 'accounting exams while working'],
]

// What sample people are here for, so Network and Referrals have examples.
const HERE_FOR = {
  Rohit: ['refer', 'connect'], Nisha: ['refer', 'mentor'], Dev: ['refer', 'industry'], Sana: ['refer'],
  Ananya: ['mentor', 'industry'], Arjun: ['mentor'], Kabir: ['cofounder', 'connect'], Meher: ['industry'],
}

// Log in with a first name, such as ananya@example.com.
export async function addSamplePeople() {
  for (const [name, hub, role, company, skills, interests, askMe] of PEOPLE) {
    await User.updateOne({ email: `${name.toLowerCase()}@example.com` }, {
      $setOnInsert: {
        name, hub, role, company, skills, interests, askMe, location: { type: 'Point', coordinates: PLACES[hub] }, workStatus: 'working', isDemo: true,
        upiId: 'sample@example', about: 'Sample profile for trying out Saath.',
      },
      $set: { intents: HERE_FOR[name] ?? ['connect'] },
    }, { upsert: true })
  }
}

// Test mode only: what a sample ride or cab on this exact route needs, or null if there can't be one.
async function sampleTrip({ from, stops = [], to, date }, hidden) {
  const [person] = await User.aggregate([{ $match: { isDemo: true, suspended: false, _id: { $nin: hidden } } }, { $sample: { size: 1 } }])
  const time = date > today() ? '09:00' : '23:59'
  if (!person || (date === today() && time <= timeNow())) return null
  const { coordinates, km } = await getRoute([from, ...stops, to])
  return km < 1 ? null : { person: person._id, km, to, date, time, route: { coordinates } }
}

// Gives a search with no results a sample ride or cab.
export async function addSampleRide(search, hidden) {
  const trip = await sampleTrip(search, hidden)
  const times = search.date > today() ? ['09:00', '18:30'] : [trip?.time]
  if (trip) await Ride.create(times.map((time) => ({ ...trip, time, driver: trip.person, from: search.from, stops: search.stops, seats: 3, pricePerKm: 2 })))
}

export async function addSampleCab(search, hidden) {
  const trip = await sampleTrip(search, hidden)
  if (trip) await Cab.create({ ...trip, host: trip.person, members: [{ user: trip.person, from: search.from }], seats: 4 })
}
