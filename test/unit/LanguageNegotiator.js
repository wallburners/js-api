import assert from 'assert';
import accepts from 'accepts';

import LN from '../../utils/LanguageNegotiator.js';

class MockReq {
  constructor(acceptLanguageHeader) {
    this.headers = { 'accept-language': acceptLanguageHeader };
  }

  acceptsLanguages() {
    const accept = accepts(this);
    // eslint-disable-next-line
    return accept.languages.apply(accept, arguments);
  }
}

describe('Language Negotiator for requests', () => {
  it('Simple header', () => {
    const req = new MockReq('fr');
    const ln = new LN(req);
    assert.strictEqual(ln.best(), 'fr');
    assert.strictEqual(ln.best({ en: 'English', fr: 'Franc' }), 'Franc');
  });

  it('Header with subtag', () => {
    const req = new MockReq('fr-FR');
    const ln = new LN(req);
    assert.strictEqual(ln.best(), 'fr');
    assert.strictEqual(ln.best({ en: 'English', fr: 'Franc' }), 'Franc');
  });

  it('Header with quality', () => {
    const req = new MockReq('fr-FR;q=0.9');
    const ln = new LN(req);
    assert.strictEqual(ln.best(), 'fr');
    assert.strictEqual(ln.best({ en: 'English', fr: 'Franc' }), 'Franc');
  });

  it('Complex header', () => {
    const req = new MockReq('ru, fr-FR;q=0.9, en;q=0.8, *;q=0.5');
    const ln = new LN(req);
    assert.strictEqual(ln.best(), 'ru');
    assert.strictEqual(ln.best({ en: 'English', fr: 'Franc' }), 'Franc');
  });

  it('No match defaults to EN', () => {
    const req = new MockReq('ru-RU');
    const ln = new LN(req);
    assert.strictEqual(ln.best(), 'ru');
    assert.strictEqual(ln.best({ fr: 'Franc', en: 'English' }), 'English');
  });

  it('No match defaults to first if no EN', () => {
    const req = new MockReq('ru-RU');
    const ln = new LN(req);
    assert.strictEqual(ln.best(), 'ru');
    assert.strictEqual(ln.best({ fr: 'Franc', it: 'Intaliano' }), 'Franc');
  });

  it('No header defaults to EN', () => {
    const req = new MockReq('ru-RU');
    delete req.headers['accept-language'];
    const ln = new LN(req);
    assert.strictEqual(ln.best(), 'en');
    assert.strictEqual(ln.best({ fr: 'Franc', en: 'English' }), 'English');
  });
});

describe('Language Negotiator for string', () => {
  it('Simple string', () => {
    const ln = new LN('fr');
    assert.strictEqual(ln.best(), 'fr');
    assert.strictEqual(ln.best({ en: 'English', fr: 'Franc' }), 'Franc');
  });

  it('No match defaults to EN', () => {
    const ln = new LN('ru');
    assert.strictEqual(ln.best(), 'ru');
    assert.strictEqual(ln.best({ fr: 'Franc', en: 'English' }), 'English');
  });

  it('No match defaults to first if no EN', () => {
    const ln = new LN('ru');
    assert.strictEqual(ln.best(), 'ru');
    assert.strictEqual(ln.best({ it: 'Italiano', fr: 'Franc' }), 'Italiano');
  });
});
