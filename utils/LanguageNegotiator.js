import accepts from 'accepts';

function bestLanguageReq(req, polyglotSource) {
  if (polyglotSource !== undefined) {
    const availableLang = Object.keys(polyglotSource);
    let bestLang = req.acceptsLanguages(availableLang);
    if (bestLang === false) {
      [bestLang] = availableLang;
    }
    return polyglotSource[bestLang];
  }
  // If nothing provided, just return prefered language (default en)
  const lang = accepts(req).languages()[0].slice(0, 2);
  return lang === '*' ? 'en' : lang;
}

function bestLanguageString(lang, polyglotSource) {
  if (polyglotSource !== undefined) {
    return polyglotSource[lang];
  }
  return lang === '*' ? 'en' : lang;
}

function bestLanguage(o, polyglotSource) {
  if (typeof o === 'string') {
    return bestLanguageString(o, polyglotSource);
  }
  return bestLanguageReq(o, polyglotSource);
}

export default bestLanguage;
