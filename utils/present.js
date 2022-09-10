import { marked } from 'marked';
import LN from './LanguageNegotiator.js';

function present(object, req, keepRaw) {
  const ln = new LN(req);
  if (object.description) {
    const description = ln.best(object.description) ?? '';
    if (keepRaw === true) {
      object.rawdescription = description;
    }
    object.description = marked.parse(description);
  }
  if (object.techdetails) {
    const techdetails = ln.best(object.techdetails) ?? '';
    if (keepRaw === true) {
      object.rawtechdetails = techdetails;
    }
    object.techdetails = marked.parse(techdetails);
  }
  if (typeof object.present === 'function') {
    object.present(ln, keepRaw);
  }
}

export default present;
