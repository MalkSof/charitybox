import { describe, expect, it } from 'vitest'
import { decrypt, encrypt } from '../src/lib/crypto'

describe('cifrado de secretos', () => {
  it('acepta clave base64 de 32 bytes y frase larga; rechaza clave ausente o corta', async () => {
    const b64key = Buffer.alloc(32, 3).toString('base64')
    expect(await decrypt(await encrypt('APP_USR-1', b64key), b64key)).toBe('APP_USR-1')
    const phrase = 'una frase secreta bastante larga para charitybox 2026'
    const ct = await encrypt('APP_USR-2', phrase)
    expect(ct).not.toContain('APP_USR')
    expect(await decrypt(ct, phrase)).toBe('APP_USR-2')
    await expect(decrypt(ct, phrase + 'x')).rejects.toThrow()
    await expect(encrypt('x', '')).rejects.toThrow(/ENCRYPTION_KEY/)
    await expect(encrypt('x', 'corta')).rejects.toThrow(/ENCRYPTION_KEY/)
  })
})
