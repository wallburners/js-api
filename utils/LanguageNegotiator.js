'use strict';

module.exports = function bestLanguage(polyglotSource, req) {
  const availableLang = Object.keys(polyglotSource);
  let bestLang = req.acceptsLanguages(availableLang);
  if (bestLang === false) {
    bestLang = availableLang[0];
  }
  return polyglotSource[bestLang];
}
