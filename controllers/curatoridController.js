import { marked } from 'marked';

import NotFoundError from '../utils/NotFoundError.js';

import ln from '../utils/LanguageNegotiator.js';
import logger from '../utils/logger.js';
import curatorSvc from '../services/CuratorService.js';

async function getCuratorById(req, res) {
  const curatorId = req.swagger.params.id.value;
  try {
    const curatorInfo = await curatorSvc.getCuratorById(curatorId);
    curatorInfo.description = marked.parse(ln(req, curatorInfo.description));
    res.send(curatorInfo);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

export default getCuratorById;
