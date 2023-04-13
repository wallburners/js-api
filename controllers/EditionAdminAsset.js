import { Readable } from 'stream';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';
import TechnicalError from '../utils/TechnicalError.js';
import UnsupportedFormatError from '../utils/UnsupportedFormatError.js';

import assetSvc from '../services/AssetService.js';
import contractSvc from '../services/ContractService.js';

async function getAssetList(req, res) {
  const editionId = req.swagger.params.id.value;
  const { dns } = await contractSvc.getContractByEdition(editionId);
  if (!req.authAdmin.authorized.dns.has(dns)) {
    res.status(403).send([{
      message: `User not authorized for edition ${editionId}`,
    }]);
  } else {
    try {
      const assets = await assetSvc.getAdminAsset(editionId);
      res.send(assets);
    } catch (err) {
      if (err instanceof NotFoundError) {
        res.status(404).send([{ message: err.message }]);
      } else {
        logger.error(err.stack);
        res.status(500).send([{ message: err.message }]);
      }
    }
  }
}

async function upsertAsset(req, res) {
  const editionId = req.swagger.params.id.value;
  const { dns } = await contractSvc.getContractByEdition(editionId);
  if (!req.authAdmin.authorized.dns.has(dns)) {
    res.status(403).send([{
      message: `User not authorized for edition ${editionId}`,
    }]);
    return;
  }
  const rank = req.swagger.params.rank?.value;
  const name = req.swagger.params.name.value;
  const main = req.swagger.params.body.value.main === 'true';
  const buff = Object.fromEntries(req.files.map(
    (f) => [f.fieldname, f.buffer],
  ));
  try {
    const asset = await assetSvc.setAsset(
      editionId,
      name,
      Readable.from(buff.asset),
      buff.thumbnail ? Readable.from(buff.thumbnail) : undefined,
      buff.trailer ? Readable.from(buff.trailer) : undefined,
      rank,
      main,
    );
    res.send(asset);
  } catch (err) {
    if (err instanceof assetSvc.TooManyMainAssetError) {
      res.status(409).send([{ message: err.message }]);
    } else if (err instanceof UnsupportedFormatError
      || err instanceof TechnicalError
    ) {
      res.status(400).send([{ message: err.message }]);
    } else {
      logger.error(err.stack);
      res.status(500).send([{ message: err.message }]);
    }
  }
}

async function deleteAsset(req, res) {
  const editionId = req.swagger.params.id.value;
  const { dns } = await contractSvc.getContractByEdition(editionId);
  if (!req.authAdmin.authorized.dns.has(dns)) {
    res.status(403).send([{
      message: `User not authorized to delete edition ${editionId} asset`,
    }]);
    return;
  }
  const rank = req.swagger.params.rank?.value;
  const name = req.swagger.params.name.value;
  const assets = await assetSvc.getAdminAsset(editionId);
  if (assets.filter((a) => a.name === name
    && (rank === undefined || rank === a.rank)).length === 0) {
    res.status(404).send([{
      message: `No asset for ${editionId}/${rank}/${name}`,
    }]);
  } else {
    logger.debug(`About to delete ${editionId}/${name}/${rank}`);
    await assetSvc.deleteAsset(editionId.toString(), name, rank);
    res.send([{ message: `Asset ${editionId}/${rank}/${name} deleted` }]);
  }
}

export { getAssetList, upsertAsset, deleteAsset };
