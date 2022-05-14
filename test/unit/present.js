import assert from 'assert';
import accepts from 'accepts';

import present from '../../utils/present.js';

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

describe('description', () => {
  it('gets appropriate language and transforms', () => {
    const o = { description: { en: '**strong**', fr: '**gras**' } };
    present(o, new MockReq('fr'));
    assert.strictEqual(o.description, '<p><strong>gras</strong></p>\n');
    assert.strictEqual(o.rawdescription, undefined);
  });

  it('raw description', () => {
    const o = { description: { en: '**strong**', fr: '**gras**' } };
    present(o, new MockReq('en-GB'), true);
    assert.strictEqual(o.description, '<p><strong>strong</strong></p>\n');
    assert.strictEqual(o.rawdescription, '**strong**');
  });

  it('checks techdetails', () => {
    const o = { techdetails: { en: '**strong**', fr: '**gras**' } };
    present(o, new MockReq('fr'));
    assert.strictEqual(o.techdetails, '<p><strong>gras</strong></p>\n');
    assert.strictEqual(o.rawtechdetails, undefined);
  });

  it('raw techdetails', () => {
    const o = { techdetails: { it: '**grosso**', fr: '**gras**' } };
    present(o, new MockReq('it-GB'), true);
    assert.strictEqual(o.techdetails, '<p><strong>grosso</strong></p>\n');
    assert.strictEqual(o.rawtechdetails, '**grosso**');
  });
});
