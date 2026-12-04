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
  ['Ananya', 'Cyber City, Gurugram', 'Product designer', 'a fintech company'],
  ['Kabir', 'Cyber City, Gurugram', 'Backend engineer', 'a travel company'],
  ['Meher', 'Cyber City, Gurugram', 'Data analyst', 'a retail company'],
  ['Rohit', 'Sector 62, Noida', 'Recruiter', 'a logistics company'],
  ['Farah', 'Connaught Place, Delhi', 'QA engineer', 'a healthcare company'],
  ['Ishaan', 'Aerocity, Delhi', 'Operations manager', 'an airline'],
  ['Tara', 'Nehru Place, Delhi', 'Support engineer', 'a hardware company'],
  ['Zoya', 'Okhla, Delhi', 'Video editor', 'a media company'],
  ['Arjun', 'Golf Course Road, Gurugram', 'Consultant', 'an advisory firm'],
  ['Nisha', 'Sohna Road, Gurugram', 'HR manager', 'a hotel company'],
  ['Dev', 'Udyog Vihar, Gurugram', 'Frontend engineer', 'an education company'],
  ['Sana', 'Noida Expressway, Noida', 'Cloud engineer', 'a software company'],
  ['Vikram', 'Sector 16, Noida', 'Reporter', 'a news company'],
  ['Pooja', 'Sector 63, Noida', 'Accountant', 'an electronics company'],
]

// Log in with a first name, such as ananya@example.com.
export async function addSamplePeople() {
  for (const [name, hub, role, company] of PEOPLE) {
    await User.updateOne({ email: `${name.toLowerCase()}@example.com` }, {
      $setOnInsert: {
        name, hub, role, company, location: { type: 'Point', coordinates: PLACES[hub] }, workStatus: 'working', isDemo: true,
        upiId: 'sample@example', about: 'Sample profile for trying out Saath.',
      },
    }, { upsert: true })
  }
}

// Test mode only: what a sample ride or cab on this exact route needs, or null if there can't be one.
async function sampleTrip({ from, to, date }, hidden) {
  const [person] = await User.aggregate([{ $match: { isDemo: true, suspended: false, _id: { $nin: hidden } } }, { $sample: { size: 1 } }])
  const time = date > today() ? '09:00' : '23:59'
  if (!person || (date === today() && time <= timeNow())) return null
  const { coordinates, km } = await getRoute(from, to)
  return km < 1 ? null : { person: person._id, km, to, date, time, route: { coordinates } }
}

// Gives a search with no results a sample ride or cab.
export async function addSampleRide(search, hidden) {
  const trip = await sampleTrip(search, hidden)
  if (trip) await Ride.create({ ...trip, driver: trip.person, from: search.from, seats: 3, pricePerKm: 2 })
}

export async function addSampleCab(search, hidden) {
  const trip = await sampleTrip(search, hidden)
  if (trip) await Cab.create({ ...trip, host: trip.person, members: [{ user: trip.person, from: search.from }], seats: 4 })
}
