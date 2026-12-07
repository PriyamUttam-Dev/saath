import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { MongoMemoryServer } from 'mongodb-memory-server'
import mongoose from 'mongoose'
import nodemailer from 'nodemailer'
import { io } from 'socket.io-client'

Object.assign(process.env, { JWT_SECRET: 'test', TEST_LOGIN: '1', ADMIN_EMAILS: 'admin@example.com', FIREBASE_SERVICE_ACCOUNT: '{"project_id":"test"}' })
const { app } = await import('../src/app.js')
const { Booking, Cab, DailyActivity, Device, LoginCode, Ride, Session, Trip, User } = await import('../src/models.js')
const { push } = await import('../src/tell.js')
const { daysAgo } = await import('../src/dates.js')
const { startRealtime } = await import('../src/realtime.js')
const { timeNow } = await import('../src/dates.js')

const A = { name: 'A', lat: 28.5, lng: 77.0 }
const B = { name: 'B', lat: 28.5, lng: 77.1 } // about 9.8 km east of A
const tomorrow = daysAgo(-1)
let db, server, base
let nextPhone = 9100000000

before(async () => {
  db = await MongoMemoryServer.create()
  await mongoose.connect(db.getUri())
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()))
  server = app.listen(0)
  startRealtime(server)
  base = `http://localhost:${server.address().port}/api`
})
after(async () => {
  server.close()
  await mongoose.disconnect()
  await db.stop()
})

const post = (path, body) => fetch(base + path, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
})

async function login(email = `p${nextPhone++}@test.com`, profile = {}) {
  let cookies = ''
  const call = async (path, body, method = body ? 'POST' : 'GET') => {
    const raw = body instanceof Blob
    const res = await fetch(base + path, {
      method, body: raw ? body : body && JSON.stringify(body),
      headers: { cookie: cookies, ...(body && !raw && { 'Content-Type': 'application/json' }) },
    })
    const set = res.headers.getSetCookie().map((c) => c.split(';')[0])
    if (set.length) cookies = set.join('; ')
    return { status: res.status, data: res.headers.get('content-type')?.includes('json') ? await res.json() : null }
  }
  const code = (await call('/login/code', { email })).data.testCode
  const joined = await call('/login', { email, code, signup: true })
  if (joined.status === 409) assert.equal((await call('/login', { email, code })).status, 200)
  if (profile) {
    const details = { name: 'Test person', phone: String(nextPhone++), workStatus: 'working', hub: A, upiId: 'test@example', ...profile }
    assert.equal((await call('/me', details, 'PUT')).status, 200)
  }
  call.id = (await call('/me')).data._id
  call.cookies = () => cookies
  return call
}

const addRide = (driver, extra) => Ride.create({
  driver: driver.id, from: A, to: B, route: { coordinates: [[77.0, 28.5], [77.05, 28.5], [77.1, 28.5]] },
  km: 9.8, date: tomorrow, time: '09:00', seats: 1, pricePerKm: 3, ...extra,
})
const book = (rider, ride) => rider('/bookings', { rideId: ride._id, from: A, to: B, date: tomorrow })

test('people need to log in and finish their profile first', async () => {
  assert.equal((await fetch(`${base}/people`)).status, 401)
  const newcomer = await login(undefined, null)
  assert.equal((await newcomer('/people')).status, 403)
})

test('search finds rides going the right way and works out the fare', async () => {
  const [driver, rider] = [await login(), await login()]
  const ride = await addRide(driver)
  const there = await rider('/rides/search', { from: A, to: B, date: tomorrow })
  const found = there.data.find((r) => r._id === String(ride._id))
  assert.equal(found.match.fare, 29)
  assert.equal(found.driver.phone, undefined)
  const back = await rider('/rides/search', { from: B, to: A, date: tomorrow })
  assert.equal(back.data.length, 0)
  // Stops must be on the way, in order.
  const via = (lng) => ({ name: 'Stop', lat: 28.5, lng })
  const search = (list) => rider('/rides/search', { from: A, stops: list, to: B, date: tomorrow })
  assert.equal((await search([via(77.03)])).data.find((r) => r._id === String(ride._id))?.match.fare, 29)
  assert.equal((await search([via(77.07), via(77.03)])).data.some((r) => r._id === String(ride._id)), false)
  assert.equal((await search([1, 2, 3, 4].map(() => via(77.03)))).status, 400)
})

test('only one of 20 people gets the last seat', async () => {
  const driver = await login()
  const ride = await addRide(driver)
  const riders = await Promise.all(Array.from({ length: 20 }, () => login()))
  await Promise.all(riders.map((rider) => book(rider, ride)))
  const bookings = await Booking.find({ ride: ride._id })
  assert.equal(bookings.length, 20)
  const results = await Promise.all(bookings.map((b) => driver(`/bookings/${b._id}/accept`, {})))
  assert.equal(results.filter((r) => r.status === 200).length, 1)
  assert.equal((await Trip.findOne({ ride: ride._id })).seatsLeft, 0)
})

test('trip, payment and refund steps can’t be skipped or taken by the wrong person', async () => {
  const [driver, rider, stranger] = [await login(), await login(), await login()]
  await book(rider, await addRide(driver))
  const { _id, pin } = (await rider('/bookings')).data[0]
  const go = async (who, action, body = {}) => (await who(`/bookings/${_id}/${action}`, body)).status

  assert.equal(await go(rider, 'accept'), 404)
  assert.equal(await go(stranger, 'cancel'), 404)
  assert.equal(await go(rider, 'paid'), 409)
  assert.equal((await rider('/bookings')).data[0].driver.upiId, undefined)
  assert.equal(await go(driver, 'accept'), 200)
  assert.equal((await rider('/bookings')).data[0].driver.upiId, 'test@example')
  assert.equal((await driver('/bookings')).data[0].pin, undefined)
  assert.equal(await go(driver, 'start', { pin: 'nope' }), 400)
  assert.equal(await go(driver, 'start', { pin }), 200)
  assert.equal(await go(driver, 'received'), 409)
  assert.equal(await go(rider, 'askRefund'), 409)
  assert.equal(await go(rider, 'paid'), 200)
  assert.equal(await go(driver, 'received'), 200)
  assert.equal((await driver('/bookings')).data[0].rider.upiId, undefined)
  assert.equal(await go(rider, 'askRefund'), 200)
  assert.equal((await driver('/bookings')).data[0].rider.upiId, 'test@example')
  assert.equal(await go(rider, 'gotRefund'), 409)
  assert.equal(await go(driver, 'sendRefund'), 200)
  assert.equal(await go(rider, 'gotRefund'), 200)
})

test('people can only chat once connected, and blocking stops it', async () => {
  const [a, b] = [await login(), await login()]
  assert.equal((await a(`/chats/${b.id}`, { text: 'Hi' })).status, 403)
  await a(`/people/${b.id}/connect`, {})
  assert.equal((await a(`/chats/${b.id}`, { text: 'Hi' })).status, 403)
  await b(`/people/${a.id}/connect`, {})
  assert.equal((await a(`/chats/${b.id}`, { text: 'Hi' })).status, 201)
  assert.equal((await b('/chats')).data[0].unread, 1)
  assert.equal((await b(`/chats/${a.id}`)).data.messages[0].text, 'Hi')
  await b(`/people/${a.id}/block`, {})
  assert.equal((await a(`/chats/${b.id}`, { text: 'Hi' })).status, 404)
})

test('people are notified once, and only on devices that still want alerts', async (t) => {
  const sent = []
  t.mock.method(push, 'send', async (device, message) => {
    sent.push([device.endpoint, JSON.parse(message)])
    if (device.endpoint.endsWith('gone')) throw Object.assign(new Error(), { statusCode: 410 })
  })
  const app = []
  t.mock.method(push, 'app', async (token, message) => {
    app.push([token, message])
    if (token.endsWith('removed')) throw Object.assign(new Error(), { statusCode: 404 })
  })
  const [a, b] = [await login(undefined, { name: 'Asha' }), await login()]
  const device = (endpoint) => ({ endpoint, keys: { p256dh: 'x', auth: 'y' } })
  assert.equal((await b('/notifications/devices', device('https://localhost/secret'))).status, 400)
  assert.equal((await b('/notifications/devices', device('https://fcm.googleapis.com.evil.com/x'))).status, 400)
  for (const name of ['ok', 'gone']) assert.equal((await b('/notifications/devices', device(`https://fcm.googleapis.com/${name}`))).status, 200)
  // The Android app sends a Firebase token.
  assert.equal((await b('/notifications/devices', { token: 'bad token' })).status, 400)
  for (const name of ['phone', 'removed']) assert.equal((await b('/notifications/devices', { token: `fcm-token-for-the-${name}` })).status, 200)
  const until = async (done) => { while (!(await done())) await new Promise((next) => setTimeout(next, 10)) }

  await a(`/people/${b.id}/connect`, {})
  await until(async () => sent.length === 2 && app.length === 2 && (await Device.countDocuments({ user: b.id })) === 2)
  assert.deepEqual(sent[0][1], { text: 'Asha wants to connect', url: '/people?tab=nearby&q=Asha' })
  assert.deepEqual(app.find(([token]) => token.endsWith('phone'))[1], { text: 'Asha wants to connect', url: '/people?tab=nearby&q=Asha' })
  await b(`/people/${a.id}/connect`, {})
  await a(`/chats/${b.id}`, { text: 'Hi' })
  await a(`/chats/${b.id}`, { text: 'Are you there?' })
  const list = async () => (await b('/notifications')).data.map((n) => [n.text, n.read])
  assert.deepEqual(await list(), [['New message from Asha', false], ['Asha wants to connect', false]])
  assert.equal((await b(`/chats/${a.id}`)).data.person.location, undefined)
  assert.deepEqual(await list(), [['New message from Asha', true], ['Asha wants to connect', false]])
  await b('/notifications/read', {})
  assert.ok((await list()).every(([, read]) => read))
})

test('people going the same way share a cab, and only fill its seats', async () => {
  const [host, ...others] = await Promise.all(Array.from({ length: 6 }, () => login()))
  const cab = await Cab.create({
    host: host.id, members: [{ user: host.id, from: A }], seats: 3, to: B, date: tomorrow, time: '09:00',
    route: { coordinates: [[77.0, 28.5], [77.05, 28.5], [77.1, 28.5]] },
  })
  const middle = { name: 'Middle', lat: 28.505, lng: 77.05 }
  const join = (person, from = middle, to = B) => person(`/cabs/${cab._id}/join`, { from, to })
  const found = (await others[0]('/cabs/search', { from: middle, to: B, date: tomorrow })).data
  assert.equal(found.find((c) => c._id === String(cab._id)).joined, 1)
  assert.equal((await join(others[0], middle, { ...B, lat: 28.6 })).status, 404) // going somewhere else
  assert.equal((await join(others[0], { ...A, lat: 28.6 })).status, 404) // pickup is out of the way
  assert.equal((await others[0](`/chats/${host.id}`)).status, 403)

  const results = await Promise.all(others.map((person) => join(person)))
  assert.equal(results.filter((r) => r.status === 200).length, 2)
  const member = others[results.findIndex((r) => r.status === 200)]
  const outsider = others[results.findIndex((r) => r.status !== 200)]
  assert.equal((await member(`/chats/${host.id}`)).status, 200)
  assert.equal((await member('/cabs')).data[0].host.upiId, undefined)

  const details = { fare: 300, plate: 'dl01ab1234' }
  assert.equal((await member(`/cabs/${cab._id}/booked`, details)).status, 404)
  assert.equal((await member(`/cabs/${cab._id}/leave`, { user: host.id })).status, 409)
  assert.equal((await host(`/cabs/${cab._id}/booked`, details)).status, 200)
  const [mine] = (await member('/cabs')).data
  assert.deepEqual([mine.share, mine.plate, mine.host.upiId, mine.members[0].from.name], [100, 'DL01AB1234', 'test@example', 'A'])
  assert.equal((await outsider('/cabs')).data.length, 0)
  assert.equal((await member(`/cabs/${cab._id}/leave`, {})).status, 409) // too late, it's booked
})

test('people are split into nearby and other workplaces', async () => {
  const office = { name: 'Office', lat: 20, lng: 75 }
  const me = await login(undefined, { workStatus: 'looking', hub: office })
  const near = await login(undefined, { hub: { ...office, lat: 20.03 } }) // about 3 km away
  const same = await login(undefined, { hub: office })
  const far = await login(undefined, { hub: { ...office, lat: 20.1 } }) // about 11 km away
  const tab = async (name) => (await me(`/people?tab=${name}`)).data.map((person) => person._id)
  assert.deepEqual(await tab('nearby'), [same.id, near.id])
  assert.deepEqual(await tab('work'), [same.id])
  const other = await tab('other')
  assert.ok(other.includes(far.id) && !other.includes(near.id) && !other.includes(same.id))
  assert.equal((await me('/people?tab=nearby')).data[0].location, undefined)
})

test('profiles have up to 8 named links, intents, and a resume only shown when shared', async () => {
  const spot = { name: 'Quiet office', lat: 12, lng: 80 }
  const me = await login(undefined, { hub: spot })
  const other = await login(undefined, { hub: spot })
  const { data } = await me('/me')
  const save = async (extra) => (await me('/me', { name: data.name, phone: data.phone, workStatus: 'working', hub: spot, ...extra }, 'PUT')).status
  for (const bad of ['javascript:alert(1)', 'http://example.com', 'not a link']) assert.equal(await save({ links: [{ app: 'X', url: bad }] }), 400)
  assert.equal(await save({ links: [{ app: '', url: 'x.com/me' }] }), 400)
  const nine = Array.from({ length: 9 }, (_, i) => ({ app: `App ${i}`, url: `example.com/${i}` }))
  assert.equal(await save({ links: nine }), 400)
  assert.equal(await save({ links: nine.slice(0, 8) }), 200)
  assert.equal(await save({ intents: ['cheese'] }), 400)
  const links = [{ app: 'LeetCode', url: 'leetcode.com/u/test' }, { app: 'X', url: 'x.com/test' }]
  assert.equal(await save({ links, intents: ['refer', 'mentor'] }), 200)
  assert.equal((await me('/me/commute', { from: A, to: spot, leave: '09:00', days: [] }, 'PUT')).status, 400)
  assert.equal((await me('/me/commute', { from: A, leave: '09:00' }, 'PUT')).status, 400)
  // Weekdays when no days are given.
  assert.equal((await me('/me/commute', { from: A, to: spot, leave: '09:00' }, 'PUT')).status, 200)
  const { commute } = (await me('/me')).data
  assert.deepEqual([commute.from.name, commute.to.name, commute.days], ['A', 'Quiet office', [1, 2, 3, 4, 5]])
  const [seen] = (await other('/people?tab=work')).data
  assert.deepEqual([seen.links, seen.intents, seen.commute], [[{ app: 'LeetCode', url: 'https://leetcode.com/u/test' }, { app: 'X', url: 'https://x.com/test' }], ['refer', 'mentor'], undefined])
  // Open to referrals, so they show under Referrals for people anywhere.
  assert.ok((await other('/people?tab=referrals')).data.some((person) => person._id === me.id))

  // A resume stays private until its owner shares it on their profile.
  const pdf = new Blob(['%PDF-1.4 test'], { type: 'application/pdf' })
  assert.equal((await me('/resumes', pdf, 'PUT')).status, 200)
  assert.equal((await other(`/people/${me.id}`)).data.resume, false)
  assert.equal((await other(`/resumes/${me.id}`)).status, 404)
  assert.equal(await save({ resumePublic: true }), 200)
  assert.equal((await other(`/people/${me.id}`)).data.resume, true)
  assert.equal((await other(`/resumes/${me.id}`)).status, 200)
})

test('people with the chosen job role come first', async () => {
  const office = { name: 'Office', lat: 15, lng: 75 }
  const me = await login(undefined, { hub: office })
  const closest = await login(undefined, { hub: office, role: 'Accountant' })
  const engineer = await login(undefined, { hub: { ...office, lat: 15.01 }, role: 'QA engineer' })
  const backend = await login(undefined, { hub: { ...office, lat: 15.02 }, role: 'Backend Engineer' })
  const order = async (role) => (await me(`/people?tab=nearby&role=${role}`)).data.map((person) => person._id)
  assert.deepEqual(await order('backend%20engineer'), [backend.id, engineer.id, closest.id])
  assert.deepEqual(await order(''), [closest.id, engineer.id, backend.id])
})

test('resumes are private to the owner and people they ask', async () => {
  const [seeker, referrer, stranger] = [await login(undefined, { workStatus: 'looking' }), await login(), await login()]
  const pdf = new Blob(['%PDF-1.4 test'], { type: 'application/pdf' })
  assert.equal((await seeker('/resumes', new Blob(['hello'], { type: 'application/pdf' }), 'PUT')).status, 400)
  assert.equal((await seeker('/resumes', pdf, 'PUT')).status, 200)
  assert.equal((await referrer(`/resumes/${seeker.id}`)).status, 404)
  assert.equal((await seeker('/referrals', { to: referrer.id, role: 'Engineer' })).status, 201)
  assert.equal((await referrer(`/resumes/${seeker.id}`)).status, 200)
  assert.equal((await stranger(`/resumes/${seeker.id}`)).status, 404)
})

test('only admins see metrics, and active users are counted correctly', async () => {
  const [person, admin] = [await login(), await login('admin@example.com')]
  assert.equal((await person('/admin/metrics')).status, 403)
  await DailyActivity.deleteMany()
  const [x, y] = [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()]
  await DailyActivity.create([
    { user: x, day: daysAgo(0) }, { user: x, day: daysAgo(3) }, { user: y, day: daysAgo(5) },
    { user: new mongoose.Types.ObjectId(), day: daysAgo(20) }, { user: new mongoose.Types.ObjectId(), day: daysAgo(40) },
  ])
  const { dau, wau, mau, newUsers } = (await admin('/admin/metrics')).data
  assert.equal(newUsers, await User.countDocuments({ email: { $ne: 'admin@example.com' } }))
  assert.deepEqual({ dau, wau, mau }, { dau: 1, wau: 2, mau: 3 })
})

test('suspending someone stops them using the site', async () => {
  const [person, admin] = [await login(), await login('admin@example.com')]
  await admin(`/admin/users/${person.id}/suspend`, {})
  assert.equal((await person('/people')).status, 403)
  await admin(`/admin/users/${person.id}/restore`, {})
  assert.equal((await User.findById(person.id)).suspended, false)
})

test('login renews itself, and reusing an old token later ends the session', async () => {
  const email = 'p9200000000@test.com'
  const { testCode: code } = await (await post('/login/code', { email })).json()
  const res = await post('/login', { email, code, signup: true })
  const refreshCookie = (r) => r.headers.getSetCookie().find((c) => c.startsWith('refresh='))?.split(';')[0]
  const me = (cookie) => fetch(`${base}/me`, { headers: { cookie } })
  const first = refreshCookie(res)
  const renewed = await me(first)
  assert.equal(renewed.status, 200)
  const second = refreshCookie(renewed)
  assert.notEqual(second, first)
  assert.equal((await me(first)).status, 200) // sent at the same moment as the renewal
  await Session.updateMany({}, { rotatedAt: new Date(Date.now() - 60e3) })
  assert.equal((await me(first)).status, 401)
  assert.equal((await me(second)).status, 401)
})

test('one person can only have one account', async () => {
  const email = 'p9200000001@test.com'
  const { testCode: code } = await (await post('/login/code', { email })).json()
  assert.equal((await post('/login', { email, code })).status, 404)
  const tries = await Promise.all([1, 2, 3].map(() => post('/login', { email, code, signup: true })))
  assert.ok(tries.some((res) => res.status === 200))
  assert.equal(await User.countDocuments({ email }), 1)
  await assert.rejects(User.create({ email }), { code: 11000 })

  const first = await login('some.one+rides@gmail.com')
  assert.equal((await first('/me')).data.email, 'someone@gmail.com')
  const { phone } = (await first('/me')).data
  const second = await login()
  const profile = { name: 'Copy', phone, workStatus: 'working', hub: A }
  assert.equal((await second('/me', profile, 'PUT')).status, 409)
})

test('login codes can’t be guessed, reused or requested too often', async () => {
  const email = 'p9200000002@test.com'
  const { testCode: code } = await (await post('/login/code', { email })).json()
  assert.equal((await post('/login/code', { email })).status, 429)
  assert.notEqual((await LoginCode.findOne({ email })).hash, code)
  for (let i = 0; i < 5; i++) assert.equal((await post('/login', { email, code: 'wrong', signup: true })).status, 400)
  assert.equal((await post('/login', { email, code, signup: true })).status, 400)

  await LoginCode.updateOne({ email }, { sentAt: new Date(0) })
  const { testCode: fresh } = await (await post('/login/code', { email })).json()
  assert.equal((await post('/login', { email, code: fresh, signup: true })).status, 200)
  assert.equal((await post('/login', { email, code: fresh })).status, 400)
})

test('every private page needs a login', async () => {
  for (const path of ['/me', '/places/route?points=77,28.5;77.1,28.5', '/rides/mine', '/bookings', '/people', '/chats', '/referrals', '/resumes/x', '/admin/metrics']) {
    assert.equal((await fetch(base + path)).status, 401, path)
  }
})

test('real people get their code by email, never on the page', async (t) => {
  const emails = []
  t.mock.method(nodemailer, 'createTransport', () => ({ sendMail: async (mail) => emails.push(mail) }))
  Object.assign(process.env, { GMAIL_USER: 'sender@gmail.com', GMAIL_APP_PASSWORD: 'abcd efgh' })
  t.after(() => ['GMAIL_USER', 'GMAIL_APP_PASSWORD'].forEach((name) => delete process.env[name]))

  const email = 'reader@test.com'
  const reply = await (await post('/login/code', { email })).json()
  assert.deepEqual(reply, { wait: 30 })
  assert.equal(emails[0].to, email)
  const [code] = emails[0].text.match(/\d{6}/)
  assert.equal((await post('/login', { email, code, signup: true })).status, 200)
})

test('only the people on a running trip see each other move', async () => {
  const [driver, rider, stranger] = [await login(), await login(), await login()]
  await book(rider, await addRide(driver))
  const { _id, pin } = (await rider('/bookings')).data[0]
  const go = (action, body = {}) => driver(`/bookings/${_id}/${action}`, body)
  const connect = async (who) => {
    const socket = io(base.replace('/api', ''), { path: '/api/live', extraHeaders: { cookie: who.cookies() }, transports: ['websocket'] })
    await new Promise((done, failed) => socket.once('connect', done).once('connect_error', failed))
    return socket
  }
  // Resolves with the next position this socket hears, or null if none comes soon.
  const heard = (socket) => new Promise((done) => {
    const timer = setTimeout(() => done(null), 400)
    socket.once('position', (spot) => { clearTimeout(timer); done(spot) })
  })
  const [car, seat, outsider] = await Promise.all([connect(driver), connect(rider), connect(stranger)])

  // Not moving together yet: accepted, but the trip hasn't started.
  await go('accept')
  car.emit('where', { lat: 28.5, lng: 77.0 })
  assert.equal(await heard(seat), null)

  await go('start', { pin })
  const late = await connect(driver) // a new page, so the earlier position doesn't slow it down
  const [riderSaw, strangerSaw] = await Promise.all([heard(seat), heard(outsider), late.emit('where', { lat: 28.51, lng: 77.02 })])
  assert.deepEqual({ ...riderSaw, at: 0 }, { user: driver.id, lat: 28.51, lng: 77.02, at: 0 })
  assert.equal(strangerSaw, null)

  // Too soon after the last one, or not a real place: dropped.
  late.emit('where', { lat: 28.52, lng: 77.03 })
  assert.equal(await heard(seat), null)
  seat.emit('where', { lat: 'here', lng: 77 })
  assert.equal(await heard(late), null)

  const [driverSaw] = await Promise.all([heard(late), seat.emit('where', { lat: 28.5, lng: 77.01 })])
  assert.equal(driverSaw.user, rider.id)

  await go('complete')
  const after = await connect(driver)
  after.emit('where', { lat: 28.6, lng: 77.1 })
  assert.equal(await heard(seat), null)
  for (const socket of [car, seat, outsider, late, after]) socket.disconnect()
})

test('routes try again, then use the backup service, and say so when both fail', async (t) => {
  const person = await login()
  const real = globalThis.fetch
  const asked = []
  let backupWorks = true
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const host = new URL(url).host
    if (host.startsWith('localhost')) return real(url, options)
    asked.push(host)
    if (host === 'routing.openstreetmap.de' && backupWorks) {
      return Response.json({ routes: [{ geometry: { coordinates: [[77.0, 28.5], [77.1, 28.5]] }, distance: 9800, duration: 900 }] })
    }
    return new Response('busy', { status: 503 })
  })
  t.mock.method(console, 'error', () => {})
  const route = await person('/places/route?points=77.0,28.5;77.1,28.5')
  assert.equal(route.status, 200)
  assert.equal(route.data.km, 9.8)
  assert.deepEqual(asked, ['router.project-osrm.org', 'router.project-osrm.org', 'routing.openstreetmap.de'])
  backupWorks = false
  assert.equal((await person('/places/route?points=77.0,28.5;77.1,28.5')).status, 502)
})

test('before pickup only the driver sees the rider, and only from an hour before the ride', async () => {
  const [driver, rider] = [await login(), await login()]
  await book(rider, await addRide(driver))
  const { _id } = (await rider('/bookings')).data[0]
  assert.equal((await driver(`/bookings/${_id}/accept`, {})).status, 200)
  const connect = async (who) => {
    const socket = io(base.replace('/api', ''), { path: '/api/live', extraHeaders: { cookie: who.cookies() }, transports: ['websocket'] })
    await new Promise((done, failed) => socket.once('connect', done).once('connect_error', failed))
    sockets.push(socket)
    return socket
  }
  const sockets = []
  const heard = (socket) => new Promise((done) => {
    const timer = setTimeout(() => done(null), 400)
    socket.once('position', (spot) => { clearTimeout(timer); done(spot) })
  })
  const tell = async (from, to) => {
    const [spot] = await Promise.all([heard(to), from.emit('where', { lat: 28.5, lng: 77.0 })])
    return spot
  }
  const car = await connect(driver)

  // Accepted for tomorrow: nothing is shared yet.
  assert.equal(await tell(await connect(rider), car), null)

  // Today, more than an hour away: still nothing.
  const [h, m] = timeNow().split(':').map(Number)
  const at = (mins) => { const t = (h * 60 + m + mins + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }
  await Booking.updateOne({ _id }, { date: daysAgo(0), time: at(90) })
  assert.equal(await tell(await connect(rider), car), null)

  // Today, within the hour: the driver sees the rider, but the rider doesn't see the driver.
  await Booking.updateOne({ _id }, { time: at(30) })
  const seat = await connect(rider)
  assert.equal((await tell(seat, car))?.user, rider.id)
  assert.equal(await tell(await connect(driver), seat), null)
  for (const socket of sockets) socket.disconnect()
})

test('calls only connect people who may talk, and a call to someone away becomes a missed call', async () => {
  const [driver, rider, stranger] = [await login(), await login(), await login()]
  await book(rider, await addRide(driver))
  const sockets = []
  const connect = async (who) => {
    const socket = io(base.replace('/api', ''), { path: '/api/live', extraHeaders: { cookie: who.cookies() }, transports: ['websocket'] })
    await new Promise((done, failed) => socket.once('connect', done).once('connect_error', failed))
    sockets.push(socket)
    return socket
  }
  const next = (socket) => new Promise((done) => {
    const timer = setTimeout(() => done(null), 400)
    socket.once('call', (message) => { clearTimeout(timer); done(message) })
  })
  const sdp = { type: 'offer', sdp: 'v=0' }

  // Nobody is online for the driver yet: the rider hears they're away, and the driver gets a missed call.
  const seat = await connect(rider)
  const [away] = await Promise.all([next(seat), seat.emit('call', { type: 'offer', to: driver.id, sdp })])
  assert.equal(away.reason, 'offline')
  // Pages match the reply to the call by the other person's id.
  assert.equal(away.from._id, driver.id)
  assert.ok((await driver('/notifications')).data.some((note) => note.text.startsWith('Missed call from')))

  const car = await connect(driver)
  const outsider = await connect(stranger)
  // A stranger can't ring the driver, or slip in setup messages.
  const [refused, driverHeard] = await Promise.all([next(outsider), next(car), outsider.emit('call', { type: 'offer', to: driver.id, sdp })])
  assert.equal(refused.reason, 'not-allowed')
  assert.equal(driverHeard, null)
  const [sneaked] = await Promise.all([next(car), outsider.emit('call', { type: 'ice', to: driver.id, candidate: { candidate: 'x' } })])
  assert.equal(sneaked, null)

  // Someone sharing a ride can, and connection details sent straight after the offer still arrive, after it.
  const two = (socket) => new Promise((done) => {
    const got = []
    const heard = (message) => got.push(message) === 2 && finish()
    const finish = () => { clearTimeout(timer); socket.off('call', heard); done(got) }
    const timer = setTimeout(finish, 400)
    socket.on('call', heard)
  })
  const candidate = { candidate: 'candidate:1 1 udp 1 192.0.2.1 5000 typ host', sdpMid: '0', sdpMLineIndex: 0 }
  const heard = two(car)
  seat.emit('call', { type: 'offer', to: driver.id, sdp })
  seat.emit('call', { type: 'ice', to: driver.id, candidate })
  const [ringing, details] = await heard
  assert.equal(ringing.type, 'offer')
  assert.equal(details?.type, 'ice')
  assert.equal(ringing.from._id, rider.id)
  // The driver's page is open but they aren't looking at it, so they get an alert too. Once they look, they don't.
  const calling = async () => (await driver('/notifications')).data.some((note) => !note.read && note.text.endsWith('is calling you'))
  assert.ok(await calling())
  await driver('/notifications/read', {})
  car.emit('seen', true)
  await new Promise((done) => setTimeout(done, 50))
  // The driver can decline before answering.
  const [declined] = await Promise.all([next(seat), car.emit('call', { type: 'end', to: rider.id, reason: 'declined' })])
  assert.equal(declined.reason, 'declined')
  await Promise.all([next(car), seat.emit('call', { type: 'offer', to: driver.id, sdp })])
  assert.equal(await calling(), false)
  const [answered] = await Promise.all([next(seat), car.emit('call', { type: 'answer', to: rider.id, sdp: { type: 'answer', sdp: 'v=0' } })])
  assert.equal(answered.type, 'answer')
  const [ended] = await Promise.all([next(car), seat.emit('call', { type: 'end', to: driver.id, reason: 'hangup' })])
  assert.equal(ended.reason, 'hangup')
  for (const socket of sockets) socket.disconnect()
})

test('people going together share a group chat that outsiders can’t open', async () => {
  const [driver, first, second, stranger] = [await login(), await login(), await login(), await login()]
  const ride = await addRide(driver, { seats: 2 })
  for (const rider of [first, second]) {
    await book(rider, ride)
    const { _id } = (await rider('/bookings')).data[0]
    assert.equal((await driver(`/bookings/${_id}/accept`, {})).status, 200)
  }
  const group = `ride.${ride._id}.${tomorrow}`
  const listed = (await first('/chats')).data.find((chat) => chat.group)
  assert.equal(listed.group.id, group)
  assert.equal((await first('/bookings')).data[0].riders, 2)

  assert.equal((await stranger(`/chats/group/${group}`)).status, 404)
  assert.equal((await stranger(`/chats/group/${group}`, { text: 'hi' })).status, 404)
  assert.equal((await first(`/chats/group/${group}`, { text: 'I’ll wait at gate 2' })).status, 201)
  const seen = (await second(`/chats/group/${group}`)).data
  assert.equal(seen.members.length, 3)
  assert.equal(seen.messages[0].text, 'I’ll wait at gate 2')
  assert.equal((await driver('/chats')).data.find((chat) => chat.group).unread, 1)
  assert.equal((await stranger('/chats')).data.some((chat) => chat.group), false)
})

test('a driver edits their ride, sees who is coming, and riders are told when the time moves', async () => {
  const [driver, rider, stranger] = await Promise.all([login(), login(), login()])
  const ride = await addRide(driver, { seats: 2 })
  assert.equal((await book(rider, ride)).status, 201)
  assert.equal((await driver(`/bookings/${(await rider('/bookings')).data[0]._id}/accept`, {})).status, 200)
  const [mine] = (await driver('/rides/mine')).data
  assert.deepEqual([mine.coming.length, mine.coming[0].rider._id, mine.seatsLeft[tomorrow]], [1, rider.id, 1])

  const edit = (who, change) => who(`/rides/${ride._id}`, { time: '09:00', seats: 2, pricePerKm: 3, date: tomorrow, ...change }, 'PATCH')
  assert.equal((await edit(stranger, {})).status, 404)
  assert.equal((await edit(driver, { seats: 0 })).status, 400)
  assert.equal((await edit(driver, { date: daysAgo(-2) })).status, 400) // the rider's day would vanish
  assert.equal((await edit(driver, { time: '08:30', seats: 3 })).status, 200)
  const [after] = (await driver('/rides/mine')).data
  assert.deepEqual([after.time, after.seats, after.seatsLeft[tomorrow]], ['08:30', 3, 2])
  assert.equal((await rider('/bookings')).data[0].time, '08:30')
  assert.ok((await rider('/notifications')).data.some((note) => note.text.endsWith('now leaves at 08:30')))
})

test('a cab is open to anyone whose stops are on its way, and the group plans the pickup and price', async () => {
  const [host, office, far] = await Promise.all([login(), login(), login()])
  const cab = await Cab.create({
    host: host.id, members: [{ user: host.id, from: A }], seats: 2, to: B, date: tomorrow, time: '09:00',
    route: { coordinates: [[77.0, 28.5], [77.05, 28.5], [77.1, 28.5]] },
  })
  // Getting off halfway, like an office on the way, still fits. 1.1 km off the route doesn't.
  const halfway = { name: 'Halfway', lat: 28.505, lng: 77.06 }
  assert.equal((await far(`/cabs/${cab._id}/join`, { from: { ...A, lat: 28.51 }, to: halfway })).status, 404)
  assert.equal((await office('/cabs/search', { from: A, to: halfway, date: tomorrow })).data.length, 1)
  assert.equal((await office(`/chats/group/cab.${cab._id}`)).status, 404)
  assert.equal((await office(`/cabs/${cab._id}/join`, { from: A, to: halfway })).status, 200)
  assert.equal((await office('/cabs/search', { from: A, to: halfway, date: tomorrow })).data.length, 0) // full now
  assert.ok((await host('/notifications')).data.some((note) => note.url === `/chats/group/cab.${cab._id}`))
  assert.ok((await host('/chats')).data.some((chat) => chat.group?.id === `cab.${cab._id}`)) // a group of two, for planning

  assert.equal((await host(`/cabs/${cab._id}`, { time: '09:30', seats: 1 }, 'PATCH')).status, 400) // two people already
  assert.equal((await office(`/cabs/${cab._id}`, { time: '09:30', seats: 3 }, 'PATCH')).status, 404) // only the host
  assert.equal((await host(`/cabs/${cab._id}`, { time: '09:30', seats: 3 }, 'PATCH')).status, 200)

  const meet = { name: 'Metro gate 2', lat: 28.5, lng: 77.001 }
  assert.equal((await far(`/cabs/${cab._id}/meet`, { meet })).status, 404)
  assert.equal((await office(`/cabs/${cab._id}/meet`, { meet })).status, 200)
  assert.equal((await office(`/cabs/${cab._id}/quote`, { app: 'Uber', fare: 400 })).status, 200)
  assert.equal((await office(`/cabs/${cab._id}/quote`, { app: 'Uber', fare: 380 })).status, 200) // replaces the first
  assert.equal((await host(`/cabs/${cab._id}/quote`, { app: 'Rapido', fare: 300 })).status, 200)
  assert.equal((await host(`/cabs/${cab._id}/quote`, { app: 'Bus', fare: 30 })).status, 400)
  const [mine] = (await office('/cabs')).data
  assert.deepEqual([mine.time, mine.seats, mine.meet.name, mine.quotes.map((q) => q.fare).sort()], ['09:30', 3, 'Metro gate 2', [300, 380]])
  assert.equal(mine.members.find((m) => m.user._id === office.id).to.name, 'Halfway')
})

test('people on a ride or shared cab are reminded once, a few minutes before it leaves', async (t) => {
  const { remindTrips } = await import('../src/reminders.js')
  const now = timeNow()
  if (now > '23:40') return t.skip('the window would cross midnight')
  const later = (m) => { const at = Number(now.slice(0, 2)) * 60 + Number(now.slice(3, 5)) + m; return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}` }
  const [driver, rider, other] = [await login(undefined, { name: 'Dia' }), await login(undefined, { name: 'Ravi' }), await login()]
  const trip = { driver: driver.id, date: daysAgo(0), status: 'accepted' }
  await Booking.create({ ...trip, ride: new mongoose.Types.ObjectId(), rider: rider.id, time: later(3) })
  await Booking.create({ ...trip, ride: new mongoose.Types.ObjectId(), rider: other.id, time: later(30) })
  await Cab.create({ host: rider.id, members: [{ user: rider.id }, { user: other.id }], date: daysAgo(0), time: later(2), seats: 4, route: { coordinates: [[77.0, 28.5], [77.1, 28.5]] } })

  await Promise.all([remindTrips(), remindTrips()])
  const texts = async (person) => (await person('/notifications')).data.map((n) => n.text)
  assert.deepEqual((await texts(rider)).sort(), [`Your ride with Dia leaves at ${later(3)}, in a few minutes`, `Your shared cab leaves at ${later(2)}, in a few minutes`].sort())
  assert.deepEqual(await texts(driver), [`Pick up Ravi at ${later(3)}, in a few minutes`])
  // The ride half an hour away isn't due yet, but the cab is.
  assert.deepEqual(await texts(other), [`Your shared cab leaves at ${later(2)}, in a few minutes`])
})

test('the phone app logs in with tokens instead of cookies, renews them, and logs out', async () => {
  const app = (path, body, token, method = body ? 'POST' : 'GET') => fetch(base + path, {
    method, body: body && JSON.stringify(body),
    headers: { 'X-Saath-Client': 'app', ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
  }).then(async (res) => ({ status: res.status, cookies: res.headers.getSetCookie(), data: await res.json() }))
  const email = `app${nextPhone++}@test.com`
  const { testCode } = (await app('/login/code', { email })).data
  const joined = await app('/login', { email, code: testCode, signup: true })
  assert.equal(joined.status, 200)
  assert.deepEqual(joined.cookies, [])
  const { access, refresh } = joined.data
  assert.ok(access && refresh)

  assert.equal((await app('/me', null, access)).status, 200)
  assert.equal((await app('/me', null, 'not-a-token')).status, 401)

  // A refresh token gives a new pair once. The old one then only works for a moment, for requests sent together.
  const renewed = await app('/login/refresh', { refresh })
  assert.equal(renewed.status, 200)
  assert.notEqual(renewed.data.refresh, refresh)
  assert.equal((await app('/me', null, renewed.data.access)).status, 200)
  assert.equal((await app('/login/refresh', { refresh: 'made-up' })).status, 401)

  // The live connection takes the token too.
  const socket = io(base.replace('/api', ''), { path: '/api/live', auth: { token: renewed.data.access }, transports: ['websocket'] })
  await new Promise((done, failed) => socket.once('connect', done).once('connect_error', failed))
  socket.disconnect()

  assert.equal((await app('/logout', { refresh: renewed.data.refresh })).status, 200)
  assert.equal((await app('/login/refresh', { refresh: renewed.data.refresh })).status, 401)
})

test('the Android download sends people to the newest GitHub release', async () => {
  const res = await fetch(base.replace(/\/api$/, '/downloads/saath.apk'), { redirect: 'manual' })
  assert.equal(res.status, 302)
  assert.equal(res.headers.get('location'), 'https://github.com/PriyamUttam-Dev/saath/releases/latest/download/saath.apk')
})
