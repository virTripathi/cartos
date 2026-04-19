import crypto from 'node:crypto'

const SCRYPT_N = 16384
const SCRYPT_R = 8
const SCRYPT_P = 1
const KEY_LENGTH = 64

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex')
  const key = (await scrypt(password, salt)) as Buffer
  return `scrypt$${salt}$${key.toString('hex')}`
}

export async function verifyPassword(password: string, hashed: string): Promise<boolean> {
  const [algo, salt, expectedHex] = hashed.split('$')
  if (algo !== 'scrypt' || !salt || !expectedHex) {
    return false
  }
  const derived = (await scrypt(password, salt)) as Buffer
  const expected = Buffer.from(expectedHex, 'hex')
  if (derived.length !== expected.length) {
    return false
  }
  return crypto.timingSafeEqual(derived, expected)
}

function scrypt(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password,
      salt,
      KEY_LENGTH,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P },
      (error, derivedKey) => {
        if (error) {
          reject(error)
          return
        }
        resolve(derivedKey as Buffer)
      },
    )
  })
}

export function randomCode(length = 6): string {
  const digits = '0123456789'
  let out = ''
  for (let i = 0; i < length; i += 1) {
    out += digits[Math.floor(Math.random() * digits.length)]
  }
  return out
}

export function randomId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
}
