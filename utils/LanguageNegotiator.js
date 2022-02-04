import accepts from 'accepts';

class LanguageNegotiator {
  constructor(o) {
    if (typeof o === 'string') {
      this.best = this.bestLanguageString;
    } else {
      this.best = this.bestLanguageReq;
      if (o.headers['accept-language'] === undefined) {
        o.headers['accept-language'] = 'en';
      }
    }
    this.source = o;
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
