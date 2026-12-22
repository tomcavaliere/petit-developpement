import { describe, it, expect } from 'vitest';
import CommentsCore from '../../js/core/comments-core.js';

const { normalizeAdminReplyAuthorName, normalizeCommentReply } = CommentsCore;

const RIDERS = ['Alex', 'Zoé'];

describe('normalizeAdminReplyAuthorName', () => {
  it('reconnaît les cyclistes du voyage sans tenir compte des accents ni de la casse', () => {
    expect(normalizeAdminReplyAuthorName('zoe.martin@example.com', RIDERS)).toBe('Zoé');
    expect(normalizeAdminReplyAuthorName('ZOÉ', RIDERS)).toBe('Zoé');
    expect(normalizeAdminReplyAuthorName('alex.durand@example.com', RIDERS)).toBe('Alex');
  });

  it('dérive un nom lisible d’un email inconnu', () => {
    expect(normalizeAdminReplyAuthorName('jean-paul_durand@example.com')).toBe('Jean Paul Durand');
  });

  it('met en forme un nom libre', () => {
    expect(normalizeAdminReplyAuthorName('  marie   CURIE ')).toBe('Marie Curie');
  });

  it('repli sur le premier cycliste, sinon Admin, si vide ou non-string', () => {
    expect(normalizeAdminReplyAuthorName('')).toBe('Admin');
    expect(normalizeAdminReplyAuthorName('', ['Nadia'])).toBe('Nadia');
    expect(normalizeAdminReplyAuthorName('___@x.fr')).toBe('Admin');
    expect(normalizeAdminReplyAuthorName(null)).toBe('Admin');
  });
});

describe('normalizeCommentReply', () => {
  it('normalise une réponse complète', () => {
    const raw = { text: '  Merci !  ', ts: 12, authorName: 'zoe', likes: { v1: true }, replies: { r1: { name: 'A', text: 'B', ts: 1 } } };
    expect(normalizeCommentReply(raw, RIDERS)).toEqual({
      text: 'Merci !',
      ts: 12,
      authorName: 'Zoé',
      likes: { v1: true },
      replies: { r1: { name: 'A', text: 'B', ts: 1 } }
    });
  });

  it('auteur absent → premier cycliste ; champs manquants tolérés', () => {
    expect(normalizeCommentReply({ text: 'ok' }, ['Nadia', 'Sam'])).toEqual({
      text: 'ok', ts: 0, authorName: 'Nadia', likes: {}, replies: {}
    });
  });

  it('null si absente ou sans texte', () => {
    expect(normalizeCommentReply(null)).toBeNull();
    expect(normalizeCommentReply({ text: '   ' })).toBeNull();
    expect(normalizeCommentReply('texte')).toBeNull();
  });
});
