import assert from 'assert';
import accepts from 'accepts';

import LN from '../../utils/LanguageNegotiator.js';
import NotFoundError from '../../utils/NotFoundError.js';

class MockReq {
  constructor(acceptLanguageHeader) {
    this.headers = { 'accept-language': acceptLanguageHeader };
    this.partnerDNS = 'wallburners.art';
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

  it('No message gives nothing', () => {
    const req = new MockReq('fr-FR');
    const ln = new LN(req);
    assert.strictEqual(ln.best({}), '');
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
    const ln = new LN('fr', 'wallburners.art');
    assert.strictEqual(ln.best(), 'fr');
    assert.strictEqual(ln.best({ en: 'English', fr: 'Franc' }), 'Franc');
  });

  it('No match defaults to EN', () => {
    const ln = new LN('ru', 'foo');
    assert.strictEqual(ln.best(), 'ru');
    assert.strictEqual(ln.best({ fr: 'Franc', en: 'English' }), 'English');
  });

  it('No match defaults to first if no EN', () => {
    const ln = new LN('ru', 'bar');
    assert.strictEqual(ln.best(), 'ru');
    assert.strictEqual(ln.best({ it: 'Italiano', fr: 'Franc' }), 'Italiano');
  });
});

describe('With partner', () => {
  const messages = {
    'wallburners.art': { en: 'Wall burners', fr: 'bruleur de murs' },
    'perrotin.com': { en: 'Paris Gallery', fr: 'Gallerie parisienne' },
  };
  it('Simple string', () => {
    const ln = new LN('fr', 'wallburners.art');
    assert.strictEqual(ln.best(messages), 'bruleur de murs');
  });

  it('Platform suffix is ignored', () => {
    const ln = new LN('fr', 'int.wallburners.art');
    assert.strictEqual(ln.best(messages), 'bruleur de murs');
  });

  it('Invalid partner no default', () => {
    const ln = new LN('fr', 'nobody.art');
    try {
      ln.best(messages);
      assert.fail('When invalid partner, throw error');
    } catch (err) {
      assert.ok(err instanceof NotFoundError, 'Error should be NotFound');
    }
  });

  it('Key', () => {
    const ln = new LN('en', 'wallburners.art');
    assert.match(
      ln.bestForKey('connect'),
      /Please sign.*to connect to Wallburners.art/,
    );
  });
});
