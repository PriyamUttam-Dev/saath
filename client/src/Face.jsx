import s from './app.module.css'

const HAIR = {
  long: ['M56 96c-2-48 18-66 44-66s46 18 44 66l4 54H52z', 'M67 84c2-22 16-30 36-34 14 6 26 14 30 34 6-32-10-48-33-48S61 52 67 84z'],
  short: ['', 'M66 86c-8-38 10-56 36-56s40 18 32 56c-2-12-6-20-12-24-16 4-32 4-44-2-6 6-10 14-12 26z'],
  bun: ['M100 8a18 18 0 1 1 0 36a18 18 0 1 1 0-36z', 'M67 86c0-22 12-34 33-36 21 2 33 14 33 36 8-36-8-54-33-54S59 50 67 86z'],
  curly: ['M56 84c-8-14 0-28 11-30 2-15 18-23 32-18 13-7 30 1 32 17 12 3 20 16 13 30 2 12-6 18-14 18H70c-9 0-16-7-14-17z', 'M68 82c0-12 6-20 16-22 8 4 22 4 32 0 10 2 16 10 16 22 6-26-8-42-32-42S62 56 68 82z'],
}
// Background, skin, hair and shirt of each sample person.
const SAMPLES = {
  Ananya: ['bun', '#dcd3ee', '#b5754c', '#221917', '#10372e'], Kabir: ['short', '#bcdccd', '#9a5f3c', '#1d1715', '#c8145c'],
  Meher: ['bun', '#cfe0f0', '#c98d63', '#3a221b', '#e0a526'], Rohit: ['short', '#f7d3c4', '#b5754c', '#221917', '#10372e'],
  Farah: ['long', '#f6cfde', '#b97850', '#2b1b1a', '#10372e'], Ishaan: ['curly', '#cfe0f0', '#9a5f3c', '#1d1715', '#c8145c'],
  Tara: ['curly', '#dcd3ee', '#a76a45', '#241815', '#c8145c'], Zoya: ['long', '#f3dfae', '#c98d63', '#3a221b', '#2d6e8e'],
  Arjun: ['short', '#f3dfae', '#8a5233', '#17110f', '#2d6e8e'], Nisha: ['long', '#bcdccd', '#a76a45', '#241815', '#c8145c'],
  Dev: ['curly', '#f3dfae', '#8a5233', '#17110f', '#2d6e8e'], Sana: ['long', '#cfe0f0', '#b97850', '#2b1b1a', '#c8145c'],
  Vikram: ['short', '#dcd3ee', '#9a5f3c', '#1d1715', '#10372e'], Pooja: ['bun', '#f7d3c4', '#8a5233', '#17110f', '#2d6e8e'],
}
export const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map((word) => [...word][0]).join('').toUpperCase()

const GROUNDS = ['#f6cfde', '#bcdccd', '#cfe0f0', '#f3dfae', '#dcd3ee']

// Sample people get a drawing. Real people get their initials, so we never guess what someone looks like.
export default function Face({ person, size = 50, className = s.face }) {
  const name = person?.name ?? ''
  const look = person?.isDemo && SAMPLES[name]
  const props = { className, width: size, height: size, viewBox: '0 0 200 200', preserveAspectRatio: 'xMidYMid meet', 'aria-hidden': true }
  if (!look) {
    return (
      <svg {...props}>
        <path d="M-200-200h600v600h-600z" fill={GROUNDS[(name.charCodeAt(0) || 0) % GROUNDS.length]} />
        <text x="100" y="106" textAnchor="middle" dominantBaseline="middle" fontSize="62" fontWeight="750" fill="#10372e">
          {initials(name)}
        </text>
      </svg>
    )
  }
  const [cut, ground, skin, hair, shirt] = look
  const [behind, front] = HAIR[cut]
  return (
    <svg {...props}>
      <path d="M-200-200h600v600h-600z" fill={ground} />
      <path d={behind} fill={hair} />
      <path d="M16 210c0-44 32-62 84-62s84 18 84 62z" fill={shirt} />
      <path d="M85 108h30v40c0 8-30 8-30 0z" fill={skin} />
      <path d="M85 122c8 8 22 8 30 0v8c-8 8-22 8-30 0z" fill="#10372e" fillOpacity=".16" />
      <ellipse cx="100" cy="86" rx="33" ry="39" fill={skin} />
      <path d={front} fill={hair} />
      <path d="M86 88v3M114 88v3M90 106c6 5 14 5 20 0" fill="none" stroke="#24110c" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  )
}
