import accepts from 'accepts';

function bestLanguage(req, polyglotSource) {
  if (polyglotSource !== undefined) {
    const availableLang = Object.keys(polyglotSource);
    let bestLang = req.acceptsLanguages(availableLang);
    if (bestLang === false) {
      [bestLang] = availableLang;
    }
    return polyglotSource[bestLang];
  }
  // If nothing provided, just return prefered language (default en)
  const lang = accepts(req).languages()[0];
  return lang === '*' ? 'en' : lang;
}

export default bestLanguage;
