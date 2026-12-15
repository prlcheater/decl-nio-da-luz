import { describe, expect, it } from 'vitest'
import { parseYouTubeId } from './cinema'

describe('parseYouTubeId', () => {
  it('aceita os formatos comuns de link', () => {
    for (const s of [
      'https://youtu.be/dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ?si=abc',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s',
      'youtube.com/watch?v=dQw4w9WgXcQ',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
      '  dQw4w9WgXcQ  ',
    ]) expect(parseYouTubeId(s)).toBe('dQw4w9WgXcQ')
  })
  it('recusa o que não é vídeo do YouTube', () => {
    for (const s of ['', 'https://vimeo.com/123', 'https://youtube.com/', 'abc', 'https://youtu.be/curto']) expect(parseYouTubeId(s)).toBeNull()
  })
})
