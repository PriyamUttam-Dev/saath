import { timeNow, today } from './dates.js'
import { Booking, Cab, User } from './models.js'
import { tell } from './tell.js'

export const REMIND_MINUTES = 5
const toTime = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
// shortcut: a trip just after midnight gets no reminder from the day before; check tomorrow too if night trips grow.
const soon = () => {
  const now = timeNow()
  const minutes = Number(now.slice(0, 2)) * 60 + Number(now.slice(3, 5))
  return { date: today(), time: { $gte: now, $lte: toTime(Math.min(minutes + REMIND_MINUTES, 23 * 60 + 59)) } }
}
const names = async (ids) => new Map((await User.find({ _id: { $in: ids } }).select('name')).map((user) => [String(user._id), user.name]))

// Reminds everyone on a ride or shared cab that leaves in the next few minutes. Each trip is marked first,
// so a reminder goes out once even if two checks overlap.
export async function remindTrips() {
  const bookings = await Booking.find({ ...soon(), status: 'accepted', active: true, reminded: { $ne: true } }).select('driver rider time')
  const who = await names(bookings.flatMap((trip) => [trip.driver, trip.rider]))
  for (const trip of bookings) {
    if (!(await Booking.updateOne({ _id: trip._id, reminded: { $ne: true } }, { reminded: true })).modifiedCount) continue
    await tell([trip.rider], `Your ride with ${who.get(String(trip.driver))} leaves at ${trip.time}, in a few minutes`, '/rides/trips')
    await tell([trip.driver], `Pick up ${who.get(String(trip.rider))} at ${trip.time}, in a few minutes`, '/rides/trips')
  }
  const cabs = await Cab.find({ ...soon(), cancelled: false, 'members.1': { $exists: true }, reminded: { $ne: true } }).select('members time')
  for (const cab of cabs) {
    if (!(await Cab.updateOne({ _id: cab._id, reminded: { $ne: true } }, { reminded: true })).modifiedCount) continue
    await tell(cab.members.map((member) => member.user), `Your shared cab leaves at ${cab.time}, in a few minutes`, '/rides/trips')
  }
}
