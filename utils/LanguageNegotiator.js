'use strict';

const accepts = require('accepts');

module.exports = function bestLanguage(req, polyglotSource) {
  if (polyglotSource !== undefined) {
    const availableLang = Object.keys(polyglotSource);
    let bestLang = req.acceptsLanguages(availableLang);
    if (bestLang === false) {
      bestLang = availableLang[0];
    }
    return polyglotSource[bestLang];
  } else {
    const lang = accepts(req).languages()[0];
    return lang === '*' ? 'en' : lang;
  }
}
