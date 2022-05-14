import accepts from 'accepts';

import NotFoundError from './NotFoundError.js';

import MESSAGES from '../resources/messages.js';

class LanguageNegotiator {
  constructor(o, p) {
    //  Because the prefix identifying the platform should not be used
    // to lookup custom strings/labels.
    function cleanPlatform(hostname) {
      return hostname.replace(/^(dev[0-9]*|int|pp)\./, '');
    }

    if (typeof o === 'string') {
      this.bestImpl = this.bestLanguageString;
      this.source = o;
      this.partner = cleanPlatform(p);
    } else {
      this.bestImpl = this.bestLanguageReq;
      if (o.headers['accept-language'] === undefined) {
        o.headers['accept-language'] = 'en';
      }
      this.source = o;
      this.partner = cleanPlatform(o.partnerDNS);
    }
  }

  best(source) {
    if (source === undefined) {
      return this.bestImpl();
    }
    if (Object.keys(source).length === 0) {
      return '';
    }
    if (source[this.partner] === undefined) {
      // Partner is not present
      const onlyLang = {};
      // Extract default messages per lang.
      Object.keys(source).forEach((k) => {
        if (k.length === 2) {
          onlyLang[k] = source[k];
        }
      });
      if (Object.keys(onlyLang).length === 0) {
        throw new NotFoundError(`No partner ${this.parnter} and no default.`);
      }
      return this.bestImpl(onlyLang);
    }
    return this.bestImpl(source[this.partner]);
  }

  bestForKey(key) {
    return this.best(MESSAGES[key]);
  }

  bestLanguageReq(polyglotSource) {
    if (polyglotSource !== undefined) {
      const availableLang = Object.keys(polyglotSource);
      let bestLang = this.source.acceptsLanguages(availableLang);
      if (bestLang === false) {
        if (availableLang.includes('en')) {
          bestLang = 'en';
        } else {
          [bestLang] = availableLang;
        }
      }
      return polyglotSource[bestLang];
    }
    // If nothing provided, just return prefered language (default en)
    const lang = accepts(this.source).languages()[0].slice(0, 2);
    return lang === '*' ? 'en' : lang;
  }

  bestLanguageString(polyglotSource) {
    if (polyglotSource !== undefined) {
      const availableLang = Object.keys(polyglotSource);
      let bestLang;
      if (availableLang.includes(this.source)) {
        bestLang = this.source;
      } else if (availableLang.includes('en')) {
        bestLang = 'en';
      } else {
        [bestLang] = availableLang;
      }
      return polyglotSource[bestLang];
    }
    return this.source === '*' ? 'en' : this.source;
  }
}

export default LanguageNegotiator;
