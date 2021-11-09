'use strict';

module.exports = function bestLanguage(polyglotSource, req) {
  const availableLang = Object.keys(polyglotSource);
  const bestLang = req.acceptsLanguages(availableLang);
  return polyglotSource[bestLang];
}
