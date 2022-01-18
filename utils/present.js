import { marked } from 'marked';
import LN from './LanguageNegotiator.js';

function present(object, req, keepRaw) {
  const ln = new LN(req);
  if (object.description) {
    if (keepRaw === true) {
      object.rawdescription = ln.best(object.description);
    }
    object.description = marked.parse(ln.best(object.description));
  }
  if (object.techdetails) {
    if (keepRaw === true) {
      object.rawtechdetails = ln.best(object.techdetails);
    }
    object.techdetails = marked.parse(ln.best(object.techdetails));
  }
}

export default present;
